# 代码规范与最佳实践

## 总体原则

### 代码质量标准
- **可读性优先**: 代码应该像文档一样易于理解
- **一致性**: 整个项目保持统一的编码风格
- **简洁性**: 避免过度设计，保持代码简洁明了
- **可测试性**: 编写易于测试的代码
- **安全性**: 始终考虑安全因素

### 技术栈约束
- **TypeScript**: 严格模式，禁用any类型
- **ESLint**: 强制代码风格检查
- **Prettier**: 自动代码格式化
- **Husky**: Git hooks自动化检查

## TypeScript规范

### 类型定义
```typescript
// ✅ 好的做法
interface User {
  readonly id: string;
  username: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

interface CreateUserRequest {
  username: string;
  email: string;
  password: string;
}

// ❌ 避免的做法
interface User {
  id: any; // 禁用any
  username; // 缺少类型
  email?: string | null | undefined; // 过于复杂的联合类型
}
```

### 函数定义
```typescript
// ✅ 好的做法
async function createUser(
  request: CreateUserRequest,
): Promise<Result<User, CreateUserError>> {
  // 实现
}

// 使用泛型
function paginate<T>(
  items: T[],
  page: number,
  limit: number,
): PaginatedResult<T> {
  // 实现
}

// ❌ 避免的做法
function createUser(request: any): any {
  // 缺少类型信息
}
```

### 错误处理
```typescript
// ✅ 好的做法 - 使用Result模式
type Result<T, E = Error> = 
  | { success: true; data: T }
  | { success: false; error: E };

async function getUser(id: string): Promise<Result<User, UserNotFoundError>> {
  try {
    const user = await userRepository.findById(id);
    if (!user) {
      return { success: false, error: new UserNotFoundError(id) };
    }
    return { success: true, data: user };
  } catch (error) {
    return { success: false, error: error as UserNotFoundError };
  }
}

// ❌ 避免的做法
async function getUser(id: string): Promise<User | null> {
  // 错误信息丢失
}
```

## NestJS后端规范

### 模块结构
```
src/
├── modules/
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── guards/
│   │   ├── decorators/
│   │   └── dto/
│   ├── users/
│   └── orders/
├── shared/
│   ├── database/
│   ├── config/
│   ├── utils/
│   └── types/
└── main.ts
```

### 控制器规范
```typescript
// ✅ 好的做法
@Controller('users')
@UseGuards(JwtAuthGuard)
@ApiTags('Users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUser(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiResponse<UserResponseDto>> {
    const result = await this.userService.findById(id);
    
    if (!result.success) {
      throw new NotFoundException(result.error.message);
    }

    return {
      success: true,
      data: UserResponseDto.fromEntity(result.data),
    };
  }

  @Post()
  @ApiOperation({ summary: 'Create new user' })
  @ApiBody({ type: CreateUserDto })
  @UsePipes(new ValidationPipe({ transform: true }))
  async createUser(
    @Body() createUserDto: CreateUserDto,
  ): Promise<ApiResponse<UserResponseDto>> {
    const result = await this.userService.create(createUserDto);
    
    if (!result.success) {
      throw new BadRequestException(result.error.message);
    }

    return {
      success: true,
      data: UserResponseDto.fromEntity(result.data),
    };
  }
}
```

### 服务层规范
```typescript
// ✅ 好的做法
@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly cryptoService: CryptoService,
    private readonly eventBus: EventBus,
  ) {}

  async create(
    createUserDto: CreateUserDto,
  ): Promise<Result<User, CreateUserError>> {
    // 1. 验证业务规则
    const validationResult = await this.validateCreateUser(createUserDto);
    if (!validationResult.success) {
      return validationResult;
    }

    // 2. 加密密码
    const hashedPassword = await this.cryptoService.hash(createUserDto.password);

    // 3. 创建用户
    const user = await this.userRepository.create({
      ...createUserDto,
      password: hashedPassword,
    });

    // 4. 发送事件
    await this.eventBus.publish(new UserCreatedEvent(user));

    return { success: true, data: user };
  }

  private async validateCreateUser(
    dto: CreateUserDto,
  ): Promise<Result<void, CreateUserError>> {
    // 检查邮箱是否已存在
    const existingUser = await this.userRepository.findByEmail(dto.email);
    if (existingUser) {
      return {
        success: false,
        error: new EmailAlreadyExistsError(dto.email),
      };
    }

    return { success: true, data: undefined };
  }
}
```

### DTO规范
```typescript
// ✅ 好的做法
export class CreateUserDto {
  @ApiProperty({ example: 'john_doe', minLength: 3, maxLength: 50 })
  @IsString()
  @Length(3, 50)
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username can only contain letters, numbers and underscores',
  })
  username: string;

  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  @Transform(({ value }) => value.toLowerCase())
  email: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Password must contain uppercase, lowercase, number and special character',
  })
  password: string;
}

export class UserResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  username: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  static fromEntity(user: User): UserResponseDto {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
```

## Next.js前端规范

### 组件结构
```
apps/web/src/
├── app/
│   ├── (auth)/
│   │   ├── login/
│   │   └── register/
│   ├── dashboard/
│   └── layout.tsx
├── components/
│   ├── ui/          # shadcn/ui组件
│   ├── forms/       # 表单组件
│   ├── layout/      # 布局组件
│   └── business/    # 业务组件
├── lib/
│   ├── api/         # API客户端
│   ├── utils/       # 工具函数
│   ├── hooks/       # 自定义hooks
│   └── types/       # 类型定义
└── styles/
```

### React组件规范
```typescript
// ✅ 好的做法
interface UserProfileProps {
  userId: string;
  onUpdate?: (user: User) => void;
  className?: string;
}

export function UserProfile({ 
  userId, 
  onUpdate, 
  className 
}: UserProfileProps) {
  const { data: user, isLoading, error } = useUser(userId);
  const updateUserMutation = useUpdateUser();

  const handleSubmit = async (data: UpdateUserData) => {
    try {
      const updatedUser = await updateUserMutation.mutateAsync({
        id: userId,
        ...data,
      });
      onUpdate?.(updatedUser);
      toast.success('Profile updated successfully');
    } catch (error) {
      toast.error('Failed to update profile');
    }
  };

  if (isLoading) {
    return <UserProfileSkeleton />;
  }

  if (error) {
    return <ErrorMessage error={error} />;
  }

  if (!user) {
    return <NotFound message="User not found" />;
  }

  return (
    <div className={cn('space-y-6', className)}>
      <UserForm 
        user={user} 
        onSubmit={handleSubmit}
        isLoading={updateUserMutation.isPending}
      />
    </div>
  );
}
```

### 自定义Hooks
```typescript
// ✅ 好的做法
export function useUser(userId: string) {
  return useQuery({
    queryKey: ['user', userId],
    queryFn: () => apiClient.users.getById(userId),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000, // 5分钟
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateUserRequest) => 
      apiClient.users.update(data.id, data),
    onSuccess: (updatedUser) => {
      // 更新缓存
      queryClient.setQueryData(['user', updatedUser.id], updatedUser);
      
      // 使相关查询失效
      queryClient.invalidateQueries({ 
        queryKey: ['users'] 
      });
    },
  });
}
```

## 数据库规范

### 表设计
```sql
-- ✅ 好的做法
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- 约束
    CONSTRAINT chk_username_format CHECK (username ~ '^[a-zA-Z0-9_]+$'),
    CONSTRAINT chk_email_format CHECK (email ~ '^[^@]+@[^@]+\.[^@]+$')
);

-- 索引
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_created_at ON users(created_at DESC);

-- 触发器（自动更新updated_at）
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON users 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();
```

### Drizzle Schema
```typescript
// ✅ 好的做法
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: varchar('username', { length: 50 }).unique().notNull(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  status: varchar('status', { length: 20 }).default('active').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  emailIdx: index('idx_users_email').on(table.email),
  statusIdx: index('idx_users_status').on(table.status),
  createdAtIdx: index('idx_users_created_at').on(desc(table.createdAt)),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
```

## 测试规范

### 单元测试
```typescript
// ✅ 好的做法
describe('UserService', () => {
  let userService: UserService;
  let mockUserRepository: jest.Mocked<UserRepository>;
  let mockCryptoService: jest.Mocked<CryptoService>;

  beforeEach(() => {
    mockUserRepository = createMockUserRepository();
    mockCryptoService = createMockCryptoService();
    
    userService = new UserService(
      mockUserRepository,
      mockCryptoService,
      mockEventBus,
    );
  });

  describe('create', () => {
    it('should create user successfully', async () => {
      // Arrange
      const createUserDto = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'Password123!',
      };
      
      mockUserRepository.findByEmail.mockResolvedValue(null);
      mockCryptoService.hash.mockResolvedValue('hashed_password');
      mockUserRepository.create.mockResolvedValue(mockUser);

      // Act
      const result = await userService.create(createUserDto);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockUser);
      expect(mockUserRepository.create).toHaveBeenCalledWith({
        ...createUserDto,
        password: 'hashed_password',
      });
    });

    it('should fail when email already exists', async () => {
      // Arrange
      const createUserDto = {
        username: 'testuser',
        email: 'existing@example.com',
        password: 'Password123!',
      };
      
      mockUserRepository.findByEmail.mockResolvedValue(mockExistingUser);

      // Act
      const result = await userService.create(createUserDto);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(EmailAlreadyExistsError);
    });
  });
});
```

### 集成测试
```typescript
// ✅ 好的做法
describe('UserController (e2e)', () => {
  let app: INestApplication;
  let userRepository: UserRepository;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
    .overrideProvider(DatabaseService)
    .useValue(testDatabaseService)
    .compile();

    app = moduleFixture.createNestApplication();
    userRepository = moduleFixture.get<UserRepository>(UserRepository);
    
    await app.init();
  });

  afterEach(async () => {
    await userRepository.clear();
    await app.close();
  });

  describe('POST /users', () => {
    it('should create user successfully', async () => {
      const createUserDto = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'Password123!',
      };

      const response = await request(app.getHttpServer())
        .post('/users')
        .send(createUserDto)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.username).toBe(createUserDto.username);
      expect(response.body.data.email).toBe(createUserDto.email);
      expect(response.body.data.password).toBeUndefined();
    });
  });
});
```

## Git规范

### 提交信息格式
```
<type>(<scope>): <subject>

<body>

<footer>
```

### 提交类型
- `feat`: 新功能
- `fix`: 修复bug
- `docs`: 文档更新
- `style`: 代码格式调整
- `refactor`: 重构代码
- `test`: 测试相关
- `chore`: 构建工具、依赖更新

### 示例
```bash
feat(auth): add OIDC authentication

- Implement Authorization Code + PKCE flow
- Add Keycloak integration
- Update user model to support external identity

Closes #123
```

## 代码审查清单

### 功能性
- [ ] 代码实现了需求规格
- [ ] 边界条件处理正确
- [ ] 错误处理完整
- [ ] 性能考虑合理

### 代码质量
- [ ] 代码可读性良好
- [ ] 命名清晰准确
- [ ] 函数职责单一
- [ ] 避免重复代码

### 安全性
- [ ] 输入验证完整
- [ ] 敏感数据保护
- [ ] 权限检查正确
- [ ] SQL注入防护

### 测试
- [ ] 单元测试覆盖
- [ ] 集成测试通过
- [ ] 边界测试完整
- [ ] 错误场景测试
