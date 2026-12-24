import { z } from 'zod';

export const EMAIL_TRANSPORTS = ['console', 'file', 'resend'] as const;
export type EmailTransport = (typeof EMAIL_TRANSPORTS)[number];

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const NODE_ENVS = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENVS)[number];

export interface Env {
  NODE_ENV: NodeEnv;
  APP_URL: string;
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  EMAIL_TRANSPORT: EmailTransport;
  EMAIL_FROM: string;
  RESEND_API_KEY?: string;
  EMAIL_OUTBOX_DIR?: string;
  SUPPORT_EMAIL?: string;
  LOG_LEVEL: LogLevel;
  PORT: number;
}

const isEmail = (value: string): boolean => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);

const isEmailFrom = (value: string): boolean => {
  const trimmed = value.trim();
  if (trimmed !== value) return false;
  const bracketMatch = /^([^<>@\r\n]+)<([^<>\s]+)>$/.exec(trimmed);
  if (bracketMatch) {
    const name = bracketMatch[1]?.trim() ?? '';
    const address = bracketMatch[2] ?? '';
    return name.length > 0 && isEmail(address);
  }
  return isEmail(trimmed);
};

const isTransport = (value: string): value is EmailTransport =>
  (EMAIL_TRANSPORTS as readonly string[]).includes(value);

const isLogLevel = (value: string): value is LogLevel =>
  (LOG_LEVELS as readonly string[]).includes(value);

const isNodeEnv = (value: string): value is NodeEnv =>
  (NODE_ENVS as readonly string[]).includes(value);

const baseSchema = z.object({
  NODE_ENV: z.string().optional(),
  APP_URL: z.string().min(1, 'required'),
  DATABASE_URL: z.string().min(1, 'required'),
  BETTER_AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  EMAIL_TRANSPORT: z.string().min(1, 'required'),
  EMAIL_FROM: z.string().min(1, 'required'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_OUTBOX_DIR: z.string().optional(),
  SUPPORT_EMAIL: z.string().optional(),
  LOG_LEVEL: z.string().optional(),
  PORT: z.string().optional(),
  MICROAPP_E2E: z.string().optional(),
});

type BaseEnv = z.infer<typeof baseSchema>;

function validateBaseEnv(data: BaseEnv, ctx: z.RefinementCtx): void {
  try {
    const url = new URL(data.APP_URL);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname ||
      data.APP_URL.trim() !== data.APP_URL ||
      (url.pathname !== '/' && url.pathname !== '') ||
      Boolean(url.search) ||
      Boolean(url.hash) ||
      Boolean(url.username) ||
      Boolean(url.password)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_URL'],
        message: 'must be an absolute http(s) origin URL without path, query, or hash',
      });
    }
  } catch {
    ctx.addIssue({
      code: 'custom',
      path: ['APP_URL'],
      message: 'must be an absolute http(s) URL',
    });
  }

  try {
    const url = new URL(data.DATABASE_URL);
    if (
      (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') ||
      !url.hostname ||
      url.pathname.length < 2
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'must be a PostgreSQL connection URL',
      });
    }
  } catch {
    ctx.addIssue({
      code: 'custom',
      path: ['DATABASE_URL'],
      message: 'must be a PostgreSQL connection URL',
    });
  }

  const mode = data.NODE_ENV && isNodeEnv(data.NODE_ENV) ? data.NODE_ENV : 'development';
  const transport = data.EMAIL_TRANSPORT;
  const e2eSeam = data.MICROAPP_E2E === '1';

  if (!isEmailFrom(data.EMAIL_FROM)) {
    ctx.addIssue({
      code: 'custom',
      path: ['EMAIL_FROM'],
      message: 'must be an email address or Name <email@domain>',
    });
  }

  if (data.NODE_ENV !== undefined && !isNodeEnv(data.NODE_ENV)) {
    ctx.addIssue({
      code: 'custom',
      path: ['NODE_ENV'],
      message: 'must be development, test, or production',
    });
  }

  if (!isTransport(transport)) {
    ctx.addIssue({
      code: 'custom',
      path: ['EMAIL_TRANSPORT'],
      message: 'must be console, file, or resend',
    });
  } else {
    if (mode === 'production') {
      if (transport === 'console') {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_TRANSPORT'],
          message: 'console is not allowed in production',
        });
      }
      if (transport === 'file' && !e2eSeam) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_TRANSPORT'],
          message: 'file is test-only',
        });
      }
    }
    if (mode === 'development' && transport === 'file') {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_TRANSPORT'],
        message: 'file is test-only',
      });
    }
    if (transport === 'resend' && !data.RESEND_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'required when EMAIL_TRANSPORT is resend',
      });
    }
    if (transport === 'file' && !data.EMAIL_OUTBOX_DIR) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_OUTBOX_DIR'],
        message: 'required when EMAIL_TRANSPORT is file',
      });
    }
  }

  if (mode === 'production' && !data.SUPPORT_EMAIL) {
    ctx.addIssue({
      code: 'custom',
      path: ['SUPPORT_EMAIL'],
      message: 'required in production',
    });
  }
  if (data.SUPPORT_EMAIL && !isEmail(data.SUPPORT_EMAIL)) {
    ctx.addIssue({
      code: 'custom',
      path: ['SUPPORT_EMAIL'],
      message: 'must be an email address',
    });
  }

  if (data.LOG_LEVEL !== undefined && !isLogLevel(data.LOG_LEVEL)) {
    ctx.addIssue({
      code: 'custom',
      path: ['LOG_LEVEL'],
      message: 'invalid log level',
    });
  }

  if (data.PORT !== undefined) {
    if (!/^\d+$/.test(data.PORT)) {
      ctx.addIssue({
        code: 'custom',
        path: ['PORT'],
        message: 'must be a numeric port',
      });
    } else {
      const port = Number(data.PORT);
      if (port < 1 || port > 65535) {
        ctx.addIssue({
          code: 'custom',
          path: ['PORT'],
          message: 'must be between 1 and 65535',
        });
      }
    }
  }
}

const envSchema = baseSchema.superRefine(validateBaseEnv);

function formatError(issues: readonly z.core.$ZodIssue[]): string {
  const entries = issues.map((issue) => {
    const name = issue.path.length > 0 ? issue.path.map(String).join('.') : 'ENV';
    return `${name} (${issue.message})`;
  });
  const unique = [...new Set(entries)];
  return `Invalid environment configuration: ${unique.join('; ')}`;
}

export function parseEnv(raw: Readonly<Record<string, string | undefined>>): Env {
  const optional = (value: string | undefined): string | undefined =>
    value === undefined || value === '' ? undefined : value;

  const result = envSchema.safeParse({
    NODE_ENV: raw.NODE_ENV,
    APP_URL: raw.APP_URL ?? '',
    DATABASE_URL: raw.DATABASE_URL ?? '',
    BETTER_AUTH_SECRET: raw.BETTER_AUTH_SECRET ?? '',
    EMAIL_TRANSPORT: raw.EMAIL_TRANSPORT ?? '',
    EMAIL_FROM: raw.EMAIL_FROM ?? '',
    RESEND_API_KEY: optional(raw.RESEND_API_KEY),
    EMAIL_OUTBOX_DIR: optional(raw.EMAIL_OUTBOX_DIR),
    SUPPORT_EMAIL: optional(raw.SUPPORT_EMAIL),
    LOG_LEVEL: optional(raw.LOG_LEVEL),
    PORT: optional(raw.PORT),
    MICROAPP_E2E: raw.MICROAPP_E2E,
  });

  if (!result.success) {
    throw new Error(formatError(result.error.issues));
  }

  const data = result.data;
  const mode: NodeEnv =
    data.NODE_ENV !== undefined && isNodeEnv(data.NODE_ENV) ? data.NODE_ENV : 'development';
  const transport = data.EMAIL_TRANSPORT;
  if (!isTransport(transport)) {
    throw new Error('Invalid environment configuration: EMAIL_TRANSPORT');
  }
  const logLevel = data.LOG_LEVEL ?? 'info';
  if (!isLogLevel(logLevel)) {
    throw new Error('Invalid environment configuration: LOG_LEVEL');
  }
  const port = data.PORT !== undefined ? Number(data.PORT) : 3000;

  return {
    NODE_ENV: mode,
    APP_URL: new URL(data.APP_URL).origin,
    DATABASE_URL: data.DATABASE_URL,
    BETTER_AUTH_SECRET: data.BETTER_AUTH_SECRET,
    EMAIL_TRANSPORT: transport,
    EMAIL_FROM: data.EMAIL_FROM,
    RESEND_API_KEY: data.RESEND_API_KEY,
    EMAIL_OUTBOX_DIR: data.EMAIL_OUTBOX_DIR,
    SUPPORT_EMAIL: data.SUPPORT_EMAIL,
    LOG_LEVEL: logLevel,
    PORT: port,
  };
}

let cached: Env | undefined;

export function getEnv(): Env {
  if (!cached) {
    cached = parseEnv(process.env);
  }
  return cached;
}
