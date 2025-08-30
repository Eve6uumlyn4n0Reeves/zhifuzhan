import { AuthService } from './auth.service';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    getConfig(): Promise<{
        issuer: any;
        clientId: any;
        redirectUri: string;
        scopes: string[];
    }>;
    handleCallback(callbackDto: any): Promise<{
        message: string;
    }>;
    getCurrentUser(): Promise<{
        message: string;
    }>;
    refreshToken(): Promise<{
        message: string;
    }>;
    logout(): Promise<{
        message: string;
    }>;
    getCsrfToken(): Promise<{
        token: string;
    }>;
}
//# sourceMappingURL=auth.controller.d.ts.map