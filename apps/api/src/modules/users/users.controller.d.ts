import { UsersService } from './users.service';
import { CreateUserDto, UpdateUserDto, UserQueryDto } from './dto/user.dto';
export declare class UsersController {
    private readonly usersService;
    constructor(usersService: UsersService);
    getUsers(query: UserQueryDto): Promise<import("@payment-platform/shared").PaginatedResponse<{
        id: string;
        keycloakId: string;
        username: string | null;
        email: string | null;
        emailVerified: boolean | null;
        avatarUrl: string | null;
        locale: string | null;
        timezone: string | null;
        status: string | null;
        metadata: unknown;
        createdAt: Date | null;
        updatedAt: Date | null;
    }>>;
    createUser(createUserDto: CreateUserDto): Promise<{
        id: string;
        keycloakId: string;
        username: string | null;
        email: string | null;
        emailVerified: boolean | null;
        avatarUrl: string | null;
        locale: string | null;
        timezone: string | null;
        status: string | null;
        metadata: unknown;
        createdAt: Date | null;
        updatedAt: Date | null;
    }>;
    getUser(id: string): Promise<{
        id: string;
        keycloakId: string;
        username: string | null;
        email: string | null;
        emailVerified: boolean | null;
        avatarUrl: string | null;
        locale: string | null;
        timezone: string | null;
        status: string | null;
        metadata: unknown;
        createdAt: Date | null;
        updatedAt: Date | null;
    }>;
    updateUser(id: string, updateUserDto: UpdateUserDto): Promise<{
        id: string;
        keycloakId: string;
        username: string | null;
        email: string | null;
        emailVerified: boolean | null;
        avatarUrl: string | null;
        locale: string | null;
        timezone: string | null;
        status: string | null;
        metadata: unknown;
        createdAt: Date | null;
        updatedAt: Date | null;
    }>;
    deleteUser(id: string): Promise<void>;
    getUserOrders(id: string): Promise<{
        message: string;
    }>;
}
//# sourceMappingURL=users.controller.d.ts.map