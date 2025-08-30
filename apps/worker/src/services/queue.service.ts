import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue, QueueOptions, Worker, WorkerOptions } from 'bullmq';
import { Redis } from 'ioredis';
import { Counter, Histogram } from 'prom-client';

export interface QueueJobData {
  id?: string;
  type: string;
  payload: any;
  priority?: number;
  delay?: number;
  attempts?: number;
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
}

export interface QueueJobResult {
  success: boolean;
  result?: any;
  error?: string;
}

export type JobProcessor<T = any> = (job: Job<T>) => Promise<QueueJobResult>;

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly redis: Redis;
  private readonly queues = new Map<string, Queue>();
  private readonly workers = new Map<string, Worker>();
  private readonly processors = new Map<string, JobProcessor>();

  private readonly jobProcessed = new Counter({ name: 'worker_jobs_processed_total', help: 'Total jobs processed', labelNames: ['queue', 'name', 'status'] });
  private readonly jobDuration = new Histogram({ name: 'worker_job_duration_seconds', help: 'Job duration seconds', labelNames: ['queue', 'name', 'status'], buckets: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10] });

  constructor(private readonly configService: ConfigService) {
    // 初始化Redis连接
    this.redis = new Redis({
      host: this.configService.get<string>('REDIS_HOST', 'localhost'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD'),
      db: this.configService.get<number>('REDIS_DB', 0),
      maxRetriesPerRequest: 3,
      retryDelayOnFailover: 100,
      lazyConnect: true,
    });
  }

  async onModuleInit() {
    try {
      await this.redis.connect();
      this.logger.log('Connected to Redis for queue processing');

      // 初始化默认队列
      await this.initializeDefaultQueues();
    } catch (error) {
      this.logger.error('Failed to connect to Redis:', error);
    }
  }

  async onModuleDestroy() {
    // 关闭所有workers
    for (const [name, worker] of this.workers) {
      await worker.close();
      this.logger.log(`Closed worker: ${name}`);
    }

    // 关闭所有队ues
    for (const [name, queue] of this.queues) {
      await queue.close();
      this.logger.log(`Closed queue: ${name}`);
    }

    // 关闭Redis连接
    await this.redis.disconnect();
    this.logger.log('Disconnected from Redis');
  }

  /**
   * 创建队列
   */
  async createQueue(name: string, options?: QueueOptions): Promise<Queue> {
    if (this.queues.has(name)) {
      return this.queues.get(name)!;
    }

    const defaultOptions: QueueOptions = {
      connection: this.redis,
      defaultJobOptions: {
        removeOnComplete: 100, // 保留最近100个完成的任务
        removeOnFail: 50, // 保留最近50个失败的任务
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    };

    const queue = new Queue(name, { ...defaultOptions, ...options });
    this.queues.set(name, queue);

    this.logger.log(`Created queue: ${name}`);
    return queue;
  }

  /**
   * 创建Worker
   */
  async createWorker(
    queueName: string,
    processor: JobProcessor,
    options?: WorkerOptions
  ): Promise<Worker> {
    if (this.workers.has(queueName)) {
      await this.workers.get(queueName)!.close();
    }

    const defaultOptions: WorkerOptions = {
      connection: this.redis,
      concurrency: this.configService.get<number>('QUEUE_CONCURRENCY', 5),
      maxStalledCount: 1,
      stalledInterval: 30000,
    };

    const worker = new Worker(
      queueName,
      async (job: Job) => {
        const start = process.hrtime.bigint();
        try {
          this.logger.log(`Processing job ${job.id} of type ${job.data.type}`);
          const result = await processor(job);

          if (result.success) {
            this.logger.log(`Job ${job.id} completed successfully`);
            const dur = Number(process.hrtime.bigint() - start) / 1e9;
            const labelName = job.name || job.data.type || 'unknown';
            this.jobDuration.labels(queueName, labelName, 'success').observe(dur);
            this.jobProcessed.labels(queueName, labelName, 'success').inc();
            return result.result;
          } else {
            this.logger.error(`Job ${job.id} failed: ${result.error}`);
            const dur = Number(process.hrtime.bigint() - start) / 1e9;
            const labelName = job.name || job.data.type || 'unknown';
            this.jobDuration.labels(queueName, labelName, 'failed').observe(dur);
            this.jobProcessed.labels(queueName, labelName, 'failed').inc();
            throw new Error(result.error);
          }
        } catch (error) {
          this.logger.error(`Job ${job.id} processing error:`, error);
          const dur = Number(process.hrtime.bigint() - start) / 1e9;
          const labelName = job.name || (job as any)?.data?.type || 'unknown';
          this.jobDuration.labels(queueName, labelName, 'error').observe(dur);
          this.jobProcessed.labels(queueName, labelName, 'error').inc();
          throw error;
        }
      },
      { ...defaultOptions, ...options }
    );

    // 设置事件监听器
    worker.on('completed', (job) => {
      this.logger.log(`Job ${job.id} completed`);
    });

    worker.on('failed', (job, err) => {
      this.logger.error(`Job ${job?.id} failed:`, err);
    });

    worker.on('stalled', (jobId) => {
      this.logger.warn(`Job ${jobId} stalled`);
    });

    this.workers.set(queueName, worker);
    this.processors.set(queueName, processor);

    this.logger.log(`Created worker for queue: ${queueName}`);
    return worker;
  }

  /**
   * 添加任务到队列
   */
  async addJob(queueName: string, jobData: QueueJobData): Promise<Job> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    const jobOptions: any = {
      priority: jobData.priority,
      delay: jobData.delay,
      attempts: jobData.attempts,
    };

    if (jobData.backoff) {
      jobOptions.backoff = jobData.backoff;
    }

    const job = await queue.add(jobData.type, jobData.payload, jobOptions);

    this.logger.log(`Added job ${job.id} to queue ${queueName}`);
    return job;
  }

  /**
   * 获取队列统计信息
   */
  async getQueueStats(queueName: string): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
    paused: number;
  }> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    const [waiting, active, completed, failed, delayed, paused] = await Promise.all([
      queue.getWaiting(),
      queue.getActive(),
      queue.getCompleted(),
      queue.getFailed(),
      queue.getDelayed(),
      queue.getPaused(),
    ]);

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
      delayed: delayed.length,
      paused: paused.length,
    };
  }

  /**
   * 暂停队列
   */
  async pauseQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    await queue.pause();
    this.logger.log(`Paused queue: ${queueName}`);
  }

  /**
   * 恢复队列
   */
  async resumeQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    await queue.resume();
    this.logger.log(`Resumed queue: ${queueName}`);
  }

  /**
   * 清空队列
   */
  async cleanQueue(queueName: string, grace: number = 0): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    await queue.drain();
    this.logger.log(`Cleaned queue: ${queueName}`);
  }

  /**
   * 获取任务详情
   */
  async getJob(queueName: string, jobId: string): Promise<Job | null> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    return queue.getJob(jobId);
  }

  /**
   * 重试失败的任务
   */
  async retryFailedJobs(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (!queue) {
      throw new Error(`Queue ${queueName} not found`);
    }

    const failedJobs = await queue.getFailed();

    for (const job of failedJobs) {
      await job.retry();
    }

    this.logger.log(`Retried ${failedJobs.length} failed jobs in queue: ${queueName}`);
  }

  /**
   * 初始化默认队列
   */
  private async initializeDefaultQueues(): Promise<void> {
    const defaultQueues = [
      'email',
      'payment',
      'order',
      'notification',
      'cleanup',
    ];

    for (const queueName of defaultQueues) {
      await this.createQueue(queueName);
    }

    this.logger.log('Initialized default queues');
  }

  /**
   * 获取所有队列名称
   */
  getQueueNames(): string[] {
    return Array.from(this.queues.keys());
  }

  /**
   * 检查队列是否存在
   */
  hasQueue(queueName: string): boolean {
    return this.queues.has(queueName);
  }

  /**
   * 检查Worker是否存在
   */
  hasWorker(queueName: string): boolean {
    return this.workers.has(queueName);
  }
}
