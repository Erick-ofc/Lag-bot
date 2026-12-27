import config from '../config.js';
import { recordActivity } from '../lib/achievementSystem.js';
import { resolveLid, getMessageSenderJid } from '../lib/lidResolver.js';
import { getBotOwner } from './intdb.js';
import { consumePrompt } from './promptManager.js';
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

async function notifyUnlocked(sock, message, unlocked, progress) {
    if (!unlocked?.length) return;
    const chatId = message.key.remoteJid;
    const userJid = message.key.participant || chatId;
    if (!chatId || !userJid) return;

    const total = Object.keys(progress.logros || {}).length;
    const names = unlocked.map(item => `《✿》 ${item.nombre}`);
    const text = [
        `《✿》 Felicidades @${userJid.split('@')[0]}`,
        'Desbloqueaste nuevos logros:',
        ...names,
        '',
        `Ahora tienes ⇝ *${total} ${total === 1 ? 'logro' : 'logros'}*`,
        '',
        '『✿』 Escribe .mislogros para ver tu colección.',
    ].join('\n');

    try {
        await sock.sendMessage(chatId, {
            text,
            mentions: [userJid],
            footer: 'LAG BOT · Sistema de logros',
            buttons: [{ text: 'Ver mis logros', id: '.mislogros' }],
        }, { quoted: message });
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el aviso interactivo:', error);
        try {
            await sock.sendMessage(chatId, { text, mentions: [userJid] }, { quoted: message });
        } catch (fallbackError) {
            console.error('[LAG BOT] Tampoco se pudo enviar el aviso simple:', fallbackError);
        }
    }
}

export default async function handler(sock, message, plugins, botConfig = config) {
    if (!message?.message) return;
    if (message.key?.fromMe && botConfig.self !== true) return;

    const chatId = message.key.remoteJid;
    if (!chatId || chatId === 'status@broadcast' || chatId.endsWith('@broadcast')) return;

    const text = getMessageText(message).trim();
    const senderOriginalJid = getMessageSenderJid(message);
    const senderIdentity = await resolveLid(sock, senderOriginalJid, { attempts: 3 });
    const senderKey = message.key?.fromMe ? (sock.user?.id || senderOriginalJid) : (senderIdentity.jid || senderOriginalJid);
    const sessionType = botConfig.tipo === 'Principal' ? 'principal' : botConfig.tipo === 'Main' ? 'main' : botConfig.tipo === 'Sub' ? 'subbots' : 'premium';
    const sessionKey = `${sessionType}:${botConfig.sessionId || 'principal'}`;
    const promptHandled = await consumePrompt({
        sock, message, text, chatId, senderKey, sessionKey,
        senderNumber: senderIdentity.phoneNumber,
        isFromMe: Boolean(message.key?.fromMe),
    });
    if (promptHandled) return;
    let command = null;
    let plugin = null;
    let args = [];
    let prefix = '';

    if (text.startsWith('
        if (prefix) {
            const input = text.slice(prefix.length).trim();
            if (input) {
                const [commandName, ...rest] = input.split(/\s+/);
                command = commandName.toLowerCase();
                args = rest;

                if (command === 'mis' && args[0]?.toLowerCase() === 'logros') {
                    command = 'mislogros';
                    args = args.slice(1);
                }
                plugin = plugins.get(command) || null;
            }
        }
    }

    try {
        const activity = await recordActivity(message, plugin ? command : null);
        if (activity?.unlocked?.length) {
            await notifyUnlocked(sock, message, activity.unlocked, activity.progress);
        }
    } catch (error) {
        console.error('[LAG BOT] No se pudo guardar la actividad/notificar logros:', error);
    }

    if (typeof plugin !== 'function') return;

    const isRootPrincipal = botConfig.tipo === 'Principal';
    const botSocketIdentity = isRootPrincipal
        ? null
        : await resolveLid(sock, sock.user?.id || '', { attempts: 3 });
    const botOwnerNumber = isRootPrincipal
        ? getBotOwner({ tipo: botConfig.tipo, rootConfig: botConfig, socketUser: sock.user })
        : botSocketIdentity?.phoneNumber || null;
    const botOwnerJid = isRootPrincipal
        ? (botOwnerNumber ? `${botOwnerNumber}@s.whatsapp.net` : '')
        : (botSocketIdentity?.jid || sock.user?.id || '');
    const senderNumber = senderIdentity.phoneNumber;
    const isBotOwner = Boolean(
        (message.key?.fromMe && botConfig.self === true)
        || (senderNumber && botOwnerNumber && senderNumber === botOwnerNumber)
        || (botOwnerJid && (senderIdentity.jid === botOwnerJid || senderOriginalJid === botOwnerJid))
    );

    try {
        await plugin(message, {
            conn: sock,
            args,
            command,
            prefix,
            config: botConfig,
            pushName: message.pushName || 'Usuario',
            senderJid: senderIdentity.jid || senderOriginalJid,
            senderOriginalJid,
            senderNumber,
            senderResolved: senderIdentity.resolved,
            senderResolveAttempts: senderIdentity.attempts,
            botOwnerNumber,
            botOwnerJid,
            isBotOwner,
            isFromMe: Boolean(message.key?.fromMe),
            sessionType,
            sessionId: botConfig.sessionId || 'principal',
            sessionKey,
            promptSenderKey: senderKey,
        });
        commandStats.success += 1;
        await saveCommandStats();
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
)) {
        const shellInput = text.slice(1).trim();
        if (!shellInput) return;
        const [commandName, ...rest] = shellInput.split(/\\s+/);
        command = '
        if (prefix) {
            const input = text.slice(prefix.length).trim();
            if (input) {
                const [commandName, ...rest] = input.split(/\s+/);
                command = commandName.toLowerCase();
                args = rest;

                if (command === 'mis' && args[0]?.toLowerCase() === 'logros') {
                    command = 'mislogros';
                    args = args.slice(1);
                }
                plugin = plugins.get(command) || null;
            }
        }
    }

    try {
        const activity = await recordActivity(message, plugin ? command : null);
        if (activity?.unlocked?.length) {
            await notifyUnlocked(sock, message, activity.unlocked, activity.progress);
        }
    } catch (error) {
        console.error('[LAG BOT] No se pudo guardar la actividad/notificar logros:', error);
    }

    if (typeof plugin !== 'function') return;

    const isRootPrincipal = botConfig.tipo === 'Principal';
    const botSocketIdentity = isRootPrincipal
        ? null
        : await resolveLid(sock, sock.user?.id || '', { attempts: 3 });
    const botOwnerNumber = isRootPrincipal
        ? getBotOwner({ tipo: botConfig.tipo, rootConfig: botConfig, socketUser: sock.user })
        : botSocketIdentity?.phoneNumber || null;
    const botOwnerJid = isRootPrincipal
        ? (botOwnerNumber ? `${botOwnerNumber}@s.whatsapp.net` : '')
        : (botSocketIdentity?.jid || sock.user?.id || '');
    const senderNumber = senderIdentity.phoneNumber;
    const isBotOwner = Boolean(
        (message.key?.fromMe && botConfig.self === true)
        || (senderNumber && botOwnerNumber && senderNumber === botOwnerNumber)
        || (botOwnerJid && (senderIdentity.jid === botOwnerJid || senderOriginalJid === botOwnerJid))
    );

    try {
        await plugin(message, {
            conn: sock,
            args,
            command,
            prefix,
            config: botConfig,
            pushName: message.pushName || 'Usuario',
            senderJid: senderIdentity.jid || senderOriginalJid,
            senderOriginalJid,
            senderNumber,
            senderResolved: senderIdentity.resolved,
            senderResolveAttempts: senderIdentity.attempts,
            botOwnerNumber,
            botOwnerJid,
            isBotOwner,
            isFromMe: Boolean(message.key?.fromMe),
            sessionType,
            sessionId: botConfig.sessionId || 'principal',
            sessionKey,
            promptSenderKey: senderKey,
        });
        commandStats.success += 1;
        await saveCommandStats();
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
;
        args = [commandName, ...rest].filter(Boolean);
        plugin = plugins.get('
        if (prefix) {
            const input = text.slice(prefix.length).trim();
            if (input) {
                const [commandName, ...rest] = input.split(/\s+/);
                command = commandName.toLowerCase();
                args = rest;

                if (command === 'mis' && args[0]?.toLowerCase() === 'logros') {
                    command = 'mislogros';
                    args = args.slice(1);
                }
                plugin = plugins.get(command) || null;
            }
        }
    }

    try {
        const activity = await recordActivity(message, plugin ? command : null);
        if (activity?.unlocked?.length) {
            await notifyUnlocked(sock, message, activity.unlocked, activity.progress);
        }
    } catch (error) {
        console.error('[LAG BOT] No se pudo guardar la actividad/notificar logros:', error);
    }

    if (typeof plugin !== 'function') return;

    const isRootPrincipal = botConfig.tipo === 'Principal';
    const botSocketIdentity = isRootPrincipal
        ? null
        : await resolveLid(sock, sock.user?.id || '', { attempts: 3 });
    const botOwnerNumber = isRootPrincipal
        ? getBotOwner({ tipo: botConfig.tipo, rootConfig: botConfig, socketUser: sock.user })
        : botSocketIdentity?.phoneNumber || null;
    const botOwnerJid = isRootPrincipal
        ? (botOwnerNumber ? `${botOwnerNumber}@s.whatsapp.net` : '')
        : (botSocketIdentity?.jid || sock.user?.id || '');
    const senderNumber = senderIdentity.phoneNumber;
    const isBotOwner = Boolean(
        (message.key?.fromMe && botConfig.self === true)
        || (senderNumber && botOwnerNumber && senderNumber === botOwnerNumber)
        || (botOwnerJid && (senderIdentity.jid === botOwnerJid || senderOriginalJid === botOwnerJid))
    );

    try {
        await plugin(message, {
            conn: sock,
            args,
            command,
            prefix,
            config: botConfig,
            pushName: message.pushName || 'Usuario',
            senderJid: senderIdentity.jid || senderOriginalJid,
            senderOriginalJid,
            senderNumber,
            senderResolved: senderIdentity.resolved,
            senderResolveAttempts: senderIdentity.attempts,
            botOwnerNumber,
            botOwnerJid,
            isBotOwner,
            isFromMe: Boolean(message.key?.fromMe),
            sessionType,
            sessionId: botConfig.sessionId || 'principal',
            sessionKey,
            promptSenderKey: senderKey,
        });
        commandStats.success += 1;
        await saveCommandStats();
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
) || null;
    } else if (text) {
        prefix = botConfig.prefix.find(item => text.startsWith(item)) || '';
        if (prefix) {
            const input = text.slice(prefix.length).trim();
            if (input) {
                const [commandName, ...rest] = input.split(/\s+/);
                command = commandName.toLowerCase();
                args = rest;

                if (command === 'mis' && args[0]?.toLowerCase() === 'logros') {
                    command = 'mislogros';
                    args = args.slice(1);
                }
                plugin = plugins.get(command) || null;
            }
        }
    }

    try {
        const activity = await recordActivity(message, plugin ? command : null);
        if (activity?.unlocked?.length) {
            await notifyUnlocked(sock, message, activity.unlocked, activity.progress);
        }
    } catch (error) {
        console.error('[LAG BOT] No se pudo guardar la actividad/notificar logros:', error);
    }

    if (typeof plugin !== 'function') return;

    const isRootPrincipal = botConfig.tipo === 'Principal';
    const botSocketIdentity = isRootPrincipal
        ? null
        : await resolveLid(sock, sock.user?.id || '', { attempts: 3 });
    const botOwnerNumber = isRootPrincipal
        ? getBotOwner({ tipo: botConfig.tipo, rootConfig: botConfig, socketUser: sock.user })
        : botSocketIdentity?.phoneNumber || null;
    const botOwnerJid = isRootPrincipal
        ? (botOwnerNumber ? `${botOwnerNumber}@s.whatsapp.net` : '')
        : (botSocketIdentity?.jid || sock.user?.id || '');
    const senderNumber = senderIdentity.phoneNumber;
    const isBotOwner = Boolean(
        (message.key?.fromMe && botConfig.self === true)
        || (senderNumber && botOwnerNumber && senderNumber === botOwnerNumber)
        || (botOwnerJid && (senderIdentity.jid === botOwnerJid || senderOriginalJid === botOwnerJid))
    );

    try {
        await plugin(message, {
            conn: sock,
            args,
            command,
            prefix,
            config: botConfig,
            pushName: message.pushName || 'Usuario',
            senderJid: senderIdentity.jid || senderOriginalJid,
            senderOriginalJid,
            senderNumber,
            senderResolved: senderIdentity.resolved,
            senderResolveAttempts: senderIdentity.attempts,
            botOwnerNumber,
            botOwnerJid,
            isBotOwner,
            isFromMe: Boolean(message.key?.fromMe),
            sessionType,
            sessionId: botConfig.sessionId || 'principal',
            sessionKey,
            promptSenderKey: senderKey,
        });
        commandStats.success += 1;
        await saveCommandStats();
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
