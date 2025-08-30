# 支付服务 (Payment Service)

## 功能职责

负责支付渠道集成、支付订单创建、回调处理、对账和退款管理，确保支付流程的安全性和一致性。

## 技术架构

### 核心组件
- **Payment Gateway**: 支付网关适配器
- **Callback Handler**: 支付回调处理器
- **Reconciliation**: 对账服务
- **Refund Manager**: 退款管理器

### 支付流程
```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as API
    participant P as Payment Gateway
    participant W as Worker
    
    U->>F: 确认支付
    F->>A: POST /payments/create
    A->>A: 创建支付记录
    A->>P: 调用支付接口
    P->>A: 返回支付URL
    A->>F: 返回支付信息
    F->>U: 跳转支付页面
    U->>P: 完成支付
    P->>A: 支付回调
    A->>A: 验签+幂等检查
    A->>W: 发送支付成功事件
    W->>A: 更新订单状态
```

## API接口设计

### 支付端点
```typescript
// 创建支付
POST /api/v1/payments/create
Headers: { "Idempotency-Key": "uuid" }
Body: {
  orderId: string;
  paymentMethod: 'ltzf_alipay' | 'ltzf_wechat';
  returnUrl?: string;
  notifyUrl?: string;
}
Response: {
  paymentId: string;
  paymentUrl: string;
  qrCode?: string;
  expiresAt: string;
}

// 查询支付状态
GET /api/v1/payments/{paymentId}/status
Response: {
  paymentId: string;
  status: 'pending' | 'success' | 'failed' | 'cancelled';
  amount: number;
  currency: string;
  paidAt?: string;
}

// 支付回调 (蓝兔支付)
POST /api/v1/payments/ltzf/notify
Headers: { "Content-Type": "application/x-www-form-urlencoded" }
Body: {
  mch_id: string;
  out_trade_no: string;
  trade_no: string;
  total_fee: string;
  status: string;
  sign: string;
  // ... 其他字段
}

// 申请退款
POST /api/v1/payments/{paymentId}/refund
Body: {
  amount?: number; // 部分退款金额，不传则全额退款
  reason: string;
}
```

## 数据模型

### 支付记录表
```sql
CREATE TABLE payment_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id VARCHAR(100) UNIQUE NOT NULL, -- 内部支付ID
    order_id UUID REFERENCES orders(id) NOT NULL,
    provider VARCHAR(50) NOT NULL, -- ltzf, alipay, wechat
    provider_payment_id VARCHAR(200), -- 第三方支付ID
    payment_method VARCHAR(50) NOT NULL,
    amount_cents INTEGER NOT NULL,
    currency VARCHAR(3) DEFAULT 'CNY',
    status VARCHAR(20) DEFAULT 'pending',
    payment_url TEXT,
    qr_code TEXT,
    callback_raw_data JSONB,
    callback_verified_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payment_records_order_id ON payment_records(order_id);
CREATE INDEX idx_payment_records_provider_id ON payment_records(provider, provider_payment_id);
CREATE INDEX idx_payment_records_status ON payment_records(status);
CREATE INDEX idx_payment_records_created_at ON payment_records(created_at DESC);
```

### 退款记录表
```sql
CREATE TABLE refund_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    refund_id VARCHAR(100) UNIQUE NOT NULL,
    payment_id UUID REFERENCES payment_records(id) NOT NULL,
    provider_refund_id VARCHAR(200),
    amount_cents INTEGER NOT NULL,
    currency VARCHAR(3) DEFAULT 'CNY',
    reason TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_refund_records_payment_id ON refund_records(payment_id);
CREATE INDEX idx_refund_records_status ON refund_records(status);
```

### 幂等表
```sql
CREATE TABLE payment_idempotency_keys (
    key VARCHAR(255) PRIMARY KEY,
    payment_id UUID REFERENCES payment_records(id),
    request_hash VARCHAR(64) NOT NULL,
    response_data JSONB,
    status VARCHAR(20) DEFAULT 'processing',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payment_idempotency_expires ON payment_idempotency_keys(expires_at);
```

## 配置参数

### 环境变量
```bash
# 蓝兔支付配置
LTZF_MCH_ID=your-merchant-id
LTZF_API_KEY=your-api-key
LTZF_GATEWAY=https://api.ltzf.cn
LTZF_NOTIFY_URL=https://yourdomain.com/api/v1/payments/ltzf/notify
LTZF_RETURN_URL=https://yourdomain.com/payment/result

# 支付配置
PAYMENT_TIMEOUT=1800 # 30分钟
PAYMENT_RETRY_ATTEMPTS=3
PAYMENT_RETRY_DELAY=5000

# 安全配置
PAYMENT_WEBHOOK_IPS=1.2.3.4,5.6.7.8 # 支付网关IP白名单
PAYMENT_SIGN_SECRET=your-sign-secret
```

## 实现细节

### 支付网关适配器
```typescript
export interface PaymentGateway {
  createPayment(request: CreatePaymentRequest): Promise<CreatePaymentResponse>;
  queryPayment(paymentId: string): Promise<PaymentStatus>;
  handleCallback(rawData: any): Promise<CallbackResult>;
  createRefund(request: RefundRequest): Promise<RefundResponse>;
}

@Injectable()
export class LtzfPaymentGateway implements PaymentGateway {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async createPayment(request: CreatePaymentRequest): Promise<CreatePaymentResponse> {
    const params = {
      mch_id: this.configService.get('LTZF_MCH_ID'),
      out_trade_no: request.orderId,
      total_fee: (request.amount / 100).toFixed(2), // 转换为元
      body: request.description,
      notify_url: this.configService.get('LTZF_NOTIFY_URL'),
      return_url: request.returnUrl,
      type: request.paymentMethod === 'ltzf_alipay' ? 'alipay' : 'wxpay',
    };

    // 生成签名
    const sign = this.generateSign(params);
    params.sign = sign;

    const response = await this.httpService.post(
      `${this.configService.get('LTZF_GATEWAY')}/api/wxpay/native`,
      params
    ).toPromise();

    if (response.data.code !== 1) {
      throw new PaymentException(`Payment creation failed: ${response.data.msg}`);
    }

    return {
      paymentUrl: response.data.payurl,
      qrCode: response.data.qrcode,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30分钟后过期
    };
  }

  private generateSign(params: Record<string, any>): string {
    // 排序参数
    const sortedKeys = Object.keys(params).sort();
    const signString = sortedKeys
      .filter(key => params[key] && key !== 'sign')
      .map(key => `${key}=${params[key]}`)
      .join('&') + `&key=${this.configService.get('LTZF_API_KEY')}`;

    return crypto.createHash('md5').update(signString).digest('hex').toUpperCase();
  }
}
```

### 回调处理器
```typescript
@Injectable()
export class PaymentCallbackHandler {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly idempotencyService: IdempotencyService,
    private readonly eventBus: EventBus,
  ) {}

  async handleLtzfCallback(rawBody: string, headers: any): Promise<string> {
    // 1. IP白名单检查
    const clientIp = this.extractClientIp(headers);
    if (!this.isAllowedIp(clientIp)) {
      throw new ForbiddenException('IP not allowed');
    }

    // 2. 解析回调数据
    const callbackData = this.parseFormData(rawBody);
    
    // 3. 验证签名
    if (!this.verifySign(callbackData)) {
      throw new BadRequestException('Invalid signature');
    }

    // 4. 幂等检查
    const idempotencyKey = `callback:${callbackData.trade_no}`;
    const existingResult = await this.idempotencyService.get(idempotencyKey);
    if (existingResult) {
      return existingResult.response;
    }

    try {
      // 5. 处理支付结果
      await this.processPaymentResult(callbackData);
      
      // 6. 记录幂等结果
      await this.idempotencyService.set(idempotencyKey, 'success', 3600);
      
      return 'success';
    } catch (error) {
      await this.idempotencyService.set(idempotencyKey, 'failed', 3600);
      throw error;
    }
  }

  private async processPaymentResult(callbackData: any): Promise<void> {
    const payment = await this.paymentService.findByOrderId(callbackData.out_trade_no);
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    // 更新支付记录
    await this.paymentService.updatePaymentStatus({
      paymentId: payment.id,
      status: callbackData.status === '1' ? 'success' : 'failed',
      providerPaymentId: callbackData.trade_no,
      callbackRawData: callbackData,
      paidAt: callbackData.status === '1' ? new Date() : null,
    });

    // 发送支付事件
    if (callbackData.status === '1') {
      await this.eventBus.publish(new PaymentSuccessEvent({
        paymentId: payment.id,
        orderId: payment.orderId,
        amount: payment.amount,
        paidAt: new Date(),
      }));
    }
  }

  private verifySign(data: any): boolean {
    const { sign, ...params } = data;
    const expectedSign = this.generateSign(params);
    return sign === expectedSign;
  }

  private isAllowedIp(ip: string): boolean {
    const allowedIps = process.env.PAYMENT_WEBHOOK_IPS?.split(',') || [];
    return allowedIps.includes(ip);
  }
}
```

### 幂等中间件
```typescript
@Injectable()
export class PaymentIdempotencyMiddleware implements NestMiddleware {
  constructor(
    private readonly redis: Redis,
  ) {}

  async use(req: any, res: any, next: () => void) {
    const idempotencyKey = req.headers['idempotency-key'];
    
    if (!idempotencyKey) {
      return next();
    }

    // 检查是否已存在
    const existing = await this.redis.get(`idempotency:${idempotencyKey}`);
    if (existing) {
      const result = JSON.parse(existing);
      return res.status(result.statusCode).json(result.data);
    }

    // 设置处理中状态
    await this.redis.setex(
      `idempotency:${idempotencyKey}`,
      3600,
      JSON.stringify({ status: 'processing' })
    );

    // 拦截响应
    const originalSend = res.send;
    res.send = async (data: any) => {
      // 保存结果
      await this.redis.setex(
        `idempotency:${idempotencyKey}`,
        3600,
        JSON.stringify({
          statusCode: res.statusCode,
          data: JSON.parse(data),
        })
      );
      
      return originalSend.call(res, data);
    };

    next();
  }
}
```

## 安全配置

### 回调验签
```typescript
@Injectable()
export class PaymentSecurityService {
  verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  validateCallbackTimestamp(timestamp: number, tolerance: number = 300): boolean {
    const now = Math.floor(Date.now() / 1000);
    return Math.abs(now - timestamp) <= tolerance;
  }
}
```

### IP白名单中间件
```typescript
@Injectable()
export class PaymentIpWhitelistGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const clientIp = this.getClientIp(request);
    
    const allowedIps = process.env.PAYMENT_WEBHOOK_IPS?.split(',') || [];
    return allowedIps.includes(clientIp);
  }

  private getClientIp(request: any): string {
    return request.headers['x-forwarded-for']?.split(',')[0] ||
           request.headers['x-real-ip'] ||
           request.connection.remoteAddress ||
           request.socket.remoteAddress;
  }
}
```

## 测试策略

### 单元测试
```typescript
describe('PaymentService', () => {
  let service: PaymentService;
  let gateway: jest.Mocked<PaymentGateway>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PaymentService,
        {
          provide: 'PaymentGateway',
          useValue: createMockPaymentGateway(),
        },
      ],
    }).compile();

    service = module.get<PaymentService>(PaymentService);
    gateway = module.get('PaymentGateway');
  });

  it('should create payment successfully', async () => {
    const mockResponse = {
      paymentUrl: 'https://pay.example.com/123',
      qrCode: 'data:image/png;base64,...',
      expiresAt: new Date(),
    };
    gateway.createPayment.mockResolvedValue(mockResponse);

    const result = await service.createPayment({
      orderId: 'order-123',
      amount: 10000,
      paymentMethod: 'ltzf_alipay',
    });

    expect(result.paymentUrl).toBe(mockResponse.paymentUrl);
    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-123',
        amount: 10000,
      })
    );
  });
});
```

### 回调测试
```typescript
describe('Payment Callback', () => {
  it('should handle valid callback', async () => {
    const callbackData = {
      mch_id: 'test-merchant',
      out_trade_no: 'order-123',
      trade_no: 'pay-456',
      total_fee: '100.00',
      status: '1',
      sign: 'valid-signature',
    };

    const response = await request(app.getHttpServer())
      .post('/api/v1/payments/ltzf/notify')
      .set('X-Real-IP', '1.2.3.4') // 白名单IP
      .send(new URLSearchParams(callbackData).toString())
      .expect(200);

    expect(response.text).toBe('success');
  });

  it('should reject invalid signature', async () => {
    const callbackData = {
      mch_id: 'test-merchant',
      out_trade_no: 'order-123',
      sign: 'invalid-signature',
    };

    await request(app.getHttpServer())
      .post('/api/v1/payments/ltzf/notify')
      .set('X-Real-IP', '1.2.3.4')
      .send(new URLSearchParams(callbackData).toString())
      .expect(400);
  });
});
```

## 监控与告警

### 关键指标
- 支付成功率
- 支付创建延迟
- 回调处理延迟
- 回调验签失败率
- 退款成功率

### 告警规则
```yaml
groups:
  - name: payment.rules
    rules:
      - alert: PaymentSuccessRateLow
        expr: rate(payment_success_total[5m]) / rate(payment_total[5m]) < 0.95
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "支付成功率过低"
          
      - alert: PaymentCallbackDelay
        expr: histogram_quantile(0.95, rate(payment_callback_duration_seconds_bucket[5m])) > 5
        for: 1m
        labels:
          severity: warning
        annotations:
          summary: "支付回调处理延迟过高"
```

## 故障排查

### 常见问题
1. **支付创建失败**
   - 检查网关连接状态
   - 验证商户配置
   - 检查签名算法

2. **回调处理失败**
   - 验证IP白名单
   - 检查签名验证
   - 查看幂等冲突

3. **对账不一致**
   - 检查时间同步
   - 验证金额精度
   - 查看状态映射
