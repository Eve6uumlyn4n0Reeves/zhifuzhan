import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// 数据库连接配置
const connectionString = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/payment_dev';

// 创建连接池
const queryClient = postgres(connectionString, {
  max: 20,
  idle_timeout: 20,
  connect_timeout: 10,
});

// 创建 Drizzle 实例
export const db = drizzle(queryClient, { schema });

// 导出类型
export type Database = typeof db;

// 健康检查函数
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await queryClient`SELECT 1`;
    return true;
  } catch (error) {
    console.error('Database health check failed:', error);
    return false;
  }
}

// 关闭连接
export async function closeDatabaseConnection(): Promise<void> {
  await queryClient.end();
}
