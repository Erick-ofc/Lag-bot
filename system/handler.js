import config from '../config.js';

function unwrapMessage(message = {}) {
    let content = message;
    while (content?.ephemeralMessage || content?.viewOnceMessage || content?.viewOnceMessageV2) {
        content = content.ephemeralMessage?.message
            || content.viewOnceMessage?.message
            || content.viewOnceMessageV2?.message
            || content;
    }
    return content;
}

function getMessageText(message) {
    const content = unwrapMessage(message.message);
    return content?.conversation
        || content?.extendedTextMessage?.text
        || content?.imageMessage?.caption
        || content?.videoMessage?.caption
        || content?.documentMessage?.caption
        || '';
}

export default async function handler(sock, message, plugins) {
    if (!message?.message || message.key?.fromMe) return;

    const jid = message.key.remoteJid;
    if (!jid || jid === 'status@broadcast') return;

    const text = getMessageText(message).trim();
    if (!text) return;

    const prefix = config.prefix.find(item => text.startsWith(item));
    if (!prefix) return;

    const input = text.slice(prefix.length).trim();
    if (!input) return;

    const [commandName, ...args] = input.split(/\s+/);
    const command = commandName.toLowerCase();
    const plugin = plugins.get(command);

    if (!plugin) return;

    const context = {
        sock,
        message,
        jid,
        args,
        command,
        prefix,
        config,
        pushName: message.pushName || 'Usuario',
    };

    await plugin.execute(context);
}
