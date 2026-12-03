import { defineConfig } from 'prisma/config';

// DATABASE_URL uses the sqlserver:// format, e.g.
// sqlserver://HOST:1433;database=DB;user=USER;password={PASSWORD};encrypt=true
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
