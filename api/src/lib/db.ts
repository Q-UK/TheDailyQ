import { PrismaMssql } from '@prisma/adapter-mssql';
import { PrismaClient } from '../generated/prisma/client.js';

let client: PrismaClient | undefined;

/** Shared Prisma client, created on first use from DATABASE_URL (sqlserver:// format). */
export function prisma(): PrismaClient {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    client = new PrismaClient({ adapter: new PrismaMssql(url) });
  }
  return client;
}
