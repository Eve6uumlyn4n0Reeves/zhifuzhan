import { Injectable, BadRequestException, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { JWK } from 'node-jose';

export interface OIDCConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string[];
  authUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  logoutUrl: string;
}

export interface OIDCTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
  scope: string;
}

export interface OIDCUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  given_name?: string;
  family_name?: string;
  preferred_username?: string;
  picture?: string;
  locale?: string;
  roles?: string[];
  groups?: string[];
}

@Injectable()
export class OIDCService {
  private readonly logger = new Logger(OIDCService.name);
  private readonly config: OIDCConfig;
  private jwksCache: Map<string, any> = new Map();
  private jwksCacheExpiry: number = 0;

  constructor(private readonly configService: ConfigService) {
    const keycloakUrl = this.configService.get<string>('KEYCLOAK_URL');
    const realm = this.configService.get<string>('KEYCLOAK_REALM');
    const clientId = this.configService.get<string>('KEYCLOAK_CLIENT_ID');
    const clientSecret = this.configService.get<string>('KEYCLOAK_CLIENT_SECRET');
    const appUrl = this.configService.get<string>('APP_URL');

    if (!keycloakUrl || !realm || !clientId || !clientSecret || !appUrl) {
      throw new Error('Missing required OIDC configuration');
    }

    const issuer = `${keycloakUrl}/realms/${realm}`;
    
    this.config = {
      issuer,
      clientId,
      clientSecret,
      redirectUri: `${appUrl}/auth/callback`,
      scopes: ['openid', 'profile', 'email', 'roles'],
      authUrl: `${issuer}/protocol/openid-connect/auth`,
      tokenUrl: `${issuer}/protocol/openid-connect/token`,
      userInfoUrl: `${issuer}/protocol/openid-connect/userinfo`,
      logoutUrl: `${issuer}/protocol/openid-connect/logout`,
    };
  }

  /**
   * 生成授权URL
   */
  generateAuthUrl(state?: string): { url: string; state: string; codeVerifier: string } {
    const generatedState = state || crypto.randomBytes(16).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      scope: this.config.scopes.join(' '),
      state: generatedState,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return {
      url: `${this.config.authUrl}?${params.toString()}`,
      state: generatedState,
      codeVerifier,
    };
  }

  /**
   * 使用授权码换取访问令牌
   */
  async exchangeCodeForTokens(
    code: string,
    codeVerifier: string,
    state?: string
  ): Promise<OIDCTokenResponse> {
    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      code,
      redirect_uri: this.config.redirectUri,
      code_verifier: codeVerifier,
    });

    try {
      const response = await fetch(this.config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new BadRequestException(`Token exchange failed: ${errorText}`);
      }

      const tokenResponse: OIDCTokenResponse = await response.json();
      return tokenResponse;
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Failed to exchange code for tokens');
    }
  }

  /**
   * 获取用户信息
   */
  async getUserInfo(accessToken: string): Promise<OIDCUserInfo> {
    try {
      const response = await fetch(this.config.userInfoUrl, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new UnauthorizedException('Failed to fetch user info');
      }

      const userInfo: OIDCUserInfo = await response.json();
      return userInfo;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Failed to fetch user info');
    }
  }

  /**
   * 刷新访问令牌
   */
  async refreshToken(refreshToken: string): Promise<OIDCTokenResponse> {
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      refresh_token: refreshToken,
    });

    try {
      const response = await fetch(this.config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        throw new UnauthorizedException('Failed to refresh token');
      }

      const tokenResponse: OIDCTokenResponse = await response.json();
      return tokenResponse;
    } catch (error) {
      throw new UnauthorizedException('Failed to refresh token');
    }
  }

  /**
   * 生成登出URL
   */
  generateLogoutUrl(idToken?: string, postLogoutRedirectUri?: string): string {
    const params = new URLSearchParams();
    
    if (idToken) {
      params.set('id_token_hint', idToken);
    }
    
    if (postLogoutRedirectUri) {
      params.set('post_logout_redirect_uri', postLogoutRedirectUri);
    }

    return `${this.config.logoutUrl}?${params.toString()}`;
  }

  /**
   * 获取 JWKS (JSON Web Key Set)
   */
  private async getJWKS(): Promise<any> {
    const now = Date.now();

    // 检查缓存是否有效（缓存1小时）
    if (this.jwksCacheExpiry > now && this.jwksCache.size > 0) {
      return this.jwksCache;
    }

    try {
      const jwksUrl = `${this.config.issuer}/protocol/openid-connect/certs`;
      const response = await fetch(jwksUrl);

      if (!response.ok) {
        throw new Error(`Failed to fetch JWKS: ${response.statusText}`);
      }

      const jwks = await response.json();

      // 缓存 JWKS
      this.jwksCache.clear();
      for (const key of jwks.keys) {
        this.jwksCache.set(key.kid, key);
      }
      this.jwksCacheExpiry = now + 3600000; // 1小时后过期

      return this.jwksCache;
    } catch (error) {
      this.logger.error('Failed to fetch JWKS', error);
      throw new UnauthorizedException('Failed to fetch JWKS');
    }
  }

  /**
   * 验证ID令牌（完整版本，包含签名验证）
   */
  async verifyIdToken(idToken: string): Promise<any> {
    try {
      // 解析 JWT header
      const [headerB64] = idToken.split('.');
      const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString());

      // 获取对应的公钥
      const jwks = await this.getJWKS();
      const jwk = jwks.get(header.kid);

      if (!jwk) {
        throw new UnauthorizedException('Invalid key ID');
      }

      // 使用 node-jose 验证签名
      const key = await JWK.asKey(jwk);
      const result = await jwt.verify(idToken, key.toPEM(), {
        issuer: this.config.issuer,
        audience: this.config.clientId,
        algorithms: ['RS256'],
      });

      return result;
    } catch (error) {
      this.logger.error('ID token verification failed', error);
      throw new UnauthorizedException('Invalid ID token');
    }
  }

  /**
   * 获取配置信息（用于前端）
   */
  getPublicConfig() {
    return {
      issuer: this.config.issuer,
      clientId: this.config.clientId,
      redirectUri: this.config.redirectUri,
      scopes: this.config.scopes,
      authUrl: this.config.authUrl,
      logoutUrl: this.config.logoutUrl,
    };
  }
}
