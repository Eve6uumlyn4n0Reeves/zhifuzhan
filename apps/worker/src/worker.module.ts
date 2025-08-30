import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { QueueService } from './services/queue.service';
import { EmailProcessor } from './processors/email.processor';
import { PaymentProcessor } from './processors/payment.processor';
import { WorkerController } from './worker.controller';
import { WorkerService } from './worker.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ScheduleModule.forRoot(),
  ],
  controllers: [WorkerController],
  providers: [
    QueueService,
    EmailProcessor,
    PaymentProcessor,
    WorkerService,
  ],
})
export class WorkerModule implements OnModuleInit {
  constructor(
    private readonly queueService: QueueService,
    private readonly emailProcessor: EmailProcessor,
    private readonly paymentProcessor: PaymentProcessor,
    private readonly configService: ConfigService
  ) {}

  async onModuleInit() {
    // 初始化队列和处理器
    await this.initializeQueues();
  }

  private async initializeQueues() {
    // 创建邮件队列和处理器
    await this.queueService.createQueue('email', {
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    });

    await this.queueService.createWorker(
      'email',
      this.emailProcessor.process.bind(this.emailProcessor),
      {
        concurrency: this.configService.get<number>('EMAIL_WORKER_CONCURRENCY', 3),
      }
    );

    // 创建支付队列和处理器
    await this.queueService.createQueue('payment', {
      defaultJobOptions: {
        removeOnComplete: 200,
        removeOnFail: 100,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
      },
    });

    await this.queueService.createWorker(
      'payment',
      this.paymentProcessor.process.bind(this.paymentProcessor),
      {
        concurrency: this.configService.get<number>('PAYMENT_WORKER_CONCURRENCY', 2),
      }
    );

    // 创建通知队列
    await this.queueService.createQueue('notification', {
      defaultJobOptions: {
        removeOnComplete: 50,
        removeOnFail: 25,
        attempts: 3,
        backoff: {
          type: 'fixed',
          delay: 5000,
        },
      },
    });

    // 创建清理队列
    await this.queueService.createQueue('cleanup', {
      defaultJobOptions: {
        removeOnComplete: 10,
        removeOnFail: 10,
        attempts: 2,
        backoff: {
          type: 'fixed',
          delay: 10000,
        },
      },
    });

    console.log('✅ All queues and workers initialized successfully');
  }
}
