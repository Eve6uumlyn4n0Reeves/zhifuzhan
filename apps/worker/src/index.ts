import 'dotenv/config';
import { logger } from './utils/logger';
import { WorkerManager } from './worker-manager';
import { gracefulShutdown } from './utils/graceful-shutdown';

async function bootstrap() {
  try {
    logger.info('Starting Payment Platform Worker...');

    const workerManager = new WorkerManager();
    await workerManager.start();

    logger.info('Worker started successfully');

    // 设置优雅关闭
    gracefulShutdown(async () => {
      logger.info('Shutting down worker...');
      await workerManager.stop();
      logger.info('Worker stopped');
    });

  } catch (error) {
    logger.error('Failed to start worker:', error);
    process.exit(1);
  }
}

bootstrap();
