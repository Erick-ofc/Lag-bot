import config from '../config.js';
import { recordActivity } from '../lib/achievementSystem.js';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const statsPath = join(__dirname, '..', 'storage', 'command-stats.json');
const commandStats = { success: 0, errors: 0 };
let statsQueue = Promise.resolve();

export async function loadCommandStats() {
    try {
        const saved = JSON.parse(await readFile(statsPath, 'utf8'));
        commandStats.success = Number.isSafeInteger(saved.success) && saved.success >= 0 ? saved.success : 0;
        commandStats.errors = Number.isSafeInteger(saved.errors) && saved.errors >= 0 ? saved.errors : 0;
    } catch (error) {
        if (error.code !== 'ENOENT') console.error('[LAG BOT] No se pudieron leer las estadísticas:', error);
    }
}

export function getCommandStats() {
    return { ...commandStats };
}

function saveCommandStats() {
    const snapshot = JSON.stringify(commandStats, null, 2);
    statsQueue = statsQueue.then(async () => {
        await mkdir(dirname(statsPath), { recursive: true });
        const temporaryPath = `${statsPath}.tmp`;
        await writeFile(temporaryPath, snapshot, 'utf8');
        await rename(temporaryPath, statsPath);
    }).catch(error => {
        console.error('[LAG BOT] No se pudieron guardar las estadísticas:', error);
    });
    return statsQueue;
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
        await saveCommandStats();
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
