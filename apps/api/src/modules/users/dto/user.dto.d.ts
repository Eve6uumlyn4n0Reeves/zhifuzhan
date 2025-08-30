export declare class CreateUserDto {
    username: string;
    email: string;
    password: string;
    keycloakId?: string;
}
export declare class UpdateUserDto {
    username?: string;
    email?: string;
    avatarUrl?: string;
    locale?: string;
    timezone?: string;
    status?: string;
}
export declare class UserQueryDto {
    page?: number;
    limit?: number;
    sort?: string;
    filter?: string;
    search?: string;
}
export declare class UserParamDto {
    id: string;
}
//# sourceMappingURL=user.dto.d.ts.map