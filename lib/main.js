import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sessionsRoot = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));

function cleanId(value) {
    const id = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de sesión Main no válido.');
    return id;
}

export async function listMainSessions() {
    const directory = join(sessionsRoot, 'main');
    await mkdir(directory, { recursive: true });
    const entries = await readdir(directory, { withFileTypes: true });
    return entries.filter(item => item.isDirectory()).map(item => item.name);
}

export async function saveMainIdentity(sessionId, identity) {
    const id = cleanId(sessionId);
    const path = join(sessionsRoot, 'main', id, 'config', 'identity.json');
    await mkdir(dirname(path), { recursive: true });
    const value = {
        tipo: 'principal',
        botowner: String(identity?.botowner || ''),
        linkedAt: identity?.linkedAt || new Date().toISOString(),
    };
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}

export async function readMainIdentity(sessionId) {
    const path = join(sessionsRoot, 'main', cleanId(sessionId), 'config', 'identity.json');
    try {
        return JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}
