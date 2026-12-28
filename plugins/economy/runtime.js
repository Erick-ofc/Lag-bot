import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGroupConfig, saveGroupConfig } from '../../system/groupConfig.js';
import { resolveLid } from '../../lib/lidResolver.js';

const contextStorage = new AsyncLocalStorage();
const sessionsRoot = fileURLToPath(new URL('../../storage/sesiones/', import.meta.url));
const queues = new Map();

function context() {
    const value = contextStorage.getStore();
    if (!value) throw new Error('El contexto de economía no está disponible.');
    return value;
}

function sessionParts(ctx) {
    const aliases = {
        Principal: 'principal', principal: 'principal',
        Main: 'main', main: 'main',
        Subbots: 'subbots', subbots: 'subbots', subbot: 'subbots',
        Prem: 'premium', premium: 'premium',
    };
    const type = aliases[String(ctx.sessionType || 'principal')];
    if (!type) throw new Error(`Tipo de sesión no compatible con economía: ${ctx.sessionType}`);
    if (type === 'principal') return ['principal'];
    const id = String(ctx.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de sesión de economía no válido.');
    return [type, id];
}

function dataPath(ctx) {
    const group = String(ctx.chatId || '');
    if (!group) throw new Error('No se pudo identificar el chat de economía.');
    const safeGroup = Buffer.from(group).toString('base64url');
    return join(sessionsRoot, ...sessionParts(ctx), 'economy', `${safeGroup}.json`);
}

async function readData(ctx) {
    const path = dataPath(ctx);
    try {
        const value = JSON.parse(await readFile(path, 'utf8'));
        return {
            chat_users: value.chat_users && typeof value.chat_users === 'object' ? value.chat_users : {},
            users: value.users && typeof value.users === 'object' ? value.users : {},
        };
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return { chat_users: {}, users: {} };
    }
}

async function persist(ctx) {
    const path = dataPath(ctx);
    const previous = queues.get(path) || Promise.resolve();
    const snapshot = JSON.stringify(ctx.data, null, 2) + '\n';
    const next = previous.then(async () => {
        await mkdir(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        await writeFile(temporary, snapshot, 'utf8');
        await rename(temporary, path);
    });
    queues.set(path, next.catch(() => {}));
    return next;
}

const defaultUser = () => ({
    coins: 0, bank: 0, health: 100, stamina: 100, magic: 100,
    lastadventure: 0, lastdungeon: 0, lastfish: 0, lasthunt: 0,
    lastmine: 0, lastwork: 0, lastdaily: 0, lastweekly: 0,
    lastmonthly: 0, lastcrime: 0, laststeal: 0, lastheal: 0,
});

const db = {
    getChat() {
        const ctx = context();
        return { ...ctx.groupConfig, adminonly: ctx.groupConfig.onlyadmin === true };
    },
    getSettings() {
        return context().config || {};
    },
    getChatUser(chatId, userId) {
        const ctx = context();
        const key = `${chatId}:${userId}`;
        if (!ctx.data.chat_users[key]) ctx.data.chat_users[key] = defaultUser();
        return ctx.data.chat_users[key];
    },
    setChatUser(chatId, userId, field, value) {
        const user = this.getChatUser(chatId, userId);
        user[field] = value;
        return persist(context());
    },
    setCreate(table, keys, field, value) {
        const ctx = context();
        if (table === 'chat_users') {
            const [chatId, userId] = keys;
            const user = this.getChatUser(chatId, userId);
            if (user[field] === undefined || user[field] === null) user[field] = value;
            return persist(ctx);
        }
        if (table === 'users') {
            const userId = Array.isArray(keys) ? keys[0] : keys;
            if (!ctx.data.users[userId]) ctx.data.users[userId] = {};
            if (ctx.data.users[userId][field] === undefined || ctx.data.users[userId][field] === null) {
                ctx.data.users[userId][field] = value;
            }
            return persist(ctx);
        }
        return undefined;
    },
    getUser(userId) {
        const ctx = context();
        if (!ctx.data.users[userId]) {
            ctx.data.users[userId] = { name: ctx.pushName || String(userId).split('@')[0] };
        }
        return ctx.data.users[userId];
    },
    setUser(userId, field, value) {
        const ctx = context();
        if (!ctx.data.users[userId]) ctx.data.users[userId] = {};
        ctx.data.users[userId][field] = value;
        return persist(ctx);
    },
};

export default db;

function unwrap(message = {}) {
    let content = message;
    while (content?.ephemeralMessage || content?.viewOnceMessage || content?.viewOnceMessageV2) {
        content = content.ephemeralMessage?.message || content.viewOnceMessage?.message || content.viewOnceMessageV2?.message || content;
    }
    return content;
}

function contextInfo(message) {
    const content = unwrap(message.message);
    return content?.extendedTextMessage?.contextInfo
        || content?.imageMessage?.contextInfo
        || content?.videoMessage?.contextInfo
        || content?.documentMessage?.contextInfo
        || {};
}

async function isGroupAdmin(conn, message, ctx) {
    const chatId = message.key?.remoteJid || '';
    if (!chatId.endsWith('@g.us')) return false;
    try {
        const metadata = await conn.groupMetadata(chatId);
        const info = contextInfo(message);
        const senderValues = [
            ctx.senderJid, ctx.senderOriginalJid, message.key?.participant,
            message.key?.participantAlt, info.participant,
        ].filter(Boolean);
        const resolved = [];
        for (const value of senderValues) {
            if (String(value).endsWith('@lid')) {
                const item = await resolveLid(conn, value, { attempts: 2 });
                resolved.push(item?.jid, item?.phoneJid);
            } else resolved.push(value);
        }
        const normalize = value => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
        const candidates = new Set(resolved.filter(Boolean).map(normalize));
        return (metadata.participants || []).some(item =>
            candidates.has(normalize(item.id)) &&
            (item.admin === 'admin' || item.admin === 'superadmin')
        );
    } catch (error) {
        console.error('[LAG BOT] No se pudieron verificar los administradores para economy:', error);
        return false;
    }
}

export async function runLegacyEconomyPlugin(definition, message, ctx) {
    const chatId = message.key?.remoteJid || '';
    const sender = ctx.senderJid || ctx.senderOriginalJid || message.key?.participant || '';
    if (!chatId) return;

    const groupConfig = chatId.endsWith('@g.us')
        ? await loadGroupConfig(ctx.sessionType, ctx.sessionId, chatId)
        : { economy: true, onlyadmin: false, bot: true, antilink: true };
    const data = await readData({ ...ctx, chatId });
    const storageContext = {
        ...ctx, chatId, config: ctx.config || {}, groupConfig, data,
        pushName: ctx.pushName || message.pushName || 'Usuario',
    };

    const info = contextInfo(message);
    const mentioned = (info.mentionedJid || []).filter(Boolean);
    const mentionedJid = [];
    for (const jid of mentioned) {
        if (String(jid).endsWith('@lid')) {
            const result = await resolveLid(ctx.conn, jid, { attempts: 2 });
            mentionedJid.push(result?.jid || jid);
        } else mentionedJid.push(jid);
    }

    const quotedSender = info.participant || info.remoteJid || null;
    const msg = {
        ...message,
        chat: chatId,
        sender,
        mentionedJid,
        quoted: quotedSender ? { sender: quotedSender } : null,
        reply: async text => ctx.conn.sendMessage(chatId, { text: String(text) }, { quoted: message }),
    };
    const sock = Object.create(ctx.conn);
    sock.user = ctx.conn.user;
    sock.reply = async (target, text, quoted) =>
        ctx.conn.sendMessage(target, { text: String(text) }, { quoted: quoted || message });

    const args = Array.isArray(ctx.args) ? ctx.args : [];
    const text = args.join(' ');
    const isAdmin = await isGroupAdmin(ctx.conn, message, { ...ctx, senderJid: sender });

    return contextStorage.run(storageContext, async () => {
        const result = await definition.run({
            msg, sock, args, usedPrefix: ctx.prefix || '.', command: ctx.command || '',
            text, isAdmin, sessionType: ctx.sessionType, sessionId: ctx.sessionId,
        });
        await persist(storageContext);
        return result;
    });
}

export async function setGroupEconomy(ctx, chatId, enabled) {
    return saveGroupConfig(ctx.sessionType, ctx.sessionId, chatId, { economy: enabled });
}
