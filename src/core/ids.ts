import { customAlphabet } from 'nanoid';

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
const nano = customAlphabet(alphabet, 10);

/** New stable id, optionally prefixed for readability on disk: `pg_4k2...`. */
export function newId(prefix?: string): string {
  return prefix ? `${prefix}_${nano()}` : nano();
}

export const nowIso = () => new Date().toISOString();
