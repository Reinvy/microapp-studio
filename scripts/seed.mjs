import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { hashPassword } from 'better-auth/crypto';
import postgres from 'postgres';

const DEFAULT_EMAIL = 'demo@microapp.test';
const DEFAULT_PASSWORD = 'DemoStudio123';
const DEFAULT_NAME = 'Demo MicroApp';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (!process.env.DATABASE_URL) {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL diperlukan untuk menjalankan seed akun.');
  process.exit(1);
}

if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== '1') {
  console.error(
    'Seed akun ditolak di production. Jalankan di lingkungan lokal/test, atau set SEED_ALLOW_PRODUCTION=1 bila benar-benar disengaja.',
  );
  process.exit(1);
}

const email = (process.env.SEED_EMAIL ?? DEFAULT_EMAIL).trim().toLowerCase();
const password = process.env.SEED_PASSWORD ?? DEFAULT_PASSWORD;
const rawName = (process.env.SEED_NAME ?? DEFAULT_NAME).trim();
const name = rawName.length > 0 ? rawName : DEFAULT_NAME;

if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
  console.error(`SEED_EMAIL tidak valid: "${email}". Gunakan alamat email yang valid.`);
  process.exit(1);
}
if (password.length < 8 || password.length > 128) {
  console.error('SEED_PASSWORD harus 8–128 karakter.');
  process.exit(1);
}
if (name.length > 80) {
  console.error('SEED_NAME maksimal 80 karakter.');
  process.exit(1);
}

function safeErrorSummary(error, url) {
  if (!(error instanceof Error)) return { name: 'UnknownError' };
  const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const safeMessage = error.message
    .replace(new RegExp(escapedUrl, 'g'), '[redacted-url]')
    .replace(/:\/\/[^@\s/]+@/g, '://[redacted]@');
  const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
  return { name: error.name, message: safeMessage, ...(code ? { code } : {}) };
}

const passwordHash = await hashPassword(password);
const client = postgres(databaseUrl, { max: 1, onnotice: () => undefined });

try {
  const userId = await client.begin(async (tx) => {
    const existingUsers = await tx`
      SELECT id FROM "user" WHERE email = ${email} LIMIT 1
    `;
    const now = new Date();
    const existing = existingUsers[0];
    if (existing) {
      const id = String(existing.id);
      // Seed bersifat idempoten: bila akun sudah ada, kata sandi & profil
      // dikembalikan ke nilai seed agar kredensial bawaan selalu dapat dipakai.
      await tx`
        UPDATE "user"
        SET name = ${name}, email_verified = true, updated_at = ${now}
        WHERE id = ${id}
      `;
      const existingAccounts = await tx`
        SELECT id FROM account
        WHERE user_id = ${id} AND provider_id = 'credential'
        LIMIT 1
      `;
      const credential = existingAccounts[0];
      if (credential) {
        await tx`
          UPDATE account
          SET password = ${passwordHash}, updated_at = ${now}
          WHERE id = ${String(credential.id)}
        `;
      } else {
        await tx`
          INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
          VALUES (${randomUUID()}, ${id}, 'credential', ${id}, ${passwordHash}, ${now}, ${now})
        `;
      }
      return id;
    }

    const id = randomUUID();
    await tx`
      INSERT INTO "user" (id, name, email, email_verified, studio_theme, created_at, updated_at)
      VALUES (${id}, ${name}, ${email}, true, 'light', ${now}, ${now})
    `;
    await tx`
      INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
      VALUES (${randomUUID()}, ${id}, 'credential', ${id}, ${passwordHash}, ${now}, ${now})
    `;
    return id;
  });

  const usingDefaultPassword = password === DEFAULT_PASSWORD;
  console.log('Akun bawaan siap dipakai login:');
  console.log(`  Email    : ${email}`);
  console.log(`  Kata sandi: ${usingDefaultPassword ? DEFAULT_PASSWORD : '(dari SEED_PASSWORD)'}`);
  console.log(`  Nama     : ${name}`);
  console.log(`  User ID  : ${userId}`);
  console.log('Buka /login lalu masuk lewat tab "Masuk".');
} catch (error) {
  console.error('Seed akun gagal:', safeErrorSummary(error, databaseUrl));
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
