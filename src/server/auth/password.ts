import "server-only";

import { hash, verify } from "@node-rs/argon2";

// argon2id dengan parameter bawaan pustaka (rekomendasi OWASP).
export function hashPassword(password: string) {
  return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

export const MIN_PASSWORD_LENGTH = 8;
