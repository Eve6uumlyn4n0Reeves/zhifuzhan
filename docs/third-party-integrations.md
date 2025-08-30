# 第三方服务集成指南

## 支付网关集成

### 蓝兔支付 (LTZF)

#### 配置参数
```bash
# 环境变量配置
LTZF_MCH_ID=your_merchant_id
LTZF_API_KEY=your_api_key
LTZF_GATEWAY=https://api.ltzf.cn
LTZF_NOTIFY_URL=https://yourdomain.com/api/v1/payments/ltzf/notify
LTZF_RETURN_URL=https://yourdomain.com/payment/result

# 测试环境
LTZF_GATEWAY_TEST=https://api-test.ltzf.cn
```

#### 接口实现
```typescript
// 蓝兔支付适配器
@Injectable()
export class LtzfPaymentAdapter implements PaymentAdapter {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly logger: Logger,
  ) {}

  async createPayment(request: CreatePaymentRequest): Promise<PaymentResponse> {
    const params = {
      mch_id: this.configService.get('LTZF_MCH_ID'),
      out_trade_no: request.orderNo,
      total_fee: (request.amount / 100).toFixed(2), // 转换为元
      body: request.description,
      notify_url: this.configService.get('LTZF_NOTIFY_URL'),
      return_url: this.configService.get('LTZF_RETURN_URL'),
      type: this.mapPaymentMethod(request.method),
    };

    const sign = this.generateSign(params);
    const response = await this.httpService.post(
      `${this.configService.get('LTZF_GATEWAY')}/api/wxpay/native`,
      { ...params, sign },
    ).toPromise();

    if (response.data.code !== 1) {
      throw new PaymentGatewayException(response.data.msg);
    }

    return {
      paymentId: response.data.trade_no,
      paymentUrl: response.data.payurl,
      qrCode: response.data.qrcode,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };
  }

  async queryPayment(paymentId: string): Promise<PaymentStatus> {
    const params = {
      mch_id: this.configService.get('LTZF_MCH_ID'),
      trade_no: paymentId,
    };

    const sign = this.generateSign(params);
    const response = await this.httpService.post(
      `${this.configService.get('LTZF_GATEWAY')}/api/query`,
      { ...params, sign },
    ).toPromise();

    return {
      status: this.mapPaymentStatus(response.data.status),
      paidAt: response.data.pay_time ? new Date(response.data.pay_time) : null,
      amount: Math.round(parseFloat(response.data.total_fee) * 100),
    };
  }

  private generateSign(params: Record<string, any>): string {
    const sortedKeys = Object.keys(params).sort();
    const signString = sortedKeys
      .filter(key => params[key] && key !== 'sign')
      .map(key => `${key}=${params[key]}`)
      .join('&') + `&key=${this.configService.get('LTZF_API_KEY')}`;

    return crypto.createHash('md5').update(signString).digest('hex').toUpperCase();
  }

  private mapPaymentMethod(method: PaymentMethod): string {
    const mapping = {
      [PaymentMethod.ALIPAY]: 'alipay',
      [PaymentMethod.WECHAT]: 'wxpay',
    };
    return mapping[method] || 'alipay';
  }

  private mapPaymentStatus(status: string): PaymentStatus {
    const mapping = {
      '0': PaymentStatus.PENDING,
      '1': PaymentStatus.SUCCESS,
      '2': PaymentStatus.FAILED,
    };
    return mapping[status] || PaymentStatus.PENDING;
  }
}
```

#### 回调处理
```typescript
@Controller('payments/ltzf')
export class LtzfCallbackController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly ltzfAdapter: LtzfPaymentAdapter,
  ) {}

  @Post('notify')
  @UseGuards(LtzfIpWhitelistGuard)
  async handleNotify(
    @Body() body: any,
    @Req() request: Request,
  ): Promise<string> {
    try {
      // 验证签名
      const isValidSign = this.ltzfAdapter.verifySign(body);
      if (!isValidSign) {
        throw new BadRequestException('Invalid signature');
      }

      // 处理支付结果
      await this.paymentService.handleCallback({
        provider: 'ltzf',
        orderNo: body.out_trade_no,
        transactionId: body.trade_no,
        status: body.status === '1' ? 'success' : 'failed',
        amount: Math.round(parseFloat(body.total_fee) * 100),
        rawData: body,
      });

      return 'success';
    } catch (error) {
      this.logger.error('LTZF callback error:', error);
      return 'fail';
    }
  }
}
```

### 支付宝直连

#### 配置参数
```bash
# 支付宝配置
ALIPAY_APP_ID=your_app_id
ALIPAY_PRIVATE_KEY=your_private_key
ALIPAY_PUBLIC_KEY=alipay_public_key
ALIPAY_GATEWAY=https://openapi.alipay.com/gateway.do
ALIPAY_NOTIFY_URL=https://yourdomain.com/api/v1/payments/alipay/notify

# 沙箱环境
ALIPAY_GATEWAY_SANDBOX=https://openapi.alipaydev.com/gateway.do
```

#### SDK集成
```typescript
import AlipaySdk from 'alipay-sdk';

@Injectable()
export class AlipayAdapter implements PaymentAdapter {
  private readonly alipaySdk: AlipaySdk;

  constructor(private readonly configService: ConfigService) {
    this.alipaySdk = new AlipaySdk({
      appId: this.configService.get('ALIPAY_APP_ID'),
      privateKey: this.configService.get('ALIPAY_PRIVATE_KEY'),
      alipayPublicKey: this.configService.get('ALIPAY_PUBLIC_KEY'),
      gateway: this.configService.get('ALIPAY_GATEWAY'),
      camelCase: true,
    });
  }

  async createPayment(request: CreatePaymentRequest): Promise<PaymentResponse> {
    const result = await this.alipaySdk.exec('alipay.trade.precreate', {
      bizContent: {
        outTradeNo: request.orderNo,
        totalAmount: (request.amount / 100).toFixed(2),
        subject: request.description,
        notifyUrl: this.configService.get('ALIPAY_NOTIFY_URL'),
      },
    });

    if (result.code !== '10000') {
      throw new PaymentGatewayException(result.msg);
    }

    return {
      paymentId: result.tradeNo,
      qrCode: result.qrCode,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };
  }
}
```

## 身份认证集成

### Keycloak配置

#### Realm导出/导入
```bash
# 导出Realm配置
docker exec keycloak /opt/keycloak/bin/kc.sh export \
  --realm payment-platform \
  --file /tmp/realm-export.json

# 导入Realm配置
docker exec keycloak /opt/keycloak/bin/kc.sh import \
  --file /opt/keycloak/data/import/realm.json
```

#### 客户端配置
```json
{
  "clientId": "payment-frontend",
  "enabled": true,
  "publicClient": true,
  "redirectUris": [
    "https://yourdomain.com/auth/callback",
    "http://localhost:3000/auth/callback"
  ],
  "webOrigins": [
    "https://yourdomain.com",
    "http://localhost:3000"
  ],
  "protocol": "openid-connect",
  "attributes": {
    "pkce.code.challenge.method": "S256",
    "post.logout.redirect.uris": "https://yourdomain.com/logout"
  },
  "defaultClientScopes": [
    "web-origins",
    "acr",
    "profile",
    "roles",
    "email"
  ]
}
```

#### 用户同步
```typescript
@Injectable()
export class KeycloakUserSyncService {
  constructor(
    private readonly keycloakAdmin: KcAdminClient,
    private readonly userService: UserService,
  ) {}

  async syncUser(keycloakUserId: string): Promise<User> {
    const keycloakUser = await this.keycloakAdmin.users.findOne({
      id: keycloakUserId,
    });

    if (!keycloakUser) {
      throw new NotFoundException('Keycloak user not found');
    }

    const existingUser = await this.userService.findByKeycloakId(keycloakUserId);
    
    if (existingUser) {
      return await this.userService.update(existingUser.id, {
        username: keycloakUser.username,
        email: keycloakUser.email,
        firstName: keycloakUser.firstName,
        lastName: keycloakUser.lastName,
        emailVerified: keycloakUser.emailVerified,
      });
    } else {
      return await this.userService.create({
        keycloakId: keycloakUserId,
        username: keycloakUser.username,
        email: keycloakUser.email,
        firstName: keycloakUser.firstName,
        lastName: keycloakUser.lastName,
        emailVerified: keycloakUser.emailVerified,
      });
    }
  }
}
```

### Discord OAuth集成

#### 配置参数
```bash
# Discord OAuth配置
DISCORD_CLIENT_ID=your_discord_client_id
DISCORD_CLIENT_SECRET=your_discord_client_secret
DISCORD_REDIRECT_URI=https://yourdomain.com/auth/discord/callback
```

#### 实现
```typescript
@Injectable()
export class DiscordAuthService {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  getAuthUrl(): string {
    const params = new URLSearchParams({
      client_id: this.configService.get('DISCORD_CLIENT_ID'),
      redirect_uri: this.configService.get('DISCORD_REDIRECT_URI'),
      response_type: 'code',
      scope: 'identify email',
    });

    return `https://discord.com/api/oauth2/authorize?${params.toString()}`;
  }

  async exchangeCodeForToken(code: string): Promise<DiscordTokenResponse> {
    const response = await this.httpService.post(
      'https://discord.com/api/oauth2/token',
      new URLSearchParams({
        client_id: this.configService.get('DISCORD_CLIENT_ID'),
        client_secret: this.configService.get('DISCORD_CLIENT_SECRET'),
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.configService.get('DISCORD_REDIRECT_URI'),
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    ).toPromise();

    return response.data;
  }

  async getUserInfo(accessToken: string): Promise<DiscordUser> {
    const response = await this.httpService.get(
      'https://discord.com/api/users/@me',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    ).toPromise();

    return response.data;
  }
}
```

## 邮件服务集成

### SendGrid配置

#### 环境变量
```bash
# SendGrid配置
SENDGRID_API_KEY=your_sendgrid_api_key
SENDGRID_FROM_EMAIL=noreply@yourdomain.com
SENDGRID_FROM_NAME=Payment Platform
```

#### 邮件服务实现
```typescript
import * as sgMail from '@sendgrid/mail';

@Injectable()
export class EmailService {
  constructor(private readonly configService: ConfigService) {
    sgMail.setApiKey(this.configService.get('SENDGRID_API_KEY'));
  }

  async sendWelcomeEmail(user: User): Promise<void> {
    const msg = {
      to: user.email,
      from: {
        email: this.configService.get('SENDGRID_FROM_EMAIL'),
        name: this.configService.get('SENDGRID_FROM_NAME'),
      },
      templateId: 'd-welcome-template-id',
      dynamicTemplateData: {
        username: user.username,
        loginUrl: `${this.configService.get('APP_URL')}/login`,
      },
    };

    await sgMail.send(msg);
  }

  async sendOrderConfirmation(order: Order): Promise<void> {
    const msg = {
      to: order.user.email,
      from: {
        email: this.configService.get('SENDGRID_FROM_EMAIL'),
        name: this.configService.get('SENDGRID_FROM_NAME'),
      },
      templateId: 'd-order-confirmation-template-id',
      dynamicTemplateData: {
        orderNo: order.orderNo,
        totalAmount: order.totalAmount / 100,
        items: order.items.map(item => ({
          name: item.sku.name,
          quantity: item.quantity,
          price: item.unitPrice / 100,
        })),
        orderUrl: `${this.configService.get('APP_URL')}/orders/${order.id}`,
      },
    };

    await sgMail.send(msg);
  }
}
```

### SMTP配置（备选方案）

#### Nodemailer实现
```typescript
import * as nodemailer from 'nodemailer';

@Injectable()
export class SmtpEmailService {
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get('SMTP_HOST'),
      port: this.configService.get('SMTP_PORT'),
      secure: this.configService.get('SMTP_SECURE') === 'true',
      auth: {
        user: this.configService.get('SMTP_USER'),
        pass: this.configService.get('SMTP_PASS'),
      },
    });
  }

  async sendEmail(options: EmailOptions): Promise<void> {
    await this.transporter.sendMail({
      from: `"${this.configService.get('SMTP_FROM_NAME')}" <${this.configService.get('SMTP_FROM_EMAIL')}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });
  }
}
```

## 对象存储集成

### MinIO配置

#### 环境变量
```bash
# MinIO配置
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=payment-platform
MINIO_USE_SSL=false
```

#### 文件上传服务
```typescript
import { Client as MinioClient } from 'minio';

@Injectable()
export class FileStorageService {
  private readonly minioClient: MinioClient;

  constructor(private readonly configService: ConfigService) {
    this.minioClient = new MinioClient({
      endPoint: this.configService.get('MINIO_ENDPOINT'),
      port: parseInt(this.configService.get('MINIO_PORT')),
      useSSL: this.configService.get('MINIO_USE_SSL') === 'true',
      accessKey: this.configService.get('MINIO_ACCESS_KEY'),
      secretKey: this.configService.get('MINIO_SECRET_KEY'),
    });
  }

  async uploadFile(
    file: Express.Multer.File,
    folder: string = 'uploads',
  ): Promise<string> {
    const fileName = `${folder}/${Date.now()}-${file.originalname}`;
    const bucket = this.configService.get('MINIO_BUCKET');

    await this.minioClient.putObject(
      bucket,
      fileName,
      file.buffer,
      file.size,
      {
        'Content-Type': file.mimetype,
      },
    );

    return fileName;
  }

  async getFileUrl(fileName: string): Promise<string> {
    const bucket = this.configService.get('MINIO_BUCKET');
    return await this.minioClient.presignedGetObject(bucket, fileName, 24 * 60 * 60);
  }

  async deleteFile(fileName: string): Promise<void> {
    const bucket = this.configService.get('MINIO_BUCKET');
    await this.minioClient.removeObject(bucket, fileName);
  }
}
```

## 监控集成

### Sentry错误监控

#### 配置
```typescript
import * as Sentry from '@sentry/node';

// 初始化Sentry
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  beforeSend(event) {
    // 过滤敏感信息
    if (event.request?.data) {
      delete event.request.data.password;
      delete event.request.data.token;
    }
    return event;
  },
});

// 错误拦截器
@Injectable()
export class SentryInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      catchError((error) => {
        Sentry.captureException(error);
        throw error;
      }),
    );
  }
}
```

### Prometheus指标

#### 自定义指标
```typescript
import { register, Counter, Histogram, Gauge } from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly httpRequestsTotal = new Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
  });

  private readonly httpRequestDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route'],
    buckets: [0.1, 0.5, 1, 2, 5],
  });

  private readonly paymentTotal = new Counter({
    name: 'payments_total',
    help: 'Total number of payments',
    labelNames: ['provider', 'status'],
  });

  private readonly activeUsers = new Gauge({
    name: 'active_users',
    help: 'Number of active users',
  });

  recordHttpRequest(method: string, route: string, statusCode: number, duration: number) {
    this.httpRequestsTotal.inc({ method, route, status_code: statusCode });
    this.httpRequestDuration.observe({ method, route }, duration);
  }

  recordPayment(provider: string, status: string) {
    this.paymentTotal.inc({ provider, status });
  }

  setActiveUsers(count: number) {
    this.activeUsers.set(count);
  }

  getMetrics(): string {
    return register.metrics();
  }
}
```

## 集成测试

### 支付网关测试
```typescript
describe('Payment Gateway Integration', () => {
  let paymentService: PaymentService;
  let ltzfAdapter: LtzfPaymentAdapter;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PaymentService,
        LtzfPaymentAdapter,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              const config = {
                LTZF_MCH_ID: 'test_merchant',
                LTZF_API_KEY: 'test_key',
                LTZF_GATEWAY: 'https://api-test.ltzf.cn',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    paymentService = module.get<PaymentService>(PaymentService);
    ltzfAdapter = module.get<LtzfPaymentAdapter>(LtzfPaymentAdapter);
  });

  it('should create payment successfully', async () => {
    const request = {
      orderNo: 'test-order-123',
      amount: 10000, // 100元
      description: 'Test payment',
      method: PaymentMethod.ALIPAY,
    };

    const result = await ltzfAdapter.createPayment(request);

    expect(result.paymentId).toBeDefined();
    expect(result.paymentUrl).toBeDefined();
    expect(result.qrCode).toBeDefined();
  });
});
```
