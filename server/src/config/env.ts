import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';

dotenv.config();

const rawEncKey = process.env.ENCRYPTION_KEY;
// Derive a stable 32-byte key from ENCRYPTION_KEY, or generate an ephemeral key with warning for local dev.
function deriveEncryptionKey(): { key: Buffer; ephemeral: boolean } {
  if (rawEncKey && rawEncKey.length >= 32) {
    const isHex64 = /^[0-9a-fA-F]{64}$/.test(rawEncKey);
    if (isHex64) {
      return { key: Buffer.from(rawEncKey, 'hex'), ephemeral: false };
    }
    return { key: crypto.createHash('sha256').update(rawEncKey).digest(), ephemeral: false };
  }
  return {
    key: crypto.createHash('sha256').update('youtubepilot-local-ephemeral-dev-key').digest(),
    ephemeral: true,
  };
}

const enc = deriveEncryptionKey();

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL ?? '',
  encryptionKey: enc.key,
  encryptionKeyEphemeral: enc.ephemeral,
  sessionSecret: process.env.SESSION_SECRET ?? crypto.randomBytes(32).toString('hex'),
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? 'http://localhost:4000/api/auth/google/callback',
  youtubeDailyQuotaLimit: Number(process.env.YOUTUBE_DAILY_QUOTA_LIMIT ?? 10000),
  mediaStorageDir: path.resolve(process.env.MEDIA_STORAGE_DIR ?? './storage'),
  ffmpegPath: process.env.FFMPEG_PATH ?? 'ffmpeg',
};

export const isGoogleOAuthConfigured = (): boolean =>
  Boolean(env.googleClientId && env.googleClientSecret && !env.googleClientId.includes('your-google-oauth'));

export const isDatabaseConfigured = (): boolean => Boolean(env.databaseUrl);
