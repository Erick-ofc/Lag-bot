const botBaseConfig = {
    nombre: 'LAG BOT',
    nombre2: 'LAG BOT SYTEM',
    prefix: ['.', '#', '!', '/'],
    banner: 'https://raw.githubusercontent.com/starlyn-chann/Mistic-star/main/tourl/1798344952179-xJTwj3UD8sw8.jpg',
    botowner: '5492645746772',
    owner: ['140888466575588@lid', '4987212013754@lid', '5219992042946'],
    version: '3.0.4',
    tipo: 'Prem',
    currency: '$pesos',
    creador: 'LAG SYSTEM',
    canalId: '120363430325832555@newsletter',
    canalNombre: 'LOCOS Y ASOCIADOS',
};
export default botBaseConfig;
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sessionsRoot = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const registryPath = join(sessionsRoot, 'principal', 'config', 'premium-tokens.json');
let queue = Promise.resolve();

const hashToken = token => createHash('sha256').update(String(token).trim()).digest('hex');

async function readRegistry() {
    try {
        const data = JSON.parse(await readFile(registryPath, 'utf8'));
        return Array.isArray(data.tokens) ? data : { tokens: [] };
    } catch (error) {
        if (error.code === 'ENOENT') return { tokens: [] };
        throw error;
    }
}

async function writeRegistry(data) {
    await mkdir(dirname(registryPath), { recursive: true });
    const temp = registryPath + '.tmp';
    await writeFile(temp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    await rename(temp, registryPath);
}

function serialize(operation) {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
}

export async function createPremiumToken({ actorIsRootOwner = false } = {}) {
    if (!actorIsRootOwner) throw new Error('Solo el owner del bot principal puede generar tokens premium.');
    return serialize(async () => {
        const registry = await readRegistry();
        const token = 'LAG-' + randomBytes(18).toString('hex').toUpperCase();
        const id = randomBytes(8).toString('hex');
        registry.tokens.push({
            id,
            hash: hashToken(token),
            createdAt: new Date().toISOString(),
            status: 'available',
            linkedSessionId: null,
            linkedBotNumber: null,
            usedAt: null,
        });
        await writeRegistry(registry);
        return { token, id };
    });
}

export async function redeemPremiumToken(token, { sessionId, botNumber } = {}) {
    if (!token || !sessionId) throw new Error('Faltan el token o el identificador de sesión.');
    return serialize(async () => {
        const registry = await readRegistry();
        const entry = registry.tokens.find(item => item.hash === hashToken(token));
        if (!entry) return { ok: false, reason: 'invalid' };
        if (entry.status !== 'available') return { ok: false, reason: 'used' };

        entry.status = 'used';
        entry.linkedSessionId = String(sessionId);
        entry.linkedBotNumber = botNumber ? String(botNumber) : null;
        entry.usedAt = new Date().toISOString();
        await writeRegistry(registry);
        return { ok: true, tokenId: entry.id, sessionId: entry.linkedSessionId };
    });
}

export async function getPremiumTokenStats() {
    const { tokens } = await readRegistry();
    return {
        total: tokens.length,
        available: tokens.filter(item => item.status === 'available').length,
        used: tokens.filter(item => item.status === 'used').length,
    };
}

export async function startPremiumSession({ sessionId, token, pairing, onStatus = () => {}, configUpdates = {} }) {
    const id = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id || !token) throw new Error('Falta el ID de sesión o el token premium.');
    const { loadBotConfig, saveBotConfig } = await import('../system/sessionConfig.js');
    const { connectSession } = await import('./conexion.js');
    let botConfig = await loadBotConfig('premium', id, botBaseConfig);
    if (Object.keys(configUpdates).length) botConfig = await saveBotConfig('premium', id, configUpdates, botBaseConfig);
    return connectSession({
        tipo: 'premium', sessionId: id, config: botConfig, pairing,
        onStatus: async update => {
            if (update.status === 'open') {
                const number = String(update.user?.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                const redemption = await redeemPremiumToken(token, { sessionId: id, botNumber: number });
                if (!redemption.ok) {
                    onStatus({ status: 'premium-token-rejected', reason: redemption.reason });
                    const { closeSession } = await import('./conexion.js');
                    await closeSession('premium', id);
                    return;
                }
                if (number) await saveBotConfig('premium', id, { botowner: number }, botConfig);
            }
            onStatus(update);
        },
    });
}
export async function stopPremiumSession(sessionId) {
    const id = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de sesión premium no válido.');
    const { closeSession } = await import('./conexion.js');
    return closeSession('premium', id);
}
