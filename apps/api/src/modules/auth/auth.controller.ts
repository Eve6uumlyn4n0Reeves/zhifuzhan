import { Controller, Get, Post, Body, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  OIDCCallbackDto,
  EmailLoginDto,
  EmailRegisterDto,
  RefreshTokenDto
} from './dto/auth.dto';
import { Public, CurrentUser, CurrentUserId } from './decorators/auth.decorators';
import { AuthGuard } from './guards/auth.guard';
import { AuthUser } from './dto/auth.dto';
import { RateLimit, RateLimitPresets, RateLimitGuard } from '@payment-platform/auth';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('config')
  @Public()
  async getConfig() {
    return this.authService.getOIDCConfig();
  }

  @Post('callback')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleCallback(@Body() callbackDto: OIDCCallbackDto) {
    return this.authService.handleOIDCCallback(callbackDto, callbackDto.codeVerifier);
  }

  @Post('login')
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(RateLimitPresets.LOGIN)
  @HttpCode(HttpStatus.OK)
  async emailLogin(@Body() loginDto: EmailLoginDto) {
    return this.authService.emailLogin(loginDto);
  }

  @Post('register')
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(RateLimitPresets.REGISTER)
  @HttpCode(HttpStatus.CREATED)
  async emailRegister(@Body() registerDto: EmailRegisterDto) {
    return this.authService.emailRegister(registerDto);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async getCurrentUser(@CurrentUserId() userId: string) {
    return this.authService.getCurrentUser(userId);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  async refreshToken(@Body() refreshDto: RefreshTokenDto) {
    return this.authService.refreshToken(refreshDto);
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUserId() userId: string) {
    await this.authService.logout(userId);
    return { message: 'Logged out successfully' };
  }

  @Get('csrf-token')
  @Public()
  async getCsrfToken() {
    return this.authService.generateCSRFToken();
  }

  // 验证令牌端点（用于前端检查令牌有效性）
  @Post('verify')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyToken(@CurrentUser() user: AuthUser) {
    return {
      valid: true,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        roles: user.roles,
      }
    };
  }
}
