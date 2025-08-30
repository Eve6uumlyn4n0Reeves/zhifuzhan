import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { eq, like, and, count } from 'drizzle-orm';
import { Database, users, User, NewUser } from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../database/database.module';
import { CreateUserDto, UpdateUserDto, UserQueryDto } from './dto/user.dto';
import { PaginatedResponse } from '@payment-platform/shared';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
  ) {}

  async findMany(query: UserQueryDto): Promise<PaginatedResponse<User>> {
    const { page = 1, limit = 20, search, sort } = query;
    const offset = (page - 1) * limit;

    // 构建查询条件
    const conditions = [];
    if (search) {
      conditions.push(
        like(users.username, `%${search}%`),
        like(users.email, `%${search}%`)
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 查询数据
    const [userList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(users)
        .where(whereClause)
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(users)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: userList,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      meta: {
        requestId: '', // 这里会被拦截器填充
        timestamp: new Date().toISOString(),
        version: '1.0.0',
      },
    };
  }

  async findById(id: string): Promise<User> {
    const user = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user[0]) {
      throw new NotFoundException('User not found');
    }

    return user[0];
  }

  async create(createUserDto: CreateUserDto): Promise<User> {
    const newUser: NewUser = {
      username: createUserDto.username,
      email: createUserDto.email,
      keycloakId: createUserDto.keycloakId || `temp-${Date.now()}`, // 临时ID，实际应该从Keycloak获取
    };

    const result = await this.db
      .insert(users)
      .values(newUser)
      .returning();

    return result[0]!;
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const result = await this.db
      .update(users)
      .set({
        ...updateUserDto,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();

    if (!result[0]) {
      throw new NotFoundException('User not found');
    }

    return result[0];
  }

  async delete(id: string): Promise<void> {
    const result = await this.db
      .delete(users)
      .where(eq(users.id, id))
      .returning();

    if (!result[0]) {
      throw new NotFoundException('User not found');
    }
  }

  async findByKeycloakId(keycloakId: string): Promise<User | null> {
    const user = await this.db
      .select()
      .from(users)
      .where(eq(users.keycloakId, keycloakId))
      .limit(1);

    return user[0] || null;
  }
}
