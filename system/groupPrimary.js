import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../storage/sesiones/group-primary/', import.meta.url));

function getPath(groupId) {
    if (!String(groupId || '').endsWith('@g.us')) throw new Error('ID de grupo no válido.');
    const id = Buffer.from(String(groupId)).toString('base64url');
    return join(root, id + '.json');
}

export async function loadGroupPrimary(groupId) {
    const path = getPath(groupId);
    try {
        const value = JSON.parse(await readFile(path, 'utf8'));
        return typeof value?.sessionKey === 'string' && value.sessionKey ? value : null;
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}

export async function saveGroupPrimary(groupId, sessionKey, number) {
    if (typeof sessionKey !== 'string' || !sessionKey.includes(':')) throw new Error('Sesión primaria no válida.');
    const path = getPath(groupId);
    await mkdir(dirname(path), { recursive: true });
    const value = { sessionKey, number: String(number || ''), updatedAt: new Date().toISOString() };
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}
