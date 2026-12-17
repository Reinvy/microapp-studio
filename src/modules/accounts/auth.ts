import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { getEnv } from '@/lib/env';
import { createEmailTransport } from './email';

const env = getEnv();
const isProduction = env.NODE_ENV === 'production';
const emailTransport = createEmailTransport(env);

export const auth = betterAuth({
  appName: 'MicroApp Studio',
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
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
        defaultValue: 'system',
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
