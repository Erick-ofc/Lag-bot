import config from '../config.js';
import { recordActivity } from '../lib/achievementSystem.js';

const commandStats = { success: 0, errors: 0 };

export function getCommandStats() {
    return { ...commandStats };
}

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
    if (!content) return '';

    const interactive = content.interactiveResponseMessage?.nativeFlowResponseMessage;
    let interactiveId = '';
    if (interactive?.paramsJson) {
        try {
            const params = JSON.parse(interactive.paramsJson);
            interactiveId = params.id || params.row_id || '';
        } catch {}
    }

    return content.conversation
        || content.extendedTextMessage?.text
        || content.imageMessage?.caption
        || content.videoMessage?.caption
        || content.documentMessage?.caption
        || content.buttonsResponseMessage?.selectedButtonId
        || content.listResponseMessage?.singleSelectReply?.selectedRowId
        || content.templateButtonReplyMessage?.selectedId
        || interactiveId
        || '';
}

export default async function handler(sock, message, plugins) {
    if (!message?.message || message.key?.fromMe) return;

    const chatId = message.key.remoteJid;
    if (!chatId || chatId === 'status@broadcast' || chatId.endsWith('@broadcast')) return;

    const text = getMessageText(message).trim();
    let command = null;
    let plugin = null;
    let args = [];
    let prefix = '';

    if (text) {
        prefix = config.prefix.find(item => text.startsWith(item)) || '';
        if (prefix) {
            const input = text.slice(prefix.length).trim();
            if (input) {
                const [commandName, ...rest] = input.split(/\s+/);
                command = commandName.toLowerCase();
                args = rest;
                plugin = plugins.get(command) || null;
            }
        }
    }

    try {
        await recordActivity(message, plugin ? command : null);
    } catch (error) {
        console.error('[LAG BOT] No se pudo guardar la actividad/logros:', error);
    }

    if (typeof plugin !== 'function') return;

    try {
        await plugin(message, {
            conn: sock,
            args,
            command,
            prefix,
            config,
            pushName: message.pushName || 'Usuario',
        });
        commandStats.success += 1;
    } catch (error) {
        commandStats.errors += 1;
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
