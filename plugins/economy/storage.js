import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGroupConfig } from '../../system/groupConfig.js';
import { resolveLid } from '../../lib/lidResolver.js';

const root = fileURLToPath(new URL('../../storage/sesiones/', import.meta.url));
const queues = new Map();

function sessionParts(ctx) {
    const type = String(ctx.sessionType || 'principal').toLowerCase();
    const aliases = { principal: 'principal', main: 'main', sub: 'subbots', subbots: 'subbots', prem: 'premium', premium: 'premium' };
    const folder = aliases[type];
    if (!folder) throw new Error('Tipo de sesión no válido para economía.');
    if (folder === 'principal') return [folder];
    const id = String(ctx.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('Falta el ID de la sesión para economía.');
    return [folder, id];
}

function defaults() {
    return { coins: 0, bank: 0, health: 100, stamina: 100, magic: 100,
        lastadventure: 0, lastdungeon: 0, lastfish: 0, lasthunt: 0, lastmine: 0,
        lastwork: 0, lastdaily: 0, lastweekly: 0, lastmonthly: 0, lastcrime: 0,
        laststeal: 0, lastheal: 0, lastcoffer: 0, lastinvoke: 0 };
}

function senderFrom(message, ctx) {
    return ctx.senderJid || ctx.senderOriginalJid || message.key?.participant || '';
}

function messageContextInfo(message = {}) {
    let content = message.message || {};
    while (content.ephemeralMessage || content.viewOnceMessage || content.viewOnceMessageV2) {
        content = content.ephemeralMessage?.message || content.viewOnceMessage?.message || content.viewOnceMessageV2?.message || content;
    }
    return content.extendedTextMessage?.contextInfo || content.imageMessage?.contextInfo
        || content.videoMessage?.contextInfo || content.documentMessage?.contextInfo || {};
}

export async function getEconomy(message, ctx) {
    const chatId = message.key?.remoteJid || '';
    if (!chatId) throw new Error('No se pudo identificar el chat.');
    const senderJid = senderFrom(message, ctx);
    const group = chatId.endsWith('@g.us');
    const groupConfig = group ? await loadGroupConfig(ctx.sessionType, ctx.sessionId, chatId)
        : { economy: true, onlyadmin: false };
    const safeChat = Buffer.from(chatId).toString('base64url');
    const path = join(root, ...sessionParts(ctx), 'economy', safeChat + '.json');
    let data;
    try {
        data = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        data = {};
    }
    data.chat_users = data.chat_users && typeof data.chat_users === 'object' ? data.chat_users : {};
    data.users = data.users && typeof data.users === 'object' ? data.users : {};
    const userKey = `${chatId}:${senderJid}`;
    const ensureUser = jid => {
        const key = `${chatId}:${jid}`;
        if (!data.chat_users[key]) data.chat_users[key] = defaults();
        for (const [field, value] of Object.entries(defaults())) {
            if (data.chat_users[key][field] === undefined) data.chat_users[key][field] = value;
        }
        return data.chat_users[key];
    };
    const user = ensureUser(senderJid);
    const ensureProfile = jid => {
        if (!data.users[jid]) data.users[jid] = { name: jid.split('@')[0] };
        return data.users[jid];
    };
    const previous = queues.get(path) || Promise.resolve();
    const save = async () => {
        const snapshot = JSON.stringify(data, null, 2) + '\n';
        const next = previous.then(async () => {
            await mkdir(dirname(path), { recursive: true });
            const temp = path + '.tmp';
            await writeFile(temp, snapshot, 'utf8');
            await rename(temp, path);
        });
        queues.set(path, next.catch(() => {}));
        await next;
    };
    const info = messageContextInfo(message);
    const mentions = Array.isArray(info.mentionedJid) ? info.mentionedJid : [];
    const quotedJid = info.participant || info.remoteJid || null;
    const target = mentions[0] || quotedJid || null;
    const resolveTarget = async jid => {
        if (!jid) return null;
        if (!String(jid).endsWith('@lid')) return jid;
        const result = await resolveLid(ctx.conn, jid, { attempts: 2 });
        return result?.jid || result?.phoneJid || jid;
    };
    return {
        chatId, senderJid, group, groupConfig, data, user, ensureUser, ensureProfile,
        currency: ctx.config?.currency || 'coins',
        targetJid: await resolveTarget(target),
        args: Array.isArray(ctx.args) ? ctx.args : [],
        prefix: ctx.prefix || '.', command: ctx.command || '',
        enabled: groupConfig.economy !== false && groupConfig.onlyadmin !== true,
        save,
        reply: (text, extra = {}) => ctx.conn.sendMessage(chatId, { text: String(text), ...extra }, { quoted: message }),
    };
}

export async function economyDisabled(eco) {
    if (eco.enabled) return false;
    await eco.reply(`《✧》 Los comandos de *Economía* están desactivados en este grupo.\\n\\nUn administrador puede activarlos con *${eco.prefix}economy on*.`);
    return true;
}

export function formatDuration(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
    return [h && `${h} hora${h !== 1 ? 's' : ''}`, m && `${m} minuto${m !== 1 ? 's' : ''}`, `${s} segundo${s !== 1 ? 's' : ''}`].filter(Boolean).join(' ');
}

export function randomItem(items) {
    return items[Math.floor(Math.random() * items.length)];
}
