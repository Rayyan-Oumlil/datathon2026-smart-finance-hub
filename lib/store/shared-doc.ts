import { gunzipSync, gzipSync } from 'node:zlib';
import { getBackend, tables } from './client';

// Small documents every visitor reads (the day's market signals). One gzipped item in the profile table under its
// own key, so every web instance sees the same one and a restart loses nothing. Replaced whole, never a log.

const keyOf = (name: string) => `shared#${name}`;

// DynamoDB refuses an item over 400 KB; this leaves room for the key
const MAX_PACKED_BYTES = 390_000;

export async function readShared<T>(name: string): Promise<T | null> {
    const item = await getBackend().get(tables.profile(), { userId: keyOf(name) });
    return item ? JSON.parse(gunzipSync(Buffer.from(String(item.gz), 'base64')).toString('utf8')) as T : null;
}

export async function writeShared(name: string, value: unknown): Promise<void> {
    const gz = gzipSync(JSON.stringify(value)).toString('base64');
    if (gz.length > MAX_PACKED_BYTES) throw new Error(`shared document ${name} is ${gz.length} bytes packed, over the ${MAX_PACKED_BYTES}-byte limit`);
    await getBackend().put(tables.profile(), { userId: keyOf(name), updatedAt: new Date().toISOString(), gz });
}
