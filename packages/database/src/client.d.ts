import * as schema from './schema';
export declare const db: import("node_modules/drizzle-orm/postgres-js").PostgresJsDatabase<typeof schema>;
export type Database = typeof db;
export declare function checkDatabaseHealth(): Promise<boolean>;
export declare function closeDatabaseConnection(): Promise<void>;
//# sourceMappingURL=client.d.ts.map