import { loadFunctionConfig, loadWelcomeConfig } from './intdb.js';
import { loadGroupConfig } from './groupConfig.js';

const listeners = new Map();

const WHATSAPP_LINK = /(?:https?:\/\/)?(?:www\.)?(?:chat\.whatsapp\.com|wa\.me|whatsapp\.com)\/[^\s]+/i;
const ANY_LINK = /(?:https?:\/\/|www\.)[^\s]+/i;
const PLATFORM_DOMAINS = {
    tiktok: /(?:tiktok\.com|vm\.tiktok\.com)/i,
    instagram: /instagram\.com/i,
    facebook: /(?:facebook\.com|fb\.watch)/i,
    youtube: /(?:youtube\.com|youtu\.be)/i,
    telegram: /(?:t\.me|telegram\.me)/i,
};

async function moderateAntilink(message, { sock, config }) {
    if (!message?.message || message.key?.fromMe) return;
    const chatId = message.key?.remoteJid || '';
    if (!chatId.endsWith('@g.us')) return;
    const groupSettings = await loadGroupConfig(config?.tipo || 'Principal', config?.sessionId || 'principal', chatId);
    if (groupSettings.antilink === false) return;
    const settings = config?.antilink || { enabled: true, mode: 'whatsapp', platforms: [] };
    if (settings.enabled === false) return;
    const text = [
        message.message.conversation,
        message.message.extendedTextMessage?.text,
        message.message.imageMessage?.caption,
        message.message.videoMessage?.caption,
        message.message.documentMessage?.caption,
    ].filter(Boolean).join(' ');
    const mode = settings.mode || 'whatsapp';
    let hasLink = mode === 'all' ? ANY_LINK.test(text) : WHATSAPP_LINK.test(text);
    if (mode === 'custom') {
        hasLink = (settings.platforms || []).some(name => PLATFORM_DOMAINS[name] && PLATFORM_DOMAINS[name].test(text));
    }
    if (!hasLink) return;
    try {
        const metadata = await sock.groupMetadata(chatId);
        const sender = message.key.participant || message.key.remoteJid;
        const normalizeJid = value => String(value || '').split('@')[0].split(':')[0];
        const senderEntry = metadata.participants?.find(item => item.id === sender || normalizeJid(item.id) === normalizeJid(sender));
        const botId = sock.user?.id;
        const botEntry = metadata.participants?.find(item => item.id === botId || normalizeJid(item.id) === normalizeJid(botId));
        if (senderEntry?.admin || !botEntry?.admin) return;
        await sock.sendMessage(chatId, { delete: message.key });
        await sock.sendMessage(chatId, { text: '《✿》 Enlace eliminado por el antilink.' });
    } catch (error) {
        console.error('[LAG BOT] No se pudo aplicar antilink:', error);
    }
}

export function onBotEvent(eventName, callback) {
    if (typeof callback !== 'function') throw new TypeError('El callback del evento debe ser una función.');
    const name = String(eventName);
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(callback);
    return () => listeners.get(name)?.delete(callback);
}

export async function emitBotEvent(eventName, payload, context = {}) {
    const callbacks = [...(listeners.get(String(eventName)) || [])];
    const results = [];
    for (const callback of callbacks) {
        try {
            results.push(await callback(payload, context));
        } catch (error) {
            console.error(`[LAG BOT] Error en evento ${eventName}:`, error);
        }
    }
    return results;
}

export async function getSessionEventSettings(sessionId, tipo) {
    const [functions, welcome] = await Promise.all([
        loadFunctionConfig(sessionId, { tipo }),
        loadWelcomeConfig(sessionId),
    ]);
    return { functions, welcome };
}

/**
 * Registers the shared WhatsApp event entry points for a session.
 * Feature-specific handlers can subscribe with onBotEvent().
 */
export function attachBotEvents(sock, context = {}) {
    const disposers = [];
    const forward = (eventName, payload) => {
        void emitBotEvent(eventName, payload, { ...context, sock });
    };

    const participantHandler = update => forward('group-participants.update', update);
    const messageHandler = update => {
        if (update?.type === 'notify') {
            for (const message of update.messages || []) {
                void moderateAntilink(message, { ...context, sock });
            }
        }
        forward('messages.upsert', update);
    };

    sock.ev.on('group-participants.update', participantHandler);
    sock.ev.on('messages.upsert', messageHandler);
    disposers.push(() => sock.ev.off('group-participants.update', participantHandler));
    disposers.push(() => sock.ev.off('messages.upsert', messageHandler));

    // Cada sesión registra sus propios eventos de plugins, sin compartir sockets.
    for (const entry of context.pluginEvents || []) {
        const eventHandler = payload => {
            Promise.resolve(entry.callback(payload, { ...context, sock, eventName: entry.eventName }))
                .catch(error => console.error(`[LAG BOT] Error en evento ${entry.eventName} (${entry.source}):`, error));
        };
        sock.ev.on(entry.eventName, eventHandler);
        disposers.push(() => sock.ev.off(entry.eventName, eventHandler));
    }

    return () => disposers.forEach(dispose => dispose());
}
