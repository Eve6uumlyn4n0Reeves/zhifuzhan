// Guards
export * from './guards/jwt-auth.guard';
export * from './guards/local-auth.guard';
export * from './guards/roles.guard';
export * from './guards/rate-limit.guard';

// Decorators
export * from './decorators/current-user.decorator';
export * from './decorators/roles.decorator';
export * from './decorators/public.decorator';

// Strategies
export * from './strategies/jwt.strategy';
export * from './strategies/local.strategy';

// Types
export * from './types/auth.types';

// Utils
export * from './utils/password.util';
export * from './utils/token.util';

// Services
export * from './services/session.service';
export * from './services/oidc.service';

// Middleware
export * from './middleware/csrf.middleware';

// Module
export * from './auth.module';

// Re-export commonly used interfaces and presets
export {
  RateLimitPresets,
  type RateLimitOptions,
} from './guards/rate-limit.guard';

export {
  type CSRFOptions,
} from './middleware/csrf.middleware';

export {
  type OIDCConfig,
  type OIDCTokenResponse,
  type OIDCUserInfo,
} from './services/oidc.service';

export {
  type PasswordStrengthResult,
  type PasswordHashOptions,
} from './utils/password.util';
