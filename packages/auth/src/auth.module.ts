import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { HttpModule } from '@nestjs/axios';

// Modules
import { RedisModule } from './modules/redis.module';

// Strategies
import { JwtStrategy } from './strategies/jwt.strategy';
import { LocalStrategy } from './strategies/local.strategy';

// Guards
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { RateLimitGuard } from './guards/rate-limit.guard';

// Services
import { SessionService } from './services/session.service';
import { OIDCService } from './services/oidc.service';

// Middleware
import { CSRFMiddleware } from './middleware/csrf.middleware';

@Module({
  imports: [
    ConfigModule,
    HttpModule,
    RedisModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET is required');
        }
        return {
          secret,
          signOptions: {
            expiresIn: configService.get<string>('JWT_EXPIRES_IN', '15m'),
            issuer: configService.get<string>('JWT_ISSUER', 'payment-platform'),
            audience: configService.get<string>('JWT_AUDIENCE', 'payment-platform-api'),
          },
        };
      },
      inject: [ConfigService],
    }),
  ],
  providers: [
    // Strategies
    JwtStrategy,
    LocalStrategy,

    // Guards
    JwtAuthGuard,
    LocalAuthGuard,
    RolesGuard,
    RateLimitGuard,

    // Services
    SessionService,
    OIDCService,

    // Middleware
    CSRFMiddleware,
  ],
  exports: [
    JwtModule,
    PassportModule,

    // Guards
    JwtAuthGuard,
    LocalAuthGuard,
    RolesGuard,
    RateLimitGuard,

    // Services
    SessionService,
    OIDCService,

    // Middleware
    CSRFMiddleware,

    // Redis
    RedisModule,
  ],
})
export class AuthModule {}
