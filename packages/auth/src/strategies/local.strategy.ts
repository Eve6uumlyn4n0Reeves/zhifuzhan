import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthUser } from '../types/auth.types';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      usernameField: 'email',
    });
  }

  async validate(email: string, password: string): Promise<AuthUser> {
    // 这里应该调用用户服务来验证用户凭据
    // 由于这是一个通用的auth包，我们返回一个占位实现
    
    if (!email || !password) {
      throw new UnauthorizedException('Email and password are required');
    }

    // TODO: 实际的用户验证逻辑应该在使用此策略的服务中实现
    // 这里只是一个占位符，实际使用时需要注入用户服务
    throw new UnauthorizedException('Local strategy validation not implemented');
  }
}
