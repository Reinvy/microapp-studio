import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { sanitizeError, sanitizeText } from '@/lib/security';
import { createEmailTransport } from './email';

const env = getEnv();
const isProduction = env.NODE_ENV === 'production';
const emailTransport = createEmailTransport(env);

function redactAuthLogText(value: string): string {
  return sanitizeText(value)
    .replace(/:\/\/[^@\s/]+@/g, '://[redacted]@')
    .replace(/([?&](?:token|code|key|secret|password)=)[^&\s]+/gi, '$1[redacted]');
}

export const auth = betterAuth({
  appName: 'MicroApp Studio',
  logger: {
    disabled: false,
    level: 'warn',
    disableColors: true,
    log: (level, message, ...args) => {
      try {
        const safeMessage = redactAuthLogText(message);
        const safeArgs = args.map((arg: unknown) => {
          if (arg instanceof Error) return sanitizeError(arg);
          if (typeof arg === 'string') return redactAuthLogText(arg);
          if (typeof arg === 'object' && arg !== null) return sanitizeError(arg);
          return arg === undefined ? undefined : String(arg);
        });
        const logger = getLogger();
        if (level === 'error') logger.error({ args: safeArgs }, safeMessage);
        else if (level === 'warn') logger.warn({ args: safeArgs }, safeMessage);
        else logger.info({ args: safeArgs }, safeMessage);
      } catch {
        // Logging must never break auth flows.
      }
    },
  },
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema,
  }),
  rateLimit: {
    enabled: false,
  },
  advanced: {
    useSecureCookies: isProduction,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      studioTheme: {
        type: 'string',
        required: true,
        defaultValue: 'light',
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => ({
          data: {
            ...session,
            ipAddress: null,
            userAgent: null,
          },
        }),
      },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 900,
      storeToken: 'hashed',
      sendMagicLink: async ({ email, url }) => {
        await emailTransport.sendMagicLink({ to: email, url });
      },
    }),
    nextCookies(),
  ],
});
