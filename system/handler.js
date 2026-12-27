import config from '../config.js';
import { recordActivity } from '../lib/achievementSystem.js';
import { resolveLid, getMessageSenderJid } from '../lib/lidResolver.js';
import { getBotOwner } from './intdb.js';
import { consumePrompt } from './promptManager.js';
import { recordCommandLog, recordSessionLog } from './commandLogs.js';
import { loadGroupConfig } from './groupConfig.js';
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
            interactiveId = params.id || params.row_id || params.selected_row_id || params.selectedRowId || params.value || params.button_id || '';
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
            replyButtons: {
                body: text,
                footer: 'LAG BOT · Sistema de logros',
                buttons: [{ id: '.mislogros', text: 'Ver mis logros' }],
            },
            mentions: [userJid],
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

function createCommandConnection(sock, botConfig) {
    return new Proxy(sock, {
        get(target, property) {
            if (property === 'sendMessage') {
                return async (chatId, content, options) => {
                    const channelId = botConfig.canalId;
                    const channelName = botConfig.canalNombre || 'Canal oficial';
                    const canForward = botConfig.reenviadochannel !== false
                        && typeof channelId === 'string'
                        && channelId.endsWith('@newsletter')
                        && content
                        && typeof content === 'object'
                        && !content.delete
                        && !content.react
                        && !content.poll;

                    if (!canForward) {
                        return Reflect.apply(target.sendMessage, target, [chatId, content, options]);
                    }

                    const existingContext = content.contextInfo || {};
                    const forwardedContext = {
                        ...existingContext,
                        forwardingScore: Math.max(Number(existingContext.forwardingScore) || 0, 1),
                        isForwarded: true,
                        forwardedNewsletterMessageInfo: existingContext.forwardedNewsletterMessageInfo || {
                            newsletterJid: channelId,
                            newsletterName: channelName,
                            serverMessageId: 1,
                        },
                    };
                    const outgoing = { ...content, contextInfo: forwardedContext };
                    return Reflect.apply(target.sendMessage, target, [chatId, outgoing, options]);
                };
            }
            const value = Reflect.get(target, property, target);
            return typeof value === 'function' ? value.bind(target) : value;
        },
    });
}

export default async function handler(sock, message, plugins, botConfig = config, eventType = 'notify') {
    if (!message?.message) return;

    const chatId = message.key.remoteJid;
    if (!chatId || chatId === 'status@broadcast' || chatId.endsWith('@broadcast')) return;

    const text = getMessageText(message).trim();
    const isFromMe = message.key?.fromMe === true;

    // En mensajes propios de grupo, participant puede faltar o no representar
    // correctamente al remitente. La identidad fiable es la cuenta del socket.
    const senderOriginalJid = isFromMe
        ? (sock.user?.id || getMessageSenderJid(message))
        : getMessageSenderJid(message);
    let senderIdentity = await resolveLid(sock, senderOriginalJid, { attempts: 3 });

    // Baileys puede incluir la identidad alternativa en participantAlt/remoteJidAlt.
    // Para mensajes propios priorizamos la identidad del socket; para los demás,
    // usamos el PN alternativo verificado cuando el identificador principal es LID.
    const alternateJid = isFromMe
        ? ''
        : (message.key?.participantAlt || message.key?.remoteJidAlt || '');
    if (senderOriginalJid.endsWith('@lid') && String(alternateJid).endsWith('@s.whatsapp.net')) {
        const phoneNumber = String(alternateJid).split('@')[0].split(':')[0].replace(/\D/g, '');
        if (/^\d{8,15}$/.test(phoneNumber)) {
            senderIdentity = {
                ...senderIdentity,
                jid: `${phoneNumber}@s.whatsapp.net`,
                phoneJid: `${phoneNumber}@s.whatsapp.net`,
                phoneNumber,
                resolved: true,
                alternate: true,
            };
        }
    }

    const manualPhone = senderOriginalJid.endsWith('@lid') ? botConfig.lidMap?.[senderOriginalJid] : null;
    if (manualPhone && /^\d{8,15}$/.test(String(manualPhone))) {
        const phoneJid = String(manualPhone) + '@s.whatsapp.net';
        senderIdentity = { ...senderIdentity, jid: phoneJid, phoneJid, phoneNumber: String(manualPhone), resolved: true, manual: true };
    }
    const senderKey = senderIdentity.jid || senderOriginalJid;
    const sessionType = botConfig.tipo === 'Principal' ? 'principal' : botConfig.tipo === 'Main' ? 'main' : botConfig.tipo === 'Sub' ? 'subbots' : 'premium';
    const sessionKey = `${sessionType}:${botConfig.sessionId || 'principal'}`;
    const messageKind = message.key?.fromMe || eventType === 'append' ? 'message_sent' : 'message_received';
    const messageDetail = text || Object.keys(message.message || {}).join(', ') || 'Mensaje sin texto';
    await recordSessionLog({
        kind: messageKind,
        status: messageKind === 'message_sent' ? 'sent' : 'received',
        name: message.pushName || (message.key?.fromMe ? 'Cuenta del bot' : 'Usuario'),
        number: senderIdentity.phoneNumber,
        session: sessionKey,
        chat: chatId,
        detail: messageDetail,
        reason: eventType,
    });
    const promptHandled = await consumePrompt({
        sock, message, text, chatId, senderKey,
        senderAliases: [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid].filter(Boolean),
        sessionKey,
        senderNumber: senderIdentity.phoneNumber,
        isFromMe,
    });
    if (promptHandled) {
        await recordSessionLog({ kind: 'message_ignored', status: 'processed', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: messageDetail, reason: 'Consumido por una configuración pendiente.' });
        return;
    }
    let command = null;
    let plugin = null;
    let args = [];
    let prefix = '';

    if (text.startsWith('$')) {
        const shellInput = text.slice(1).trim();
        if (!shellInput) {
            await recordSessionLog({ kind: 'command_ignored', status: 'ignored', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: 'Falta el nombre de la operación después de $.' });
            return;
        }
        const [operation, ...rest] = shellInput.split(/\s+/);
        command = '$';
        args = [operation, ...rest].filter(Boolean);
        plugin = plugins.get('$') || null;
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

    if (typeof plugin !== 'function') {
        if (prefix || text.startsWith('$')) {
            await recordSessionLog({
                kind: 'command_ignored',
                status: 'ignored',
                name: message.pushName,
                number: senderIdentity.phoneNumber,
                session: sessionKey,
                chat: chatId,
                detail: text,
                reason: prefix ? `No existe plugin para el comando: ${command || 'vacío'}` : 'Entrada $ sin operación.',
            });
        } else if (!isFromMe && text) {
            await recordSessionLog({
                kind: 'message_ignored',
                status: 'ignored',
                name: message.pushName,
                number: senderIdentity.phoneNumber,
                session: sessionKey,
                chat: chatId,
                detail: text,
                reason: 'Mensaje normal: no contiene un prefijo de comando.',
            });
        }
        return;
    }

    // Los ajustes de grupo son independientes para cada grupo y cada sesión.
    if (chatId.endsWith('@g.us') && command !== 'gpinfo') {
        const groupSettings = await loadGroupConfig(sessionType, botConfig.sessionId || 'principal', chatId);
        if (groupSettings.bot === false) { await recordSessionLog({ kind: 'command_ignored', status: 'blocked', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: 'Bot desactivado en la configuración de este grupo.' }); return; }
        if (groupSettings.onlyadmin === true) {
            try {
                const metadata = await sock.groupMetadata(chatId);
                const senderIds = [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid];
                const normalize = value => String(value || '').split('@')[0].split(':')[0];
                const senderSet = new Set(senderIds.filter(Boolean).map(normalize));
                const participant = (metadata.participants || []).find(item => senderSet.has(normalize(item.id)));
                if (participant?.admin !== 'admin' && participant?.admin !== 'superadmin') { await recordSessionLog({ kind: 'command_ignored', status: 'blocked', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: 'onlyadmin está activado y el remitente no es administrador.' }); return; }
            } catch (error) {
                console.error('[LAG BOT] No se pudieron comprobar los permisos del grupo:', error);
                await recordSessionLog({ kind: 'command_ignored', status: 'error', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: 'No se pudieron comprobar los administradores del grupo.', error: error?.stack || error?.message });
                return;
            }
        }
    }

    // Los logros se registran sin avisos automáticos para evitar spam.
    // Los alias comparten el nombre principal del plugin y no cuentan por separado.
    if (command) {
        const canonicalCommand = String(
            plugin.help?.[0] || plugin.command?.[0] || command
        ).toLowerCase();
        recordActivity(message, canonicalCommand)
            .catch(error => console.error('[LAG BOT] Error registrando logros:', error));
    }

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
        isFromMe
        || (senderNumber && botOwnerNumber && senderNumber === botOwnerNumber)
        || (botOwnerJid && (senderIdentity.jid === botOwnerJid || senderOriginalJid === botOwnerJid))
    );
    const configuredOwners = Array.isArray(botConfig.owner) ? botConfig.owner : [];
    const senderDigits = String(senderNumber || '').replace(/\D/g, '');
    const isOwner = Boolean(
        configuredOwners.some(owner => {
        const value = String(owner || '').trim();
        if (!value) return false;
        if (value.includes('@lid') || value.includes('@s.whatsapp.net')) {
            return value === senderIdentity.jid || value === senderOriginalJid;
        }
        const digits = value.replace(/\D/g, '');
        return Boolean(digits && senderDigits && digits === senderDigits);
        })
    );

    // En modo Self, solo se aceptan comandos enviados por la propia cuenta del bot o su botowner.
    if (botConfig.self === true && !isBotOwner) { await recordSessionLog({ kind: 'command_ignored', status: 'blocked', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: 'Modo Self activo: remitente no autorizado.' }); return; }

    try {
        await plugin(message, {
            conn: createCommandConnection(sock, botConfig),
            plugins,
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
            isOwner,
            isFromMe,
            sessionType,
            sessionId: botConfig.sessionId || 'principal',
            sessionKey,
            promptSenderKey: senderKey,
            promptSenderAliases: [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid].filter(Boolean),
        });
        commandStats.success += 1;
        await saveCommandStats();
        await recordCommandLog({
            name: message.pushName || 'Usuario',
            number: senderIdentity.phoneNumber,
            command: [prefix + command, ...args].join(' '),
            session: sessionKey,
            chat: chatId,
        });
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        await recordCommandLog({
            name: message.pushName || 'Usuario',
            number: senderIdentity.phoneNumber,
            command: [prefix + command, ...args].join(' '),
            error: error?.stack || error?.message || String(error),
            session: sessionKey,
            chat: chatId,
        });
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
) || prefix) await recordSessionLog({ kind: 'command_ignored', status: 'ignored', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: prefix ? `No existe plugin para el comando: ${command || 'vacío'}` : 'Entrada $ sin operación.' });\n        return;\n    }

    // Los ajustes de grupo son independientes para cada grupo y cada sesión.
    if (chatId.endsWith('@g.us') && command !== 'gpinfo') {
        const groupSettings = await loadGroupConfig(sessionType, botConfig.sessionId || 'principal', chatId);
        if (groupSettings.bot === false) return;
        if (groupSettings.onlyadmin === true) {
            try {
                const metadata = await sock.groupMetadata(chatId);
                const senderIds = [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid];
                const normalize = value => String(value || '').split('@')[0].split(':')[0];
                const senderSet = new Set(senderIds.filter(Boolean).map(normalize));
                const participant = (metadata.participants || []).find(item => senderSet.has(normalize(item.id)));
                if (participant?.admin !== 'admin' && participant?.admin !== 'superadmin') return;
            } catch (error) {
                console.error('[LAG BOT] No se pudieron comprobar los permisos del grupo:', error);
                return;
            }
        }
    }

    // Los logros se registran sin avisos automáticos para evitar spam.
    // Los alias comparten el nombre principal del plugin y no cuentan por separado.
    if (command) {
        const canonicalCommand = String(
            plugin.help?.[0] || plugin.command?.[0] || command
        ).toLowerCase();
        recordActivity(message, canonicalCommand)
            .catch(error => console.error('[LAG BOT] Error registrando logros:', error));
    }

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
        isFromMe
        || (senderNumber && botOwnerNumber && senderNumber === botOwnerNumber)
        || (botOwnerJid && (senderIdentity.jid === botOwnerJid || senderOriginalJid === botOwnerJid))
    );
    const configuredOwners = Array.isArray(botConfig.owner) ? botConfig.owner : [];
    const senderDigits = String(senderNumber || '').replace(/\D/g, '');
    const isOwner = Boolean(
        configuredOwners.some(owner => {
        const value = String(owner || '').trim();
        if (!value) return false;
        if (value.includes('@lid') || value.includes('@s.whatsapp.net')) {
            return value === senderIdentity.jid || value === senderOriginalJid;
        }
        const digits = value.replace(/\D/g, '');
        return Boolean(digits && senderDigits && digits === senderDigits);
        })
    );

    // En modo Self, solo se aceptan comandos enviados por la propia cuenta del bot o su botowner.
    if (botConfig.self === true && !isBotOwner) return;

    try {
        await plugin(message, {
            conn: createCommandConnection(sock, botConfig),
            plugins,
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
            isOwner,
            isFromMe,
            sessionType,
            sessionId: botConfig.sessionId || 'principal',
            sessionKey,
            promptSenderKey: senderKey,
            promptSenderAliases: [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid].filter(Boolean),
        });
        commandStats.success += 1;
        await saveCommandStats();
        await recordCommandLog({
            name: message.pushName || 'Usuario',
            number: senderIdentity.phoneNumber,
            command: [prefix + command, ...args].join(' '),
            session: sessionKey,
            chat: chatId,
        });
    } catch (error) {
        commandStats.errors += 1;
        await saveCommandStats();
        await recordCommandLog({
            name: message.pushName || 'Usuario',
            number: senderIdentity.phoneNumber,
            command: [prefix + command, ...args].join(' '),
            error: error?.stack || error?.message || String(error),
            session: sessionKey,
            chat: chatId,
        });
        console.error(`[LAG BOT] Error en el comando ${command}:`, error);
    }
}
