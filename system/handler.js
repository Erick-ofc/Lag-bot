import config from '../config.js';
import { recordActivity, getCatalog } from '../lib/achievementSystem.js';
import { resolveLid, getMessageSenderJid } from '../lib/lidResolver.js';
import { getBotOwner } from './intdb.js';
import { consumePrompt } from './promptManager.js';
import { recordCommandLog, recordSessionLog } from './commandLogs.js';
import { loadGroupConfig } from './groupConfig.js';
import { loadGroupPrimary } from './groupPrimary.js';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const statsPath = join(__dirname, '..', 'storage', 'command-stats.json');
// Registro de usuarios (.reg Nombre, edad): storage/registros.json
const registrosPath = join(__dirname, '..', 'storage', 'registros.json');
const COMANDOS_LIBRES = new Set(['reg', 'registro', 'menu', 'help', 'ayuda', 'ping', 'p']);
let registrosCache = { mtimeMs: -1, data: {} };

async function loadRegistros() {
    try {
        const info = await stat(registrosPath);
        if (info.mtimeMs === registrosCache.mtimeMs) return registrosCache.data;
        const data = JSON.parse(await readFile(registrosPath, 'utf8'));
        registrosCache = { mtimeMs: info.mtimeMs, data: (data && typeof data === 'object' && !Array.isArray(data)) ? data : {} };
    } catch (error) {
        if (error.code !== 'ENOENT') console.error('[LAG BOT] No se pudo leer storage/registros.json:', error);
        registrosCache = { mtimeMs: -1, data: {} };
    }
    return registrosCache.data;
}

function findRegistro(data, identities, numero) {
    const ids = new Set(identities.filter(Boolean));
    const digits = String(numero || '').replace(/\D/g, '');
    for (const [clave, registro] of Object.entries(data || {})) {
        if (!registro || typeof registro !== 'object') continue;
        if (ids.has(clave) || ids.has(registro.jid) || ids.has(registro.lid)) return registro;
        if (digits && String(registro.numero || '').replace(/\D/g, '') === digits) return registro;
    }
    return null;
}

// Agrega «👤 Nombre · edad años · número» al primer campo de texto del mensaje,
// sin tocar botones, footer ni contextInfo (canal). No duplica si ya va.
function decorateWithRegistro(content, registro) {
    if (!registro?.nombre || !content || typeof content !== 'object') return content;
    if (content.delete || content.react || content.poll) return content;
    const numero = String(registro.numero || '').replace(/\D/g, '');
    const linea = `\n\n👤 ${registro.nombre} · ${registro.edad} años${numero ? ` · ${numero}` : ''}`;
    const yaVa = texto => typeof texto === 'string' && texto.includes(`👤 ${registro.nombre}`);
    if (typeof content.text === 'string') return yaVa(content.text) ? content : { ...content, text: content.text + linea };
    if (typeof content.caption === 'string') return yaVa(content.caption) ? content : { ...content, caption: content.caption + linea };
    if (typeof content.interactive?.body === 'string') {
        return yaVa(content.interactive.body) ? content
            : { ...content, interactive: { ...content.interactive, body: content.interactive.body + linea } };
    }
    if (typeof content.replyButtons?.body === 'string') {
        return yaVa(content.replyButtons.body) ? content
            : { ...content, replyButtons: { ...content.replyButtons, body: content.replyButtons.body + linea } };
    }
    return content;
}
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

function getInteractiveResponseId(content) {
    const candidates = [
        content?.interactiveResponseMessage?.nativeFlowResponseMessage,
        content?.nativeFlowResponseMessage,
        content?.listResponseMessage?.singleSelectReply,
        content?.buttonsResponseMessage,
        content?.templateButtonReplyMessage,
    ].filter(Boolean);

    const keys = [
        'id', 'row_id', 'rowId', 'selected_row_id', 'selectedRowId',
        'button_id', 'buttonId', 'selectedId', 'selected_id', 'value',
    ];

    for (const candidate of candidates) {
        for (const key of keys) {
            const value = candidate[key];
            if (typeof value === 'string' && value.trim()) return value.trim();
        }

        const raw = candidate.paramsJson
            || candidate.params_json
            || candidate.buttonParamsJson
            || candidate.button_params_json;
        if (typeof raw === 'string') {
            try {
                const params = JSON.parse(raw);
                for (const key of keys) {
                    const value = params?.[key];
                    if (typeof value === 'string' && value.trim()) return value.trim();
                }
                // Algunas versiones de WhatsApp envuelven la respuesta en otro objeto.
                for (const value of Object.values(params || {})) {
                    if (value && typeof value === 'object') {
                        for (const key of keys) {
                            const nested = value[key];
                            if (typeof nested === 'string' && nested.trim()) return nested.trim();
                        }
                    }
                }
            } catch {}
        }
    }

    return '';
}

function getMessageText(message) {
    const content = unwrapMessage(message.message);
    if (!content) return '';

    const interactiveId = getInteractiveResponseId(content);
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

function getBotSessionKey(botConfig = {}) {
    const type = botConfig.tipo === 'Principal' ? 'principal'
        : botConfig.tipo === 'Main' ? 'main'
            : botConfig.tipo === 'Sub' ? 'subbots'
                : 'premium';
    return `${type}:${botConfig.sessionId || 'principal'}`;
}

async function isPrimaryAchievementNotifier(chatId, botConfig) {
    if (!String(chatId || '').endsWith('@g.us')) return true;
    try {
        const primary = await loadGroupPrimary(chatId);
        // Sin una selección explícita, se conserva el comportamiento anterior.
        return !primary || primary.sessionKey === getBotSessionKey(botConfig);
    } catch (error) {
        console.error('[LAG BOT] No se pudo comprobar el bot primario para el aviso de logros:', error);
        return false;
    }
}

async function notifyUnlocked(sock, message, unlocked, progress, botConfig) {
    if (!unlocked?.length) return;
    const chatId = message.key.remoteJid;
    if (!await isPrimaryAchievementNotifier(chatId, botConfig)) return;
    const userJid = message.key.participant || chatId;
    if (!chatId || !userJid) return;

    const catalog = await getCatalog();
    const validAchievementIds = new Set(catalog.map(item => item.id));
    const total = Object.keys(progress.logros || {}).filter(id => validAchievementIds.has(id)).length;
    const remaining = Math.max(0, catalog.length - total);
    const names = unlocked.map(item => `⇝ ${item.nombre}`);
    const text = [
        '◢ Ganaste un Nuevo logro ◣',
        '',
        '『✰』 *Logro nuevo*',
        ...names,
        '',
        '『✿』 *User:*',
        `⇝ @${userJid.split('@')[0]}`,
        '',
        '『❀』 *Logros totales*',
        `⇝ ${total}`,
        '',
        `Ξ❏ *Logros restantes: ${remaining}*`,
        '> Puedes ver tus logros con .mislogros, o utilizar el botón de abajo para ver tus logros.',
    ].join('\n');

    try {
        // Un solo mensaje: el video/GIF va como encabezado y el botón debajo del texto.
        await sock.sendMessage(chatId, {
            replyButtons: {
                header: {
                    video: { url: 'https://raw.githubusercontent.com/starlyn-chann/Mistic-star/main/tourl/1798414263805-c1B0P58HKZkD.mp4' },
                },
                body: text,
                footer: 'LAG BOT · Sistema de logros',
                buttons: [{ id: '.mislogros', text: 'Ver mis logros' }],
            },
            mentions: [userJid],
        }, { quoted: message });
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el aviso interactivo de logros:', error);
        try {
            await sock.sendMessage(chatId, {
                video: { url: 'https://raw.githubusercontent.com/starlyn-chann/Mistic-star/main/tourl/1798414263805-c1B0P58HKZkD.mp4' },
                gifPlayback: true,
                caption: `${text}\n\nUsa .mislogros para ver tu colección.`,
                mentions: [userJid],
            }, { quoted: message });
        } catch (fallbackError) {
            console.error('[LAG BOT] Tampoco se pudo enviar el aviso de logros:', fallbackError);
        }
    }
}

async function recordPassiveActivity(sock, message, botConfig) {
    if (message.key?.fromMe) return;
    try {
        const result = await recordActivity(message, null);
        if (result?.unlocked?.length) {
            await notifyUnlocked(createCommandConnection(sock, botConfig), message, result.unlocked, result.progress, botConfig);
        }
    } catch (error) {
        console.error('[LAG BOT] Error registrando actividad para logros:', error);
    }
}

function createCommandConnection(sock, botConfig, registro = null) {
    return new Proxy(sock, {
        get(target, property) {
            if (property === 'sendMessage') {
                return async (chatId, rawContent, options) => {
                    const content = decorateWithRegistro(rawContent, registro);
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

    // La resolución central recibe también el JID alternativo y el grupo actual.
    const alternateJid = isFromMe
        ? ''
        : (message.key?.participantAlt || message.key?.remoteJidAlt || '');
    let senderIdentity = await resolveLid(sock, senderOriginalJid, {
        attempts: 3,
        chat: chatId,
        alternate: alternateJid,
    });

    // Respaldo explícito para eventos donde WhatsApp entrega el PN alternativo
    // separado del identificador LID principal.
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
    // En mensajes enviados, mostrar el número de la cuenta conectada, no el destinatario.
    // Solo afecta la presentación del log; no modifica JIDs ni identidades internas.
    const botPhoneNumber = String(sock.user?.id || '').split('@')[0].split(':')[0].replace(/\\D/g, '') || 'No disponible';
    await recordSessionLog({
        kind: messageKind,
        status: messageKind === 'message_sent' ? 'sent' : 'received',
        name: messageKind === 'message_sent' ? 'Cuenta del bot' : (message.pushName || 'Usuario'),
        number: messageKind === 'message_sent' ? botPhoneNumber : senderIdentity.phoneNumber,
        session: sessionKey,
        chat: chatId,
        detail: messageDetail,
        reason: eventType,
    });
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
                if (command === 'grupoinfo') command = 'gpinfo';
                args = rest;

                if (command === 'mis' && args[0]?.toLowerCase() === 'logros') {
                    command = 'mislogros';
                    args = args.slice(1);
                }
                plugin = plugins.get(command) || null;
            }
        }
    }

    // Diagnóstico de resolución: permite distinguir si el alias llegó al mapa de plugins.
    if (prefix && command) {
        await recordSessionLog({
            kind: 'command_resolved',
            status: typeof plugin === 'function' ? 'matched' : 'unmatched',
            name: message.pushName || 'Usuario',
            number: senderIdentity.phoneNumber,
            session: sessionKey,
            chat: chatId,
            detail: `${text} -> ${command}`,
            reason: typeof plugin === 'function'
                ? `Plugin localizado; principal: ${plugin.help?.[0] || plugin.command?.[0] || command}`
                : 'No hay plugin asociado a este nombre en el mapa cargado.',
        });
    }

    // Un comando válido tiene prioridad sobre cualquier respuesta de configuración pendiente.
    // Así, una entrada como .ping o .p nunca queda consumida accidentalmente por un prompt.
    if (typeof plugin !== 'function') {
        const promptHandled = await consumePrompt({
            sock, message, text, chatId, senderKey,
            senderAliases: [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid].filter(Boolean),
            sessionKey,
            senderNumber: senderIdentity.phoneNumber,
            isFromMe,
        });
        if (promptHandled) {
            await recordSessionLog({ kind: 'message_ignored', status: 'processed', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: messageDetail, reason: 'Consumido por una configuración pendiente.' });
            await recordPassiveActivity(sock, message, botConfig);
            return;
        }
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
        await recordPassiveActivity(sock, message);
        return;
    }

    // Los ajustes de grupo son independientes para cada grupo y cada sesión.
    if (chatId.endsWith('@g.us')) {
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

    // Si el grupo tiene un bot primario seleccionado, solo esa sesión ejecuta comandos.
    // .setprimary queda exceptuado para permitir que los administradores cambien la selección.
    if (chatId.endsWith('@g.us') && command !== 'setprimary') {
        try {
            const primary = await loadGroupPrimary(chatId);
            if (primary && primary.sessionKey !== sessionKey) {
                await recordSessionLog({
                    kind: 'command_ignored', status: 'blocked', name: message.pushName,
                    number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId,
                    detail: text, reason: `Otro bot es el primario de este grupo (${primary.sessionKey}).`,
                });
                return;
            }
        } catch (error) {
            console.error('[LAG BOT] No se pudo consultar el bot primario del grupo:', error);
            return;
        }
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

    // Gate de registro: libres .reg/.menu/.ping/ayuda y owners; el resto exige
    // estar en storage/registros.json. La respuesta lleva botón a .reg.
    const registro = findRegistro(
        await loadRegistros(),
        [senderOriginalJid, alternateJid, senderIdentity.jid, senderIdentity.phoneJid],
        senderNumber,
    );
    if (!registro && !isOwner && !isBotOwner && !COMANDOS_LIBRES.has(command)) {
        const usedPrefix = prefix || '.';
        const aviso = `📝 *REGISTRO REQUERIDO*\n\nPara usar *${usedPrefix}${command}* primero regístrate.\n\nToca *Registro rápido ✏️* y listo, o escribe:\n*${usedPrefix}reg Nombre, edad*\n\nEjemplo:\n*${usedPrefix}reg Adriano, 25*\n\n> Locking system🌩️`;
        const connAviso = createCommandConnection(sock, botConfig);
        try {
            await connAviso.sendMessage(chatId, {
                interactive: {
                    body: aviso,
                    footer: 'LAG BOT · Powered by Lag System',
                    nativeFlow: {
                        buttons: [
                            { type: 'quick_reply', id: `${usedPrefix}reg rapido`, text: 'Registro rápido ✏️' },
                            { type: 'quick_reply', id: `${usedPrefix}reg`, text: '📝 Registro manual' },
                        ],
                    },
                },
            }, { quoted: message });
        } catch {
            await connAviso.sendMessage(chatId, { text: aviso }, { quoted: message }).catch(() => {});
        }
        await recordSessionLog({ kind: 'command_ignored', status: 'blocked', name: message.pushName, number: senderIdentity.phoneNumber, session: sessionKey, chat: chatId, detail: text, reason: 'Sin registro: se le pidió .reg Nombre, edad.' });
        return;
    }

    try {
        await plugin(message, {
            conn: createCommandConnection(sock, botConfig, registro),
            registro,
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

        // Solo se cuentan comandos que terminaron correctamente.
        // Los alias comparten el nombre principal del plugin.
        const canonicalCommand = String(
            plugin.help?.[0] || plugin.command?.[0] || command
        ).toLowerCase();
        const achievementResult = await recordActivity(message, canonicalCommand);
        if (achievementResult?.unlocked?.length) {
            await notifyUnlocked(createCommandConnection(sock, botConfig, registro), message, achievementResult.unlocked, achievementResult.progress, botConfig);
        }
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
