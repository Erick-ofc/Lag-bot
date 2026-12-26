import { readdir, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPrincipalLinkConfig } from '../system/intdb.js';
import { loadBotConfig, saveBotConfig } from '../system/sessionConfig.js';
import { connectSession, closeSession, getSessionSocket } from './conexion.js';

const sessionsRoot = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const cleanId = value => {
    const id = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de subbot no válido.');
    return id;
};
export const getSubbotSessionId = phoneOrId => cleanId(phoneOrId);
export async function listSubbotSessions() {
    const directory = join(sessionsRoot, 'subbots');
    await mkdir(directory, { recursive: true });
    const entries = await readdir(directory, { withFileTypes: true });
    return entries.filter(item => item.isDirectory()).map(item => item.name);
}
export async function canCreateSubbot() {
    const [sessions, limits] = await Promise.all([listSubbotSessions(), loadPrincipalLinkConfig()]);
    return { allowed: sessions.length < limits.maxsubbots, current: sessions.length, maximum: limits.maxsubbots };
}
export async function saveSubbotIdentity(sessionId, identity) {
    const id = cleanId(sessionId);
    const path = join(sessionsRoot, 'subbots', id, 'config', 'identity.json');
    await mkdir(dirname(path), { recursive: true });
    const value = { tipo: 'subbots', botowner: String(identity?.botowner || ''), linkedAt: identity?.linkedAt || new Date().toISOString() };
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}
export async function readSubbotIdentity(sessionId) {
    const path = join(sessionsRoot, 'subbots', cleanId(sessionId), 'config', 'identity.json');
    try { return JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export async function startSubbotSession({ sessionId, pairing, onStatus = () => {}, configUpdates = {} }) {
    const id = cleanId(sessionId);
    const capacity = await canCreateSubbot();
    const alreadyExists = (await listSubbotSessions()).includes(id);
    if (!capacity.allowed && !alreadyExists) throw new Error(`Límite de subbots alcanzado (${capacity.current}/${capacity.maximum}).`);
    let botConfig = await loadBotConfig('subbots', id);
    if (Object.keys(configUpdates).length) botConfig = await saveBotConfig('subbots', id, configUpdates);
    return connectSession({
        tipo: 'subbots', sessionId: id, config: botConfig, pairing,
        onStatus: async update => {
            if (update.status === 'open') {
                const number = String(update.user?.id || '').split('@')[0].split(':')[0].replace(/\\D/g, '');
                if (number) await saveBotConfig('subbots', id, { botowner: number });
                await saveSubbotIdentity(id, { botowner: number });
            }
            onStatus(update);
        },
    });
}
export async function stopSubbotSession(sessionId) {
    return closeSession('subbots', cleanId(sessionId));
}
export function getSubbotSocket(sessionId) {
    return getSessionSocket('subbots', cleanId(sessionId));
}
