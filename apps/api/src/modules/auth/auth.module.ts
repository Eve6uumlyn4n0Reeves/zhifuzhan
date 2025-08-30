import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtService } from './jwt.service';
import { AuthGuard } from './guards/auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { RateLimitGuard } from '@payment-platform/auth';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtService,
    AuthGuard,
    RolesGuard,
    PermissionsGuard,
    RateLimitGuard,
  ],
  exports: [
    AuthService,
    JwtService,
    AuthGuard,
    RolesGuard,
    PermissionsGuard,
    RateLimitGuard,
  ],
})
export class AuthModule {}
