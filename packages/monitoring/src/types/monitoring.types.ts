export interface HealthCheckResult {
  status: 'ok' | 'error';
  info?: Record<string, any>;
  error?: Record<string, any>;
  details: Record<string, any>;
}

export interface SystemMetrics {
  timestamp: string;
  uptime: number;
  memory: {
    used: number;
    total: number;
    percentage: number;
  };
  cpu: {
    usage: number;
  };
  requests: {
    total: number;
    rate: number;
  };
  errors: {
    total: number;
    rate: number;
  };
}

export interface DatabaseMetrics {
  connections: {
    active: number;
    idle: number;
    total: number;
  };
  queries: {
    total: number;
    slow: number;
    failed: number;
  };
  responseTime: {
    avg: number;
    p95: number;
    p99: number;
  };
}

export interface PaymentMetrics {
  transactions: {
    total: number;
    successful: number;
    failed: number;
    pending: number;
  };
  volume: {
    total: number;
    currency: string;
  };
  responseTime: {
    avg: number;
    p95: number;
    p99: number;
  };
  gateways: Record<string, {
    transactions: number;
    successRate: number;
    avgResponseTime: number;
  }>;
}

export interface AlertConfig {
  name: string;
  condition: string;
  threshold: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  enabled: boolean;
}
