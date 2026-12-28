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
const MAX_TIMER = 2_147_000_000;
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

export async function createPremiumToken({ actorIsRootOwner = false, durationDays } = {}) {
    if (!actorIsRootOwner) throw new Error('Solo un Owner puede generar tokens premium.');
    if (!Number.isSafeInteger(durationDays) || durationDays < 1 || durationDays > 36500) {
        throw new Error('La duración debe ser de 1 a 36500 días.');
    }
    return serialize(async () => {
        const registry = await readRegistry();
        const token = 'LAG-' + randomBytes(4).toString('hex').slice(0, 8).toUpperCase();
        const id = randomBytes(8).toString('hex');
        registry.tokens.push({
            id,
            hash: hashToken(token),
            createdAt: new Date().toISOString(),
            durationDays,
            status: 'available',
            linkedSessionId: null,
            linkedBotNumber: null,
            reservedAt: null,
            usedAt: null,
            expiresAt: null,
        });
        await writeRegistry(registry);
        return { token, id, durationDays };
    });
}

export async function reservePremiumToken(token, sessionId) {
    if (!token || !sessionId) throw new Error('Faltan el token o el identificador de sesión.');
    return serialize(async () => {
        const registry = await readRegistry();
        const entry = registry.tokens.find(item => item.hash === hashToken(token));
        if (!entry) return { ok: false, reason: 'invalid' };
        if (entry.status === 'used' && entry.linkedSessionId === String(sessionId)) {
            if (entry.expiresAt && Date.now() >= Date.parse(entry.expiresAt)) {
                entry.status = 'expired';
                await writeRegistry(registry);
                return { ok: false, reason: 'expired' };
            }
            return { ok: true, tokenId: entry.id, existing: true, expiresAt: entry.expiresAt };
        }
        if (entry.status !== 'available') return { ok: false, reason: entry.status };
        entry.status = 'reserved';
        entry.linkedSessionId = String(sessionId);
        entry.reservedAt = new Date().toISOString();
        await writeRegistry(registry);
        return { ok: true, tokenId: entry.id, existing: false };
    });
}

export async function redeemPremiumToken(token, { sessionId, botNumber } = {}) {
    if (!token || !sessionId) throw new Error('Faltan el token o el identificador de sesión.');
    return serialize(async () => {
        const registry = await readRegistry();
        const entry = registry.tokens.find(item => item.hash === hashToken(token));
        if (!entry) return { ok: false, reason: 'invalid' };
        if (entry.status === 'used' && entry.linkedSessionId === String(sessionId)) {
            if (entry.expiresAt && Date.now() >= Date.parse(entry.expiresAt)) {
                entry.status = 'expired';
                await writeRegistry(registry);
                return { ok: false, reason: 'expired' };
            }
            return { ok: true, tokenId: entry.id, expiresAt: entry.expiresAt, existing: true };
        }
        if (entry.status !== 'reserved' || entry.linkedSessionId !== String(sessionId)) {
            return { ok: false, reason: entry.status === 'available' ? 'not-reserved' : 'used' };
        }
        const usedAt = new Date();
        entry.status = 'used';
        entry.linkedBotNumber = botNumber ? String(botNumber) : null;
        entry.usedAt = usedAt.toISOString();
        entry.expiresAt = new Date(usedAt.getTime() + entry.durationDays * 86_400_000).toISOString();
        await writeRegistry(registry);
        return { ok: true, tokenId: entry.id, expiresAt: entry.expiresAt };
    });
}

export async function releasePremiumToken(token, sessionId, { expired = false } = {}) {
    if (!token || !sessionId) return false;
    return serialize(async () => {
        const registry = await readRegistry();
        const entry = registry.tokens.find(item => item.hash === hashToken(token));
        if (!entry || entry.linkedSessionId !== String(sessionId)) return false;
        if (entry.status === 'reserved' || (entry.status === 'used' && !expired)) {
            entry.status = expired ? 'expired' : 'available';
            if (!expired) {
                entry.linkedSessionId = null;
                entry.linkedBotNumber = null;
                entry.reservedAt = null;
                entry.usedAt = null;
                entry.expiresAt = null;
            }
            await writeRegistry(registry);
            return true;
        }
        return false;
    });
}

export async function getPremiumTokenStats() {
    const { tokens } = await readRegistry();
    return {
        total: tokens.length,
        available: tokens.filter(item => item.status === 'available').length,
        reserved: tokens.filter(item => item.status === 'reserved').length,
        used: tokens.filter(item => item.status === 'used').length,
        expired: tokens.filter(item => item.status === 'expired').length,
    };
}

function scheduleExpiry(sessionId, expiresAt) {
    const remaining = Date.parse(expiresAt) - Date.now();
    if (remaining <= 0) {
        void expirePremiumSession(sessionId);
        return;
    }
    setTimeout(() => scheduleExpiry(sessionId, expiresAt), Math.min(remaining, MAX_TIMER));
}

async function expirePremiumSession(sessionId) {
    await serialize(async () => {
        const registry = await readRegistry();
        const entry = registry.tokens.find(item => item.linkedSessionId === String(sessionId) && item.status === 'used');
        if (!entry || !entry.expiresAt || Date.now() < Date.parse(entry.expiresAt)) return;
        entry.status = 'expired';
        await writeRegistry(registry);
    });
    const { closeSession } = await import('./conexion.js');
    await closeSession('premium', sessionId);
}

export async function startPremiumSession({ sessionId, token, pairing, onStatus = () => {}, configUpdates = {} }) {
    const id = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id || !token) throw new Error('Falta el ID de sesión o el token premium.');
    const reservation = await reservePremiumToken(token, id);
    if (!reservation.ok) {
        const reasons = {
            invalid: 'El token no existe.',
            used: 'Este token ya está en uso.',
            reserved: 'Este token ya está siendo vinculado.',
            expired: 'Este token ya venció.',
        };
        throw new Error(reasons[reservation.reason] || 'Este token no está disponible.');
    }

    const { loadBotConfig, saveBotConfig } = await import('../system/sessionConfig.js');
    const { connectSession, closeSession } = await import('./conexion.js');
    let botConfig = await loadBotConfig('premium', id, botBaseConfig);
    if (Object.keys(configUpdates).length) botConfig = await saveBotConfig('premium', id, configUpdates, botConfig);

    try {
        return await connectSession({
            tipo: 'premium', sessionId: id, config: botConfig, pairing,
            onStatus: async update => {
                if (update.status === 'open') {
                    const number = String(update.user?.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                    const redemption = await redeemPremiumToken(token, { sessionId: id, botNumber: number });
                    if (!redemption.ok) {
                        onStatus({ status: 'premium-token-rejected', reason: redemption.reason });
                        await closeSession('premium', id);
                        return;
                    }
                    if (number) await saveBotConfig('premium', id, { botowner: number }, botConfig);
                    scheduleExpiry(id, redemption.expiresAt);
                }
                if (update.status === 'pairing-error' || update.status === 'logged-out') {
                    await releasePremiumToken(token, id);
                }
                onStatus(update);
            },
        });
    } catch (error) {
        await releasePremiumToken(token, id);
        throw error;
    }
}


export async function restorePremiumSessions({ onStatus = () => {} } = {}) {
    const registry = await readRegistry();
    const { loadBotConfig } = await import('../system/sessionConfig.js');
    const { connectSession, isSessionRegistered } = await import('./conexion.js');
    const restored = [];
    const now = Date.now();

    for (const entry of registry.tokens) {
        if (entry.status !== 'used' || !entry.linkedSessionId) continue;
        const id = String(entry.linkedSessionId).replace(/[^a-zA-Z0-9_-]/g, '');
        if (!id) continue;

        if (!entry.expiresAt || !Number.isFinite(Date.parse(entry.expiresAt)) || now >= Date.parse(entry.expiresAt)) {
            entry.status = 'expired';
            continue;
        }

        try {
            if (!(await isSessionRegistered('Prem', id))) {
                console.warn(`[LAG BOT] Premium ${id}: no tiene credenciales registradas; se omite la restauración.`);
                continue;
            }

            const botConfig = await loadBotConfig('premium', id, botBaseConfig);
            await connectSession({
                tipo: 'premium',
                sessionId: id,
                config: botConfig,
                onStatus: async update => {
                    if (update.status === 'open') scheduleExpiry(id, entry.expiresAt);
                    await onStatus({ ...update, sessionId: id });
                },
            });
            scheduleExpiry(id, entry.expiresAt);
            restored.push(id);
            console.log(`《✿》 Restaurando sesión Premium: ${id}`);
        } catch (error) {
            console.error(`[LAG BOT] No se pudo restaurar Premium ${id}:`, error);
        }
    }

    await writeRegistry(registry);
    return restored;
}

export async function stopPremiumSession(sessionId) {
    const id = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de sesión premium no válido.');
    const { closeSession } = await import('./conexion.js');
    return closeSession('premium', id);
}
