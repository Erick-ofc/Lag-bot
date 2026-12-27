const pending = new Map();
const TTL = 2 * 60 * 1000;

export async function askText({ sock, chatId, senderKey, sessionKey, question, options = [], quoted, ttlMs = TTL }) {
    const key = `${sessionKey}|${chatId}|${senderKey}`;
    pending.set(key, { expires: Date.now() + ttlMs, options: new Set(options.map(item => String(item.id))), resolve: null, senderAliases: [...new Set([senderKey].filter(Boolean).map(String))] });
    const payload = options.length ? {
        list: {
            title: 'CONFIGURACIÓN',
            body: question,
            footer: 'LAG BOT · Responde escribiendo o eligiendo una opción',
            buttonText: 'Elegir opción',
            sections: [{ title: 'Opciones', rows: options.map(item => ({ title: item.title, id: String(item.id), description: item.description || '' })) }],
        },
    } : { text: question };
    await sock.sendMessage(chatId, payload, quoted ? { quoted } : {});
}

function findPromptKey(sessionKey, chatId, senderKey, senderAliases = []) {
    const exact = `${sessionKey}|${chatId}|${senderKey}`;
    if (pending.has(exact)) return exact;
    const aliases = new Set([senderKey, ...senderAliases].filter(Boolean).map(String));
    const prefix = `${sessionKey}|${chatId}|`;
    for (const [key, item] of pending) {
        if (!key.startsWith(prefix)) continue;
        if (item.senderAliases?.some(alias => aliases.has(alias))) return key;
    }
    return null;
}

export async function consumePrompt({ sock, message, text, chatId, senderKey, senderAliases = [], sessionKey }) {
    const key = findPromptKey(sessionKey, chatId, senderKey, senderAliases);
    const item = key ? pending.get(key) : null;
    if (!item) return false;
    if (item.expires < Date.now()) { pending.delete(key); return false; }
    if (!text) return false;
    if (text.toLowerCase() === 'cancelar') {
        pending.delete(key);
        await sock.sendMessage(chatId, { text: '《✿》 Configuración cancelada.' }, { quoted: message });
        return true;
    }
    pending.delete(key);
    if (typeof item.onAnswer === 'function') await item.onAnswer(text, message);
    return true;
}

export function setPromptHandler({ sessionKey, chatId, senderKey, senderAliases = [], onAnswer }) {
    const key = `${sessionKey}|${chatId}|${senderKey}`;
    const current = pending.get(key) || { expires: Date.now() + TTL };
    current.senderAliases = [...new Set([senderKey, ...senderAliases].filter(Boolean).map(String))];
    if (!current.expires || current.expires < Date.now()) current.expires = Date.now() + TTL;
    current.onAnswer = onAnswer;
    pending.set(key, current);
}
