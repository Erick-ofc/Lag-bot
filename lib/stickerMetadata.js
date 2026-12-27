import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const file = path.resolve(process.cwd(), 'storage', 'sticker-metadata.json');
let cache = null;
let queue = Promise.resolve();

function normalizeUserKey(value) {
    return String(value || '').trim().toLowerCase();
}

async function load() {
    if (cache) return cache;
    try {
        const parsed = JSON.parse(await readFile(file, 'utf8'));
        cache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        cache = {};
    }
    return cache;
}

async function persist() {
    const snapshot = JSON.stringify(cache, null, 2);
    queue = queue.then(async () => {
        await mkdir(path.dirname(file), { recursive: true });
        const temp = `${file}.tmp`;
        await writeFile(temp, snapshot, 'utf8');
        await rename(temp, file);
    });
    return queue;
}

export function getStickerMetadata(userKey) {
    const key = normalizeUserKey(userKey);
    if (!key) return null;
    return load().then(data => data[key] || null);
}

export async function setStickerMetadata(userKey, metadata) {
    const key = normalizeUserKey(userKey);
    if (!key) throw new Error('No pude identificar tu cuenta para guardar los metadatos.');
    const data = await load();
    data[key] = {
        pack: String(metadata.pack).trim(),
        author: String(metadata.author).trim(),
        updatedAt: new Date().toISOString(),
    };
    await persist();
}

export async function deleteStickerMetadata(userKey) {
    const key = normalizeUserKey(userKey);
    if (!key) return false;
    const data = await load();
    if (!data[key]) return false;
    delete data[key];
    await persist();
    return true;
}
