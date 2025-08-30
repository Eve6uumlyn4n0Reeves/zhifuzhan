export interface JwtPayload {
  sub: string; // user id
  email: string;
  roles: string[];
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  roles: string[];
  isActive: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresIn: string;
  refreshTokenExpiresIn: string;
  bcryptRounds: number;
}

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
  MERCHANT = 'merchant',
  SUPPORT = 'support',
}

export interface AuthContext {
  user: AuthUser;
  permissions: string[];
}
