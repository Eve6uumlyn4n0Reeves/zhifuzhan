import { Controller, Get, Header } from '@nestjs/common';
import { HealthService } from './health.service';

@Controller('admin')
export class HealthController {
  constructor(private readonly healthService: HealthService) { }

  @Get('health')
  async getHealth() {
    return this.healthService.checkHealth();
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async getMetrics() {
    return this.healthService.getMetrics();
  }
}
