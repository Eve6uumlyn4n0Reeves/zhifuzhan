import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import * as schema from './schema';

async function main() {
  const connectionString = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/payment_dev';
  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client, { schema });
  try {
    await migrate(db, { migrationsFolder: './src/migrations' });
    console.log('Database migration completed');
  } catch (err) {
    console.error('Database migration failed:', err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();

