import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const defaults = Object.freeze({ bot: true, onlyadmin: false, antilink: true, economy: true });

function sessionParts(tipo, sessionId) {
    const type = ({ Principal: 'principal', principal: 'principal', Main: 'main', main: 'main', Sub: 'subbots', subbots: 'subbots', Prem: 'premium', premium: 'premium' })[tipo] || 'principal';
    const id = type === 'principal' ? '' : String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (type !== 'principal' && !id) throw new Error('ID de sesión no válido.');
    return type === 'principal' ? [type] : [type, id];
}

function filePath(tipo, sessionId, groupId) {
    if (!String(groupId || '').endsWith('@g.us')) throw new Error('ID de grupo no válido.');
    const safeGroup = Buffer.from(String(groupId)).toString('base64url');
    return join(root, ...sessionParts(tipo, sessionId), 'groups', safeGroup + '.json');
}

export async function loadGroupConfig(tipo, sessionId, groupId) {
    const path = filePath(tipo, sessionId, groupId);
    let saved = {};
    try { saved = JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const value = {};
    for (const [key, fallback] of Object.entries(defaults)) {
        value[key] = typeof saved[key] === 'boolean' ? saved[key] : fallback;
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}

export async function saveGroupConfig(tipo, sessionId, groupId, updates) {
    const current = await loadGroupConfig(tipo, sessionId, groupId);
    const next = { ...current };
    for (const key of Object.keys(defaults)) {
        if (typeof updates?.[key] === 'boolean') next[key] = updates[key];
    }
    const path = filePath(tipo, sessionId, groupId);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(next, null, 2) + '\n', 'utf8');
    return next;
}
