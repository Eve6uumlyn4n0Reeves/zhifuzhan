import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';

@Injectable()
export class HealthService extends HealthIndicator {
  async checkDatabase(): Promise<HealthIndicatorResult> {
    try {
      // TODO: Implement actual database check
      // This would typically check if database connection is alive
      const isHealthy = true;
      
      return this.getStatus('database', isHealthy, {
        message: 'Database is running',
      });
    } catch (error) {
      throw new HealthCheckError(
        'Database check failed',
        this.getStatus('database', false, {
          message: error instanceof Error ? error.message : 'Unknown error',
        }),
      );
    }
  }

  async checkRedis(): Promise<HealthIndicatorResult> {
    try {
      // TODO: Implement actual Redis check
      // This would typically ping Redis server
      const isHealthy = true;
      
      return this.getStatus('redis', isHealthy, {
        message: 'Redis is running',
      });
    } catch (error) {
      throw new HealthCheckError(
        'Redis check failed',
        this.getStatus('redis', false, {
          message: error instanceof Error ? error.message : 'Unknown error',
        }),
      );
    }
  }

  async checkMemory(): Promise<HealthIndicatorResult> {
    const heapUsed = process.memoryUsage().heapUsed;
    const heapTotal = process.memoryUsage().heapTotal;
    const threshold = 0.95; // 95% memory usage threshold
    
    const isHealthy = heapUsed / heapTotal < threshold;
    
    return this.getStatus('memory', isHealthy, {
      heapUsed: Math.round(heapUsed / 1024 / 1024),
      heapTotal: Math.round(heapTotal / 1024 / 1024),
      percentage: Math.round((heapUsed / heapTotal) * 100),
    });
  }

  async checkDisk(): Promise<HealthIndicatorResult> {
    try {
      // TODO: Implement actual disk space check
      // This would check available disk space
      const isHealthy = true;
      
      return this.getStatus('disk', isHealthy, {
        message: 'Disk space is sufficient',
      });
    } catch (error) {
      throw new HealthCheckError(
        'Disk check failed',
        this.getStatus('disk', false, {
          message: error instanceof Error ? error.message : 'Unknown error',
        }),
      );
    }
  }

  async checkReadiness(): Promise<Array<{ name: string; status: string; message?: string }>> {
    const checks = [];
    
    // Check database
    try {
      await this.checkDatabase();
      checks.push({ name: 'database', status: 'up' });
    } catch (error) {
      checks.push({ name: 'database', status: 'down', message: error instanceof Error ? error.message : 'Unknown error' });
    }
    
    // Check Redis
    try {
      await this.checkRedis();
      checks.push({ name: 'redis', status: 'up' });
    } catch (error) {
      checks.push({ name: 'redis', status: 'down', message: error instanceof Error ? error.message : 'Unknown error' });
    }
    
    // Check memory
    try {
      const memCheck = await this.checkMemory();
      const memData = memCheck.memory;
      if (memData) {
        checks.push({ 
          name: 'memory', 
          status: memData.status === 'up' ? 'up' : 'down',
          message: `Heap: ${memData.heapUsed}MB / ${memData.heapTotal}MB (${memData.percentage}%)`
        });
      } else {
        checks.push({ name: 'memory', status: 'up', message: 'Memory check passed' });
      }
    } catch (error) {
      checks.push({ name: 'memory', status: 'down', message: error instanceof Error ? error.message : 'Unknown error' });
    }
    
    return checks;
  }
}
