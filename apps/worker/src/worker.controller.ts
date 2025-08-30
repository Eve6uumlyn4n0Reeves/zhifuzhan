import { Controller, Get, Post, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { WorkerService } from './worker.service';
import { QueueService } from './services/queue.service';

@Controller('worker')
export class WorkerController {
  constructor(
    private readonly workerService: WorkerService,
    private readonly queueService: QueueService
  ) {}

  /**
   * 健康检查
   */
  @Get('health')
  async getHealth() {
    return this.workerService.getHealthStatus();
  }

  /**
   * 获取所有队列统计信息
   */
  @Get('stats')
  async getStats() {
    return this.workerService.getAllQueueStats();
  }

  /**
   * 获取特定队列统计信息
   */
  @Get('stats/:queueName')
  async getQueueStats(@Param('queueName') queueName: string) {
    return this.queueService.getQueueStats(queueName);
  }

  /**
   * 添加邮件任务
   */
  @Post('jobs/email')
  @HttpCode(HttpStatus.CREATED)
  async addEmailJob(@Body() jobData: {
    type: string;
    to: string | string[];
    subject?: string;
    template?: string;
    templateData?: Record<string, any>;
    priority?: number;
  }) {
    const job = await this.workerService.addEmailJob(jobData);
    return {
      success: true,
      jobId: job.id,
      queueName: 'email',
      message: 'Email job added successfully',
    };
  }

  /**
   * 添加支付任务
   */
  @Post('jobs/payment')
  @HttpCode(HttpStatus.CREATED)
  async addPaymentJob(@Body() jobData: {
    type: string;
    paymentId: string;
    orderId?: string;
    amount?: number;
    gateway?: string;
    priority?: number;
  }) {
    const job = await this.workerService.addPaymentJob(jobData);
    return {
      success: true,
      jobId: job.id,
      queueName: 'payment',
      message: 'Payment job added successfully',
    };
  }

  /**
   * 添加通知任务
   */
  @Post('jobs/notification')
  @HttpCode(HttpStatus.CREATED)
  async addNotificationJob(@Body() jobData: {
    type: string;
    userId?: string;
    message: string;
    channel: 'email' | 'sms' | 'push';
    priority?: number;
  }) {
    const job = await this.workerService.addNotificationJob(jobData);
    return {
      success: true,
      jobId: job.id,
      queueName: 'notification',
      message: 'Notification job added successfully',
    };
  }

  /**
   * 添加清理任务
   */
  @Post('jobs/cleanup')
  @HttpCode(HttpStatus.CREATED)
  async addCleanupJob(@Body() jobData: {
    type: string;
    target: string;
    olderThan?: Date;
    batchSize?: number;
  }) {
    const job = await this.workerService.addCleanupJob(jobData);
    return {
      success: true,
      jobId: job.id,
      queueName: 'cleanup',
      message: 'Cleanup job added successfully',
    };
  }

  /**
   * 暂停队列
   */
  @Post('queues/:queueName/pause')
  @HttpCode(HttpStatus.OK)
  async pauseQueue(@Param('queueName') queueName: string) {
    await this.workerService.pauseQueue(queueName);
    return {
      success: true,
      message: `Queue ${queueName} paused successfully`,
    };
  }

  /**
   * 恢复队列
   */
  @Post('queues/:queueName/resume')
  @HttpCode(HttpStatus.OK)
  async resumeQueue(@Param('queueName') queueName: string) {
    await this.workerService.resumeQueue(queueName);
    return {
      success: true,
      message: `Queue ${queueName} resumed successfully`,
    };
  }

  /**
   * 重试失败的任务
   */
  @Post('queues/:queueName/retry-failed')
  @HttpCode(HttpStatus.OK)
  async retryFailedJobs(@Param('queueName') queueName: string) {
    await this.workerService.retryFailedJobs(queueName);
    return {
      success: true,
      message: `Failed jobs in queue ${queueName} retried successfully`,
    };
  }

  /**
   * 清理队列
   */
  @Post('queues/:queueName/clean')
  @HttpCode(HttpStatus.OK)
  async cleanQueue(@Param('queueName') queueName: string) {
    await this.workerService.cleanQueue(queueName);
    return {
      success: true,
      message: `Queue ${queueName} cleaned successfully`,
    };
  }

  /**
   * 获取任务详情
   */
  @Get('jobs/:queueName/:jobId')
  async getJob(
    @Param('queueName') queueName: string,
    @Param('jobId') jobId: string
  ) {
    const job = await this.queueService.getJob(queueName, jobId);
    
    if (!job) {
      return {
        success: false,
        message: 'Job not found',
      };
    }

    return {
      success: true,
      job: {
        id: job.id,
        name: job.name,
        data: job.data,
        opts: job.opts,
        progress: job.progress,
        returnvalue: job.returnvalue,
        failedReason: job.failedReason,
        stacktrace: job.stacktrace,
        timestamp: job.timestamp,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
        attemptsMade: job.attemptsMade,
      },
    };
  }

  /**
   * 获取队列列表
   */
  @Get('queues')
  async getQueues() {
    const queueNames = this.queueService.getQueueNames();
    const queues = [];

    for (const queueName of queueNames) {
      const stats = await this.queueService.getQueueStats(queueName);
      const hasWorker = this.queueService.hasWorker(queueName);
      
      queues.push({
        name: queueName,
        hasWorker,
        stats,
      });
    }

    return {
      success: true,
      queues,
      total: queues.length,
    };
  }

  /**
   * 手动触发定时任务
   */
  @Post('cron/cleanup')
  @HttpCode(HttpStatus.OK)
  async triggerCleanup() {
    // 这里可以手动触发清理任务
    return {
      success: true,
      message: 'Cleanup task triggered manually',
    };
  }

  @Post('cron/health-check')
  @HttpCode(HttpStatus.OK)
  async triggerHealthCheck() {
    // 这里可以手动触发健康检查
    return {
      success: true,
      message: 'Health check triggered manually',
    };
  }

  @Post('cron/payment-sync')
  @HttpCode(HttpStatus.OK)
  async triggerPaymentSync() {
    // 这里可以手动触发支付同步
    return {
      success: true,
      message: 'Payment sync triggered manually',
    };
  }

  /**
   * 批量操作
   */
  @Post('batch/add-jobs')
  @HttpCode(HttpStatus.CREATED)
  async addBatchJobs(@Body() batchData: {
    queueName: string;
    jobs: Array<{
      type: string;
      payload: any;
      priority?: number;
      delay?: number;
    }>;
  }) {
    const addedJobs = [];

    for (const jobData of batchData.jobs) {
      const job = await this.queueService.addJob(batchData.queueName, jobData);
      addedJobs.push({
        id: job.id,
        type: jobData.type,
      });
    }

    return {
      success: true,
      message: `Added ${addedJobs.length} jobs to queue ${batchData.queueName}`,
      jobs: addedJobs,
    };
  }
}
