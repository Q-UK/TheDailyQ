import { PrismaMssql } from '@prisma/adapter-mssql';
import { PrismaClient } from '../generated/prisma/client.js';

let client: PrismaClient | undefined;

/**
 * DATABASE_URL keeps timeouts in seconds, as the Prisma CLI (migrations) expects.
 * The mssql adapter passes connectionTimeout/connectTimeout/loginTimeout straight
 * to the driver, which reads milliseconds, so convert them here. Without this,
 * "60" meant 60 ms and a paused serverless database could never wake up in time.
 */
export function adapterUrl(url: string): string {
  return url.replace(/;(connectionTimeout|connectTimeout|loginTimeout)=(\d+)/gi, (_, key: string, n: string) => `;${key}=${Number(n) * 1000}`);
}

/** Shared Prisma client, created on first use from DATABASE_URL (sqlserver:// format). */
export function prisma(): PrismaClient {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    client = new PrismaClient({ adapter: new PrismaMssql(adapterUrl(url)) });
  }
  return client;
}
