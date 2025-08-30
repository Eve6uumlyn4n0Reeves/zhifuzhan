import { IsEmail, IsString, IsOptional, IsEnum, IsBoolean, IsObject } from 'class-validator';

// 登录方式枚举
export enum LoginProvider {
  EMAIL = 'email',
  DISCORD = 'discord',
  TELEGRAM = 'telegram',
  KEYCLOAK = 'keycloak',
}

// 用户角色枚举
export enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
  MODERATOR = 'moderator',
  SUPER_ADMIN = 'super_admin',
}

// 权限枚举
export enum Permission {
  // 用户权限
  USER_READ = 'user:read',
  USER_WRITE = 'user:write',
  USER_DELETE = 'user:delete',
  
  // 订单权限
  ORDER_READ = 'order:read',
  ORDER_WRITE = 'order:write',
  ORDER_DELETE = 'order:delete',
  ORDER_MANAGE = 'order:manage',
  
  // 商品权限
  PRODUCT_READ = 'product:read',
  PRODUCT_WRITE = 'product:write',
  PRODUCT_DELETE = 'product:delete',
  PRODUCT_MANAGE = 'product:manage',
  
  // 库存权限
  INVENTORY_READ = 'inventory:read',
  INVENTORY_WRITE = 'inventory:write',
  INVENTORY_MANAGE = 'inventory:manage',
  
  // 支付权限
  PAYMENT_READ = 'payment:read',
  PAYMENT_WRITE = 'payment:write',
  PAYMENT_MANAGE = 'payment:manage',
  
  // 系统权限
  SYSTEM_ADMIN = 'system:admin',
  SYSTEM_CONFIG = 'system:config',
}

// OIDC配置响应
export interface OIDCConfigResponse {
  issuer: string;
  clientId: string;
  redirectUri: string;
  scopes: string[];
  authUrl?: string;
  logoutUrl?: string;
}

// JWT载荷
export interface JwtPayload {
  sub: string; // 用户ID
  email?: string | undefined;
  username?: string | undefined;
  roles: UserRole[];
  permissions: Permission[];
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

// 认证用户信息
export interface AuthUser {
  id: string;
  email?: string | undefined;
  username?: string | undefined;
  roles: UserRole[];
  permissions: Permission[];
  isEmailVerified: boolean;
  metadata?: Record<string, any> | undefined;
}

// OIDC回调DTO
export class OIDCCallbackDto {
  @IsString()
  code: string;

  @IsString()
  codeVerifier: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  sessionState?: string;
}

// 邮箱登录DTO
export class EmailLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

// 邮箱注册DTO
export class EmailRegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;
}

// 刷新令牌DTO
export class RefreshTokenDto {
  @IsString()
  refreshToken: string;
}

// 重置密码DTO
export class ResetPasswordDto {
  @IsEmail()
  email: string;
}

// 确认重置密码DTO
export class ConfirmResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  newPassword: string;
}

// 更改密码DTO
export class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  newPassword: string;
}

// 验证邮箱DTO
export class VerifyEmailDto {
  @IsString()
  token: string;
}

// 用户资料更新DTO
export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  locale?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// 登录响应
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
  user: AuthUser;
}

// 刷新令牌响应
export interface RefreshTokenResponse {
  accessToken: string;
  expiresIn: number;
  tokenType: string;
}

// CSRF令牌响应
export interface CSRFTokenResponse {
  token: string;
  expiresAt: string;
}
