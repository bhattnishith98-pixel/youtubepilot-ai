import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
}

/**
 * Encrypts sensitive API keys or OAuth tokens using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): EncryptedSecret {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

/**
 * Decrypts a secret encrypted with encryptSecret().
 */
export function decryptSecret(secret: EncryptedSecret): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    env.encryptionKey,
    Buffer.from(secret.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(secret.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(secret.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Computes a safe last-4 hint for displaying stored credentials without leaking the key.
 */
export function keyHint(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 4) return '****';
  return `••••${trimmed.slice(-4)}`;
}

/**
 * Generates a deterministic SHA-256 hash of a YouTube upload payload to bind explicit user approval.
 */
export function hashPayload(payload: Record<string, unknown>): string {
  const normalized = JSON.stringify(payload, Object.keys(payload).sort());
  return crypto.createHash('sha256').update(normalized).digest('hex');
}
