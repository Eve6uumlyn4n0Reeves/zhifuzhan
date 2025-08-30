import { Injectable, Inject, UnauthorizedException, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, and } from 'drizzle-orm';
import { Database, users, identityAccounts, User } from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../database/database.module';
import { JwtService } from './jwt.service';
import { PasswordUtil, OIDCService } from '@payment-platform/auth';
import {
  OIDCConfigResponse,
  OIDCCallbackDto,
  EmailLoginDto,
  EmailRegisterDto,
  RefreshTokenDto,
  LoginResponse,
  RefreshTokenResponse,
  CSRFTokenResponse,
  AuthUser,
  UserRole,
  Permission
} from './dto/auth.dto';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
  ) {}

  async getOIDCConfig(): Promise<OIDCConfigResponse> {
    const keycloakUrl = this.configService.get('KEYCLOAK_URL');
    const realm = this.configService.get('KEYCLOAK_REALM');
    const clientId = this.configService.get('KEYCLOAK_CLIENT_ID');
    const appUrl = this.configService.get('APP_URL');

    return {
      issuer: `${keycloakUrl}/realms/${realm}`,
      clientId,
      redirectUri: `${appUrl}/auth/callback`,
      scopes: ['openid', 'profile', 'email'],
      authUrl: `${keycloakUrl}/realms/${realm}/protocol/openid-connect/auth`,
      logoutUrl: `${keycloakUrl}/realms/${realm}/protocol/openid-connect/logout`,
    };
  }

  async handleOIDCCallback(callbackDto: OIDCCallbackDto, codeVerifier: string): Promise<LoginResponse> {
    try {
      // 1. 使用授权码换取访问令牌
      const oidcService = new OIDCService(this.configService);
      return await oidcService.exchangeCodeForTokens(callbackDto.code, codeVerifier, callbackDto.state);
      const tokenResponse = await oidcService.exchangeCodeForTokens(
        callbackDto.code,
        codeVerifier,
        callbackDto.state
      );

      // 2. 获取用户信息
      const userInfo = await oidcService.getUserInfo(tokenResponse.access_token);

      // 3. 查找或创建用户
      let user = await this.db
        .select()
        .from(users)
        .where(eq(users.keycloakId, userInfo.sub))
        .limit(1);

      if (!user[0]) {
        // 创建新用户
        const [newUser] = await this.db.insert(users).values({
          keycloakId: userInfo.sub,
          username: userInfo.preferred_username || null,
          email: userInfo.email || null,
          emailVerified: userInfo.email_verified || false,
          status: 'active',
          metadata: {
            name: userInfo.name,
            givenName: userInfo.given_name,
            familyName: userInfo.family_name,
            picture: userInfo.picture,
            locale: userInfo.locale,
            roles: userInfo.roles || [],
            groups: userInfo.groups || [],
          } as any,
        }).returning();

        if (!newUser) {
          throw new BadRequestException('Failed to create user');
        }

        // 创建OIDC身份关联
        await this.db.insert(identityAccounts).values({
          userId: newUser.id,
          provider: 'keycloak',
          providerAccountId: userInfo.sub,
          isPrimary: true,
          verifiedAt: new Date(),
          providerData: {
            accessToken: tokenResponse.access_token,
            refreshToken: tokenResponse.refresh_token,
            idToken: tokenResponse.id_token,
            expiresAt: new Date(Date.now() + tokenResponse.expires_in * 1000),
          },
        });

        user = [newUser];
      } else {
        // 更新现有用户信息
        await this.db
          .update(users)
          .set({
            username: userInfo.preferred_username || user[0].username,
            email: userInfo.email || user[0].email,
            emailVerified: userInfo.email_verified || user[0].emailVerified,
            metadata: {
              ...((user[0].metadata as any) || {}),
              name: userInfo.name,
              givenName: userInfo.given_name,
              familyName: userInfo.family_name,
              picture: userInfo.picture,
              locale: userInfo.locale,
              roles: userInfo.roles || [],
              groups: userInfo.groups || [],
            } as any,
          })
          .where(eq(users.id, user[0].id));

        // 更新身份账户信息
        await this.db
          .update(identityAccounts)
          .set({
            providerData: {
              accessToken: tokenResponse.access_token,
              refreshToken: tokenResponse.refresh_token,
              idToken: tokenResponse.id_token,
              expiresAt: new Date(Date.now() + tokenResponse.expires_in * 1000),
            },
            verifiedAt: new Date(),
          })
          .where(and(
            eq(identityAccounts.userId, user[0].id),
            eq(identityAccounts.provider, 'keycloak')
          ));
      }

      // 4. 生成JWT令牌
      if (!user[0]) {
        throw new UnauthorizedException('User not found after OIDC callback');
      }
      const authUser = await this.buildAuthUser(user[0]);
      const accessToken = this.jwtService.generateAccessToken(authUser);
      const refreshToken = this.jwtService.generateRefreshToken(user[0].id);

      return {
        accessToken,
        refreshToken,
        expiresIn: this.jwtService.getAccessTokenExpiresIn(),
        tokenType: 'Bearer',
        user: authUser,
      };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof UnauthorizedException) {
        throw error;
      }
      throw new BadRequestException('OIDC callback processing failed');
    }
  }

  async emailLogin(loginDto: EmailLoginDto): Promise<LoginResponse> {
    // 查找用户
    const user = await this.db
      .select()
      .from(users)
      .where(eq(users.email, loginDto.email))
      .limit(1);

    if (!user[0]) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 查找邮箱身份账户
    const identityAccount = await this.db
      .select()
      .from(identityAccounts)
      .where(and(
        eq(identityAccounts.userId, user[0].id),
        eq(identityAccounts.provider, 'email')
      ))
      .limit(1);

    if (!identityAccount[0]) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 验证密码
    const providerData = identityAccount[0].providerData as any;
    const hashedPassword = providerData?.hashedPassword;

    if (!hashedPassword) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await PasswordUtil.verify(loginDto.password, hashedPassword);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const authUser = await this.buildAuthUser(user[0]);
    const accessToken = this.jwtService.generateAccessToken(authUser);
    const refreshToken = this.jwtService.generateRefreshToken(user[0].id);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.jwtService.getAccessTokenExpiresIn(),
      tokenType: 'Bearer',
      user: authUser,
    };
  }

  async emailRegister(registerDto: EmailRegisterDto): Promise<LoginResponse> {
    // 检查邮箱是否已存在
    const existingUser = await this.db
      .select()
      .from(users)
      .where(eq(users.email, registerDto.email))
      .limit(1);

    if (existingUser[0]) {
      throw new BadRequestException('Email already exists');
    }

    // 验证密码强度
    const passwordValidation = PasswordUtil.validatePasswordStrength(registerDto.password);
    if (!passwordValidation.isValid) {
      throw new BadRequestException(`Password validation failed: ${passwordValidation.errors.join(', ')}`);
    }

    // 检查密码是否被泄露
    const isCompromised = await PasswordUtil.checkIfCompromised(registerDto.password);
    if (isCompromised) {
      throw new BadRequestException('This password has been compromised. Please choose a different password.');
    }

    // 哈希密码
    const hashedPassword = await PasswordUtil.hash(registerDto.password);

    // 创建用户
    const [newUser] = await this.db.insert(users).values({
      keycloakId: `email_${Date.now()}`, // 临时ID
      username: registerDto.username || registerDto.email.split('@')[0] || null,
      email: registerDto.email,
      emailVerified: false,
      status: 'active',
      metadata: {
        firstName: registerDto.firstName,
        lastName: registerDto.lastName,
      } as any,
    }).returning();

    if (!newUser) {
      throw new BadRequestException('Failed to create user');
    }

    // 创建邮箱身份关联
    await this.db.insert(identityAccounts).values({
      userId: newUser.id,
      provider: 'email',
      providerAccountId: registerDto.email,
      isPrimary: true,
      verifiedAt: null, // 需要邮箱验证
      providerData: {
        hashedPassword,
      },
    });

    const authUser = await this.buildAuthUser(newUser);
    const accessToken = this.jwtService.generateAccessToken(authUser);
    const refreshToken = this.jwtService.generateRefreshToken(newUser.id);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.jwtService.getAccessTokenExpiresIn(),
      tokenType: 'Bearer',
      user: authUser,
    };
  }

  async refreshToken(refreshDto: RefreshTokenDto): Promise<RefreshTokenResponse> {
    const payload = this.jwtService.verifyRefreshToken(refreshDto.refreshToken);
    if (!payload) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 获取用户信息
    const user = await this.db
      .select()
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!user[0]) {
      throw new UnauthorizedException('User not found');
    }

    const authUser = await this.buildAuthUser(user[0]);
    const accessToken = this.jwtService.generateAccessToken(authUser);

    return {
      accessToken,
      expiresIn: this.jwtService.getAccessTokenExpiresIn(),
      tokenType: 'Bearer',
    };
  }

  async getCurrentUser(userId: string): Promise<AuthUser> {
    const user = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user[0]) {
      throw new NotFoundException('User not found');
    }

    return this.buildAuthUser(user[0]);
  }

  async logout(userId: string): Promise<void> {
    // TODO: 实现登出逻辑
    // 1. 将refresh token加入黑名单
    // 2. 清除会话
    console.log(`User ${userId} logged out`);
  }

  async generateCSRFToken(): Promise<CSRFTokenResponse> {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1小时后过期

    return {
      token,
      expiresAt: expiresAt.toISOString(),
    };
  }

  private async buildAuthUser(user: User): Promise<AuthUser> {
    // 根据用户状态和元数据确定角色
    const roles = this.getUserRoles(user);
    const permissions = this.getUserPermissions(roles);

    return {
      id: user.id,
      email: user.email || undefined,
      username: user.username || undefined,
      roles,
      permissions,
      isEmailVerified: user.emailVerified || false,
      metadata: user.metadata as Record<string, any> || {},
    };
  }

  private getUserRoles(user: User): UserRole[] {
    // 简化的角色分配逻辑
    // 实际项目中应该从数据库或外部系统获取
    const metadata = user.metadata as any || {};

    if (metadata.isSuperAdmin) {
      return [UserRole.SUPER_ADMIN];
    }

    if (metadata.isAdmin) {
      return [UserRole.ADMIN];
    }

    if (metadata.isModerator) {
      return [UserRole.MODERATOR];
    }

    return [UserRole.USER];
  }

  private getUserPermissions(roles: UserRole[]): Permission[] {
    const permissions = new Set<Permission>();

    roles.forEach(role => {
      const rolePermissions = this.jwtService.getDefaultPermissionsByRole(role);
      rolePermissions.forEach(permission => permissions.add(permission));
    });

    return Array.from(permissions);
  }
}
