import { Worker, Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
const logger = console;
import { PaymentProcessor } from './processors/payment.processor';
// TODO: add more processors as they are implemented
// import { OrderProcessor } from './processors/order.processor';
// import { NotificationProcessor } from './processors/notification.processor';
// import { ScheduledJobsManager } from './scheduled/scheduled-jobs-manager';

export class WorkerManager {
  private redis: Redis;
  private workers: Worker[] = [];
  private queueEvents: QueueEvents[] = [];
  private scheduledJobsManager: any;

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
      db: parseInt(process.env.REDIS_DB || '0'),
      retryDelayOnFailover: 100,
      enableReadyCheck: false,
      maxRetriesPerRequest: null,
    });

    // this.scheduledJobsManager = new ScheduledJobsManager();
  }

  async start() {
    try {
      // 测试 Redis 连接
      await this.redis.ping();
      logger.info('Redis connection established');

      // 启动队列处理器
      await this.startWorkers();

      // 启动定时任务
      // await this.scheduledJobsManager.start();

      logger.info('All workers and scheduled jobs started');
    } catch (error) {
      logger.error('Failed to start worker manager:', error);
      throw error;
    }
  }

  async stop() {
    try {
      // 停止定时任务
      // await this.scheduledJobsManager.stop();

      // 停止所有 workers
      await Promise.all(this.workers.map(worker => worker.close()));

      // 停止所有 queue events
      await Promise.all(this.queueEvents.map(queueEvent => queueEvent.close()));

      // 关闭 Redis 连接
      await this.redis.quit();

      logger.info('Worker manager stopped successfully');
    } catch (error) {
      logger.error('Error stopping worker manager:', error);
      throw error;
    }
  }

  private async startWorkers() {
    const connection = {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
      db: parseInt(process.env.REDIS_DB || '0'),
    };

    // 支付处理队列
    const paymentProcessor = new PaymentProcessor();
    const paymentWorker = new Worker('payment-processing', paymentProcessor.process.bind(paymentProcessor), {
      connection,
      concurrency: 5,
      removeOnComplete: 100,
      removeOnFail: 50,
    });

    // 订单处理队列
    // const orderWorker = new Worker('order-processing', OrderProcessor.process, {
      connection,
      concurrency: 10,
      removeOnComplete: 100,
      removeOnFail: 50,
    });

    // 通知处理队列
    // const notificationWorker = new Worker('notification-processing', NotificationProcessor.process, {
      connection,
      concurrency: 20,
      removeOnComplete: 50,
      removeOnFail: 25,
    });

    this.workers = [paymentWorker];

    // 设置事件监听
    this.workers.forEach((worker, index) => {
      const queueNames = ['payment-processing'];
      const queueName = queueNames[index];

      worker.on('completed', (job) => {
        logger.info(`Job completed: ${job.id} in queue ${queueName}`);
      });

      worker.on('failed', (job, err) => {
        logger.error(`Job failed: ${job?.id} in queue ${queueName}`, err);
      });

      worker.on('error', (err) => {
        logger.error(`Worker error in queue ${queueName}:`, err);
      });

      // 创建队列事件监听器
      const queueEvents = new QueueEvents(queueName, { connection });
      this.queueEvents.push(queueEvents);

      queueEvents.on('waiting', ({ jobId }) => {
        logger.debug(`Job ${jobId} is waiting in queue ${queueName}`);
      });

      queueEvents.on('active', ({ jobId }) => {
        logger.debug(`Job ${jobId} is active in queue ${queueName}`);
      });
    });

    logger.info(`Started ${this.workers.length} workers`);
  }
}
