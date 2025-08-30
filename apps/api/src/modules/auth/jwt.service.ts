import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { JwtPayload, AuthUser, UserRole, Permission } from './dto/auth.dto';

@Injectable()
export class JwtService {
  private readonly jwtSecret: string;
  private readonly jwtExpiresIn: string;
  private readonly refreshTokenSecret: string;
  private readonly refreshTokenExpiresIn: string;
  private readonly issuer: string;
  private readonly audience: string;

  constructor(private readonly configService: ConfigService) {
    this.jwtSecret = this.configService.get<string>('JWT_SECRET') || 'your-jwt-secret-change-in-production';
    this.jwtExpiresIn = this.configService.get<string>('JWT_EXPIRES_IN') || '15m';
    this.refreshTokenSecret = this.configService.get<string>('REFRESH_TOKEN_SECRET') || 'your-refresh-secret-change-in-production';
    this.refreshTokenExpiresIn = this.configService.get<string>('REFRESH_TOKEN_EXPIRES_IN') || '7d';
    this.issuer = this.configService.get<string>('JWT_ISSUER') || 'payment-platform';
    this.audience = this.configService.get<string>('JWT_AUDIENCE') || 'payment-platform-api';
  }

  /**
   * 生成访问令牌
   */
  generateAccessToken(user: AuthUser): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      username: user.username,
      roles: user.roles,
      permissions: user.permissions,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.parseExpiresIn(this.jwtExpiresIn),
      iss: this.issuer,
      aud: this.audience,
    };

    return jwt.sign(payload, this.jwtSecret, {
      algorithm: 'HS256',
    });
  }

  /**
   * 生成刷新令牌
   */
  generateRefreshToken(userId: string): string {
    const payload = {
      sub: userId,
      type: 'refresh',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.parseExpiresIn(this.refreshTokenExpiresIn),
      iss: this.issuer,
      aud: this.audience,
    };

    return jwt.sign(payload, this.refreshTokenSecret, {
      algorithm: 'HS256',
    });
  }

  /**
   * 验证访问令牌
   */
  verifyAccessToken(token: string): JwtPayload | null {
    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ['HS256'],
      }) as JwtPayload;

      // 检查令牌是否过期
      if (decoded.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }

      return decoded;
    } catch (error) {
      return null;
    }
  }

  /**
   * 验证刷新令牌
   */
  verifyRefreshToken(token: string): { sub: string; type: string } | null {
    try {
      const decoded = jwt.verify(token, this.refreshTokenSecret, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ['HS256'],
      }) as any;

      // 检查令牌类型和是否过期
      if (decoded.type !== 'refresh' || decoded.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }

      return { sub: decoded.sub, type: decoded.type };
    } catch (error) {
      return null;
    }
  }

  /**
   * 从令牌中提取用户ID（不验证签名）
   */
  extractUserIdFromToken(token: string): string | null {
    try {
      const decoded = jwt.decode(token) as any;
      return decoded?.sub || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * 检查用户是否有指定角色
   */
  hasRole(user: AuthUser, role: UserRole): boolean {
    return user.roles.includes(role);
  }

  /**
   * 检查用户是否有指定权限
   */
  hasPermission(user: AuthUser, permission: Permission): boolean {
    return user.permissions.includes(permission);
  }

  /**
   * 检查用户是否有任一指定权限
   */
  hasAnyPermission(user: AuthUser, permissions: Permission[]): boolean {
    return permissions.some(permission => user.permissions.includes(permission));
  }

  /**
   * 检查用户是否有所有指定权限
   */
  hasAllPermissions(user: AuthUser, permissions: Permission[]): boolean {
    return permissions.every(permission => user.permissions.includes(permission));
  }

  /**
   * 根据角色获取默认权限
   */
  getDefaultPermissionsByRole(role: UserRole): Permission[] {
    switch (role) {
      case UserRole.SUPER_ADMIN:
        return Object.values(Permission);
      
      case UserRole.ADMIN:
        return [
          Permission.USER_READ,
          Permission.USER_WRITE,
          Permission.ORDER_READ,
          Permission.ORDER_WRITE,
          Permission.ORDER_MANAGE,
          Permission.PRODUCT_READ,
          Permission.PRODUCT_WRITE,
          Permission.PRODUCT_MANAGE,
          Permission.INVENTORY_READ,
          Permission.INVENTORY_WRITE,
          Permission.INVENTORY_MANAGE,
          Permission.PAYMENT_READ,
          Permission.PAYMENT_WRITE,
          Permission.PAYMENT_MANAGE,
        ];
      
      case UserRole.MODERATOR:
        return [
          Permission.USER_READ,
          Permission.ORDER_READ,
          Permission.ORDER_WRITE,
          Permission.PRODUCT_READ,
          Permission.PRODUCT_WRITE,
          Permission.INVENTORY_READ,
          Permission.PAYMENT_READ,
        ];
      
      case UserRole.USER:
      default:
        return [
          Permission.USER_READ,
          Permission.ORDER_READ,
          Permission.ORDER_WRITE,
          Permission.PRODUCT_READ,
        ];
    }
  }

  /**
   * 解析过期时间字符串为秒数
   */
  private parseExpiresIn(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)([smhd])$/);
    if (!match) {
      throw new Error(`Invalid expiresIn format: ${expiresIn}`);
    }

    const value = parseInt(match[1]!, 10);
    const unit = match[2]!

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 60 * 60 * 24;
      default:
        throw new Error(`Invalid time unit: ${unit}`);
    }
  }

  /**
   * 获取令牌过期时间（秒）
   */
  getAccessTokenExpiresIn(): number {
    return this.parseExpiresIn(this.jwtExpiresIn);
  }

  /**
   * 获取刷新令牌过期时间（秒）
   */
  getRefreshTokenExpiresIn(): number {
    return this.parseExpiresIn(this.refreshTokenExpiresIn);
  }
}
