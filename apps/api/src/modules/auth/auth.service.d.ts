import { ConfigService } from '@nestjs/config';
export declare class AuthService {
    private readonly configService;
    constructor(configService: ConfigService);
    getOIDCConfig(): Promise<{
        issuer: any;
        clientId: any;
        redirectUri: string;
        scopes: string[];
    }>;
}
//# sourceMappingURL=auth.service.d.ts.map