import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { FastifyRequest } from 'fastify';

@Injectable()
export class PaymentIpWhitelistGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const request = context.switchToHttp().getRequest<FastifyRequest>();
        const clientIp = this.getClientIp(request);

        const allowed = (process.env.PAYMENT_WEBHOOK_IPS || '')
            .split(',')
            .map(ip => ip.trim())
            .filter(Boolean);

        if (allowed.length > 0 && !allowed.includes(clientIp)) {
            throw new ForbiddenException('IP not allowed');
        }

        return true;
    }

    private getClientIp(request: FastifyRequest): string {
        const xff = request.headers['x-forwarded-for'] as string | undefined;
        return (
            xff?.split(',')[0]?.trim() ||
            (request.headers['x-real-ip'] as string | undefined) ||
            (request.ip as string) ||
            '127.0.0.1'
        );
    }
}

