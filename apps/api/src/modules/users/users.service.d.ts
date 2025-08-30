import { Database, User } from '@payment-platform/database';
import { CreateUserDto, UpdateUserDto, UserQueryDto } from './dto/user.dto';
import { PaginatedResponse } from '@payment-platform/shared';
export declare class UsersService {
    private readonly db;
    constructor(db: Database);
    findMany(query: UserQueryDto): Promise<PaginatedResponse<User>>;
    findById(id: string): Promise<User>;
    create(createUserDto: CreateUserDto): Promise<User>;
    update(id: string, updateUserDto: UpdateUserDto): Promise<User>;
    delete(id: string): Promise<void>;
    findByKeycloakId(keycloakId: string): Promise<User | null>;
}
//# sourceMappingURL=users.service.d.ts.map