import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { db, Database } from '@payment-platform/database';

export const DATABASE_CONNECTION = 'DATABASE_CONNECTION';

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_CONNECTION,
      useFactory: (configService: ConfigService): Database => {
        // 这里可以根据配置创建不同的数据库连接
        return db;
      },
      inject: [ConfigService],
    },
  ],
  exports: [DATABASE_CONNECTION],
})
export class DatabaseModule {}
