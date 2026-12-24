import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';

const SECRET = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4';

function baseRaw(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NODE_ENV: 'development',
    APP_URL: 'http://localhost:3000',
    DATABASE_URL: 'postgresql://microapp:microapp@127.0.0.1:5433/microapp_studio',
    BETTER_AUTH_SECRET: SECRET,
    EMAIL_TRANSPORT: 'console',
    EMAIL_FROM: 'MicroApp Studio <noreply@example.test>',
    SUPPORT_EMAIL: 'support@example.test',
    ...overrides,
  };
}

describe('parseEnv', () => {
  it('accepts a valid development console configuration', () => {
    const env = parseEnv(baseRaw());
    expect(env.NODE_ENV).toBe('development');
    expect(env.EMAIL_TRANSPORT).toBe('console');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.PORT).toBe(3000);
    expect(env.DATABASE_URL).toContain('microapp_studio');
  });

  it('parses custom port and log level', () => {
    const env = parseEnv(baseRaw({ PORT: '3100', LOG_LEVEL: 'debug' }));
    expect(env.PORT).toBe(3100);
    expect(env.LOG_LEVEL).toBe('debug');
  });

  it('rejects secrets shorter than 32 characters without leaking the value', () => {
    const shortSecret = 'short-secret-value';
    expect(() => parseEnv(baseRaw({ BETTER_AUTH_SECRET: shortSecret }))).toThrow(/BETTER_AUTH_SECRET/);
    try {
      parseEnv(baseRaw({ BETTER_AUTH_SECRET: shortSecret }));
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain(shortSecret);
    }
  });

  it('rejects non-http APP_URL and non-PostgreSQL DATABASE_URL', () => {
    expect(() => parseEnv(baseRaw({ APP_URL: 'ftp://localhost:3000' }))).toThrow(/APP_URL/);
    expect(() => parseEnv(baseRaw({ APP_URL: 'not-a-url' }))).toThrow(/APP_URL/);
    expect(() => parseEnv(baseRaw({ DATABASE_URL: 'mysql://localhost/db' }))).toThrow(/DATABASE_URL/);
    expect(() => parseEnv(baseRaw({ DATABASE_URL: 'postgresql://localhost' }))).toThrow(/DATABASE_URL/);
  });

  it('normalizes APP_URL to origin and rejects path, query, hash, and credentials', () => {
    expect(parseEnv(baseRaw({ APP_URL: 'http://localhost:3000/' })).APP_URL).toBe(
      'http://localhost:3000',
    );
    expect(parseEnv(baseRaw({ APP_URL: 'https://app.example.com/' })).APP_URL).toBe(
      'https://app.example.com',
    );
    expect(parseEnv(baseRaw({ APP_URL: 'https://app.example.com:8443/' })).APP_URL).toBe(
      'https://app.example.com:8443',
    );

    for (const bad of [
      'http://localhost:3000/studio',
      'http://localhost:3000?next=/studio',
      'http://localhost:3000/#top',
      'https://user:pass@example.com',
      ' http://localhost:3000',
      'http://localhost:3000 ',
    ]) {
      expect(() => parseEnv(baseRaw({ APP_URL: bad })), bad).toThrow(/APP_URL/);
    }
  });

  it('validates EMAIL_FROM for plain email and display-name angle bracket forms', () => {
    expect(parseEnv(baseRaw({ EMAIL_FROM: 'noreply@example.test' })).EMAIL_FROM).toBe(
      'noreply@example.test',
    );
    expect(
      parseEnv(baseRaw({ EMAIL_FROM: 'Studio App <noreply@example.test>' })).EMAIL_FROM,
    ).toBe('Studio App <noreply@example.test>');

    for (const bad of ['bukan-email', 'Nama <bukan-email>', '<noreply@example.test>', 'Nama <a@b> extra']) {
      expect(() => parseEnv(baseRaw({ EMAIL_FROM: bad })), bad).toThrow(/EMAIL_FROM/);
    }
  });

  it('rejects missing EMAIL_FROM and invalid transport', () => {
    expect(() => parseEnv(baseRaw({ EMAIL_FROM: '' }))).toThrow(/EMAIL_FROM/);
    expect(() => parseEnv(baseRaw({ EMAIL_TRANSPORT: 'smtp' }))).toThrow(/EMAIL_TRANSPORT/);
  });

  it('requires RESEND_API_KEY for resend and EMAIL_OUTBOX_DIR for file', () => {
    expect(() =>
      parseEnv(baseRaw({ NODE_ENV: 'production', EMAIL_TRANSPORT: 'resend' })),
    ).toThrow(/RESEND_API_KEY/);
    expect(() =>
      parseEnv(baseRaw({ NODE_ENV: 'test', EMAIL_TRANSPORT: 'file' })),
    ).toThrow(/EMAIL_OUTBOX_DIR/);
  });

  it('allows file transport in test with an outbox directory', () => {
    const env = parseEnv(
      baseRaw({
        NODE_ENV: 'test',
        EMAIL_TRANSPORT: 'file',
        EMAIL_OUTBOX_DIR: '.tmp/email-outbox',
      }),
    );
    expect(env.EMAIL_TRANSPORT).toBe('file');
    expect(env.EMAIL_OUTBOX_DIR).toBe('.tmp/email-outbox');
  });

  it('rejects file transport in development regardless of outbox directory', () => {
    expect(() =>
      parseEnv(
        baseRaw({
          NODE_ENV: 'development',
          EMAIL_TRANSPORT: 'file',
          EMAIL_OUTBOX_DIR: '.tmp/email-outbox',
        }),
      ),
    ).toThrow(/EMAIL_TRANSPORT/);
  });

  it('requires production to use resend, EMAIL_FROM, RESEND_API_KEY, and SUPPORT_EMAIL', () => {
    expect(() =>
      parseEnv(baseRaw({ NODE_ENV: 'production', EMAIL_TRANSPORT: 'console' })),
    ).toThrow(/EMAIL_TRANSPORT/);
    expect(() =>
      parseEnv(
        baseRaw({
          NODE_ENV: 'production',
          EMAIL_TRANSPORT: 'file',
          EMAIL_OUTBOX_DIR: '.tmp/email-outbox',
        }),
      ),
    ).toThrow(/EMAIL_TRANSPORT/);
    expect(() =>
      parseEnv(
        baseRaw({
          NODE_ENV: 'production',
          EMAIL_TRANSPORT: 'resend',
          RESEND_API_KEY: 're_placeholder',
          SUPPORT_EMAIL: undefined,
        }),
      ),
    ).toThrow(/SUPPORT_EMAIL/);
    expect(() =>
      parseEnv(
        baseRaw({
          NODE_ENV: 'production',
          EMAIL_TRANSPORT: 'resend',
          RESEND_API_KEY: 're_placeholder',
          EMAIL_FROM: '',
        }),
      ),
    ).toThrow(/EMAIL_FROM/);
  });

  it('accepts the production e2e file-transport seam only with MICROAPP_E2E=1', () => {
    const raw = {
      NODE_ENV: 'production',
      EMAIL_TRANSPORT: 'file',
      EMAIL_OUTBOX_DIR: '/tmp/outbox',
    };
    expect(() => parseEnv(baseRaw(raw))).toThrow(/EMAIL_TRANSPORT/);
    const env = parseEnv(baseRaw({ ...raw, MICROAPP_E2E: '1' }));
    expect(env.EMAIL_TRANSPORT).toBe('file');
    expect(env.NODE_ENV).toBe('production');
  });

  it('accepts valid production resend configuration', () => {
    const env = parseEnv(
      baseRaw({
        NODE_ENV: 'production',
        EMAIL_TRANSPORT: 'resend',
        RESEND_API_KEY: 're_placeholder',
      }),
    );
    expect(env.EMAIL_TRANSPORT).toBe('resend');
    expect(env.SUPPORT_EMAIL).toBe('support@example.test');
  });

  it('rejects invalid PORT and LOG_LEVEL', () => {
    expect(() => parseEnv(baseRaw({ PORT: 'abc' }))).toThrow(/PORT/);
    expect(() => parseEnv(baseRaw({ PORT: '70000' }))).toThrow(/PORT/);
    expect(() => parseEnv(baseRaw({ LOG_LEVEL: 'verbose' }))).toThrow(/LOG_LEVEL/);
  });

  it('lists failing variable names and never values in the error message', () => {
    const secret = 'super-secret-value-that-must-not-appear';
    const url = 'ftp://user:password@invalid.example/path';
    try {
      parseEnv(
        baseRaw({
          BETTER_AUTH_SECRET: secret.slice(0, 20),
          APP_URL: url,
          PORT: 'nope',
        }),
      );
      expect.unreachable();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('APP_URL');
      expect(message).toContain('BETTER_AUTH_SECRET');
      expect(message).toContain('PORT');
      expect(message).not.toContain(secret.slice(0, 20));
      expect(message).not.toContain(url);
    }
  });

  it('documents all PRD environment variables in .env.example without the e2e seam', () => {
    const example = readFileSync(resolve(process.cwd(), '.env.example'), 'utf8');
    const names = [
      'APP_URL',
      'DATABASE_URL',
      'BETTER_AUTH_SECRET',
      'EMAIL_TRANSPORT',
      'EMAIL_FROM',
      'RESEND_API_KEY',
      'EMAIL_OUTBOX_DIR',
      'SUPPORT_EMAIL',
      'LOG_LEVEL',
      'PORT',
    ];
    for (const name of names) {
      expect(example).toMatch(new RegExp(`^${name}=`, 'm'));
    }
    expect(example).not.toContain('MICROAPP_E2E');
  });
});
