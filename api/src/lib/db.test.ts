import { describe, expect, it } from 'vitest';
import { adapterUrl } from './db';

describe('adapterUrl', () => {
  it('converts timeouts from seconds (Prisma CLI) to milliseconds (mssql driver)', () => {
    expect(adapterUrl('sqlserver://h:1433;database=d;password={p;w=1};connectionTimeout=60;encrypt=true')).toBe(
      'sqlserver://h:1433;database=d;password={p;w=1};connectionTimeout=60000;encrypt=true',
    );
    expect(adapterUrl('sqlserver://h;loginTimeout=30')).toBe('sqlserver://h;loginTimeout=30000');
  });

  it('leaves URLs without timeouts alone', () => {
    expect(adapterUrl('sqlserver://h:1433;database=d')).toBe('sqlserver://h:1433;database=d');
  });
});
