import { mkdir, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { copy, interpolate } from '@/lib/copy';
import type { Env } from '@/lib/env';

export interface MagicLinkEmail {
  to: string;
  url: string;
}

export interface EmailTransport {
  sendMagicLink(message: MagicLinkEmail): Promise<void>;
}

async function sendFileTransport(directory: string, message: MagicLinkEmail): Promise<void> {
  const targetDir = resolve(directory);
  await mkdir(targetDir, { recursive: true });
  const filename = `${Date.now()}-${randomUUID()}.json`;
  const finalPath = resolve(targetDir, filename);
  const tempPath = resolve(targetDir, `.${filename}.tmp`);
  const payload = JSON.stringify({
    to: message.to,
    url: message.url,
    createdAt: new Date().toISOString(),
  });
  await writeFile(tempPath, payload, { encoding: 'utf8', mode: 0o600 });
  await rename(tempPath, finalPath);
}

export function createEmailTransport(env: Env): EmailTransport {
  if (env.EMAIL_TRANSPORT === 'console') {
    return {
      async sendMagicLink(message) {
        process.stdout.write(`${message.url}\n`);
      },
    };
  }

  if (env.EMAIL_TRANSPORT === 'file') {
    const directory = env.EMAIL_OUTBOX_DIR;
    if (!directory) {
      throw new Error('EMAIL_OUTBOX_DIR is required for file email transport');
    }
    return {
      async sendMagicLink(message) {
        await sendFileTransport(directory, message);
      },
    };
  }

  if (env.EMAIL_TRANSPORT === 'resend') {
    const apiKey = env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error('RESEND_API_KEY is required for resend email transport');
    }
    return {
      async sendMagicLink(message) {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: message.to,
            subject: copy.email.subject,
            text: interpolate(copy.email.text, { url: message.url }),
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          throw new Error(`Resend email request failed with status ${response.status}`);
        }
      },
    };
  }

  throw new Error('Unsupported email transport');
}
