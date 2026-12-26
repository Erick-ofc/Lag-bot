const botBaseConfig = {
    nombre: 'LAG BOT',
    nombre2: 'LAG BOT SYTEM',
    prefix: ['.', '#', '!', '/'],
    banner: 'https://raw.githubusercontent.com/starlyn-chann/Mistic-star/main/tourl/1796493627127-80e3Urnarwl4.jpg',
    botowner: '5492645746772',
    owner: ['140888466575588@lid', '4987212013754@lid', '5219992042946'],
    version: '3.0.4',
    tipo: 'Main',
    currency: '$pesos',
    creador: 'LAG SYSTEM',
    canalId: '120363430325832555@newsletter',
    canalNombre: 'LOCOS Y ASOCIADOS',
};
export default botBaseConfig;
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectSession, closeSession, getSessionSocket } from './conexion.js';
import { loadBotConfig, saveBotConfig } from '../system/sessionConfig.js';

const sessionsRoot = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const cleanId = value => {
    const id = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de sesión Main no válido.');
    return id;
};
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
    const value = { tipo: 'principal', botowner: String(identity?.botowner || ''), linkedAt: identity?.linkedAt || new Date().toISOString() };
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}
export async function readMainIdentity(sessionId) {
    const path = join(sessionsRoot, 'main', cleanId(sessionId), 'config', 'identity.json');
    try { return JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export async function startMainSession({ sessionId, pairing, onStatus = () => {}, configUpdates = {} }) {
    const id = cleanId(sessionId);
    let botConfig = await loadBotConfig('main', id, botBaseConfig);
    if (Object.keys(configUpdates).length) botConfig = await saveBotConfig('main', id, configUpdates, botConfig);
    return connectSession({
        tipo: 'principal', sessionId: id, config: botConfig, pairing,
        onStatus: async update => {
            if (update.status === 'open') {
                const number = String(update.user?.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                if (number) await saveBotConfig('main', id, { botowner: number }, botConfig);
                await saveMainIdentity(id, { botowner: number });
            }
            onStatus(update);
        },
    });
}
export async function stopMainSession(sessionId) {
    return closeSession('principal', cleanId(sessionId));
}
export function getMainSocket(sessionId) {
    return getSessionSocket('principal', cleanId(sessionId));
}
