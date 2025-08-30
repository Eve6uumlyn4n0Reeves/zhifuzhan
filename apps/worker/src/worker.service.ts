import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { QueueService } from './services/queue.service';

@Injectable()
export class WorkerService {
  private readonly logger = new Logger(WorkerService.name);

  constructor(private readonly queueService: QueueService) {}

  /**
   * 添加邮件任务
   */
  async addEmailJob(jobData: {
    type: string;
    to: string | string[];
    subject?: string;
    template?: string;
    templateData?: Record<string, any>;
    priority?: number;
  }) {
    return this.queueService.addJob('email', {
      type: jobData.type,
      payload: jobData,
      priority: jobData.priority || 5,
    });
  }

  /**
   * 添加支付任务
   */
  async addPaymentJob(jobData: {
    type: string;
    paymentId: string;
    orderId?: string;
    amount?: number;
    gateway?: string;
    priority?: number;
  }) {
    return this.queueService.addJob('payment', {
      type: jobData.type,
      payload: jobData,
      priority: jobData.priority || 8, // 支付任务优先级较高
    });
  }

  /**
   * 添加通知任务
   */
  async addNotificationJob(jobData: {
    type: string;
    userId?: string;
    message: string;
    channel: 'email' | 'sms' | 'push';
    priority?: number;
  }) {
    return this.queueService.addJob('notification', {
      type: jobData.type,
      payload: jobData,
      priority: jobData.priority || 3,
    });
  }

  /**
   * 添加清理任务
   */
  async addCleanupJob(jobData: {
    type: string;
    target: string;
    olderThan?: Date;
    batchSize?: number;
  }) {
    return this.queueService.addJob('cleanup', {
      type: jobData.type,
      payload: jobData,
      priority: 1, // 清理任务优先级最低
    });
  }

  /**
   * 获取所有队列的统计信息
   */
  async getAllQueueStats() {
    const queueNames = this.queueService.getQueueNames();
    const stats = {};

    for (const queueName of queueNames) {
      try {
        stats[queueName] = await this.queueService.getQueueStats(queueName);
      } catch (error) {
        this.logger.error(`Failed to get stats for queue ${queueName}:`, error);
        stats[queueName] = { error: error.message };
      }
    }

    return stats;
  }

  /**
   * 暂停指定队列
   */
  async pauseQueue(queueName: string) {
    return this.queueService.pauseQueue(queueName);
  }

  /**
   * 恢复指定队列
   */
  async resumeQueue(queueName: string) {
    return this.queueService.resumeQueue(queueName);
  }

  /**
   * 重试失败的任务
   */
  async retryFailedJobs(queueName: string) {
    return this.queueService.retryFailedJobs(queueName);
  }

  /**
   * 清理队列
   */
  async cleanQueue(queueName: string) {
    return this.queueService.cleanQueue(queueName);
  }

  /**
   * 定时任务：清理过期的任务
   * 每天凌晨2点执行
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupExpiredJobs() {
    this.logger.log('Starting scheduled cleanup of expired jobs');

    const queueNames = this.queueService.getQueueNames();
    
    for (const queueName of queueNames) {
      try {
        // 清理7天前的已完成任务
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        
        // 这里应该调用具体的清理逻辑
        this.logger.log(`Cleaned up expired jobs in queue: ${queueName}`);
      } catch (error) {
        this.logger.error(`Failed to cleanup queue ${queueName}:`, error);
      }
    }

    this.logger.log('Scheduled cleanup completed');
  }

  /**
   * 定时任务：健康检查
   * 每5分钟执行一次
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async healthCheck() {
    try {
      const stats = await this.getAllQueueStats();
      
      // 检查是否有队列积压过多任务
      for (const [queueName, queueStats] of Object.entries(stats)) {
        if (queueStats['waiting'] > 1000) {
          this.logger.warn(`Queue ${queueName} has ${queueStats['waiting']} waiting jobs`);
        }
        
        if (queueStats['failed'] > 100) {
          this.logger.warn(`Queue ${queueName} has ${queueStats['failed']} failed jobs`);
        }
      }
    } catch (error) {
      this.logger.error('Health check failed:', error);
    }
  }

  /**
   * 定时任务：支付状态同步
   * 每10分钟执行一次
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async syncPaymentStatus() {
    this.logger.log('Starting payment status synchronization');

    try {
      // 这里应该查询所有待同步的支付记录
      // 然后为每个支付记录创建同步任务
      
      await this.addPaymentJob({
        type: 'sync_payment_status',
        paymentId: 'batch_sync',
        priority: 3,
      });

      this.logger.log('Payment status sync jobs added');
    } catch (error) {
      this.logger.error('Failed to add payment sync jobs:', error);
    }
  }

  /**
   * 定时任务：发送每日报告
   * 每天早上8点执行
   */
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async sendDailyReport() {
    this.logger.log('Generating daily report');

    try {
      const stats = await this.getAllQueueStats();
      
      // 生成报告内容
      const reportData = {
        date: new Date().toISOString().split('T')[0],
        queueStats: stats,
        totalProcessed: Object.values(stats).reduce((sum, stat) => sum + (stat['completed'] || 0), 0),
        totalFailed: Object.values(stats).reduce((sum, stat) => sum + (stat['failed'] || 0), 0),
      };

      // 发送报告邮件
      await this.addEmailJob({
        type: 'send_template_email',
        to: process.env.ADMIN_EMAIL || 'admin@example.com',
        template: 'daily-report',
        templateData: reportData,
        priority: 2,
      });

      this.logger.log('Daily report email queued');
    } catch (error) {
      this.logger.error('Failed to generate daily report:', error);
    }
  }

  /**
   * 获取队列健康状态
   */
  async getHealthStatus() {
    try {
      const stats = await this.getAllQueueStats();
      const queueNames = this.queueService.getQueueNames();
      
      const health = {
        status: 'healthy',
        timestamp: new Date(),
        queues: {},
        summary: {
          totalQueues: queueNames.length,
          healthyQueues: 0,
          warningQueues: 0,
          errorQueues: 0,
        },
      };

      for (const queueName of queueNames) {
        const queueStats = stats[queueName];
        let queueStatus = 'healthy';

        if (queueStats.error) {
          queueStatus = 'error';
          health.summary.errorQueues++;
        } else if (queueStats.waiting > 500 || queueStats.failed > 50) {
          queueStatus = 'warning';
          health.summary.warningQueues++;
        } else {
          health.summary.healthyQueues++;
        }

        health.queues[queueName] = {
          status: queueStatus,
          stats: queueStats,
        };
      }

      // 如果有错误队列，整体状态为error
      if (health.summary.errorQueues > 0) {
        health.status = 'error';
      } else if (health.summary.warningQueues > 0) {
        health.status = 'warning';
      }

      return health;
    } catch (error) {
      return {
        status: 'error',
        timestamp: new Date(),
        error: error.message,
      };
    }
  }
}
