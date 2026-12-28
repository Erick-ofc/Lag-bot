import makeWASocket, { DisconnectReason, useMultiFileAuthState } from 'baileys';
import pino from 'pino';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { attachBotEvents } from '../system/eventos.js';
import loadPlugins from './pluginLoader.js';
import handler from '../system/handler.js';
import { createAntiprivateGuard } from '../system/antiprivate.js';
import { recordSessionLog } from '../system/commandLogs.js';

const root = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const sockets = new Map();
const pairingRestarts = new Map();
const logger = pino({ level: 'silent' });

export function sessionDirectory(tipo, sessionId) {
    const type = ({ Principal: 'principal', principal: 'main', Main: 'main', subbots: 'subbots', Sub: 'subbots', premium: 'premium', Prem: 'premium' })[tipo];
    if (!type) throw new Error('Tipo de bot no reconocido.');
    const id = tipo === 'Principal' ? '' : String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (tipo !== 'Principal' && !id) throw new Error('ID de sesión no válido.');
    return tipo === 'Principal' ? `${root}/principal` : `${root}/${type}/${id}`;
}

export async function isSessionRegistered(tipo, sessionId = null) {
    const authPath = `${sessionDirectory(tipo, sessionId)}/auth`;
    await mkdir(authPath, { recursive: true });
    const { state } = await useMultiFileAuthState(authPath);
    return Boolean(state.creds.registered);
}

export async function connectSession({ tipo, sessionId, config, onStatus = () => {}, pairing = null }) {
    const key = `${tipo}:${sessionId || 'principal'}`;
    const existing = sockets.get(key);
    if (existing) return existing;

    const directory = sessionDirectory(tipo, sessionId);
    const authPath = `${directory}/auth`;

    await mkdir(authPath, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authPath);
    const plugins = await loadPlugins();

    const sock = makeWASocket({
        auth: state,
        logger,
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: true,
        emitOwnEvents: true
    });

    const record = { sock, state, config, tipo, sessionId, connected: false, plugins, credsSaveQueue: Promise.resolve() };
    sockets.set(key, record);
    // Serializa las escrituras: al cerrar/reiniciar el socket esperamos a que
    // todas las actualizaciones de credenciales hayan terminado de guardarse.
    sock.ev.on('creds.update', () => {
        record.credsSaveQueue = record.credsSaveQueue
            .then(() => saveCreds())
            .catch(error => {
                console.error('[LAG BOT] Error guardando credenciales de sesión:', error);
            });
        return record.credsSaveQueue;
    });

    const eventContext = { tipo, sessionId, config };
    const detach = attachBotEvents(sock, { ...eventContext, pluginEvents: plugins.events || [] });
    record.detachEvents = detach;
    record.eventContext = eventContext;
    const antiprivateGuard = createAntiprivateGuard(sock);
    // Acepta todos los tipos de messages.upsert. Baileys puede entregar
    // mensajes propios en eventos distintos según el dispositivo/sincronización.
    // Se deduplica por chat + ID para no ejecutar dos veces notify/append.
    const processedMessages = new Map();
    sock.ev.on('messages.upsert', async ({ messages = [], type }) => {
        for (const message of messages) {
            try {
                if (!message?.message || message.key?.remoteJid === 'status@broadcast') continue;

                const messageId = message.key?.id;
                const remoteJid = message.key?.remoteJid || '';
                if (messageId) {
                    const dedupeKey = `${remoteJid}:${messageId}`;
                    if (processedMessages.has(dedupeKey)) continue;
                    processedMessages.set(dedupeKey, Date.now());

                    // Límite de memoria para que el registro no crezca indefinidamente.
                    if (processedMessages.size > 5000) {
                        const oldestKey = processedMessages.keys().next().value;
                        processedMessages.delete(oldestKey);
                    }
                }

                if (config.antiprivate === true && !message.key?.fromMe && await antiprivateGuard.shouldBlock(message)) continue;
                await handler(sock, message, record.plugins, config, type);
            }
            catch (error) { console.error('[LAG BOT] Error procesando mensaje:', error); }
        }
    });

    sock.ev.on('connection.update', async update => {
        if (update.connection === 'open') {
            record.connected = true;
            pairingRestarts.delete(key);
            onStatus({ status: 'open', user: sock.user, sock });
        }
        if (update.qr && pairing?.mode === 'qr') onStatus({ status: 'qr', qr: update.qr });

        // Baileys no siempre emite el QR de la misma manera en todos los
        // estados. Para el emparejamiento por número, iniciar al conectar o
        // al recibir QR, usando una sola solicitud por socket.
        if ((update.connection === 'connecting' || update.qr) &&
            pairing?.mode === 'code' && !state.creds.registered &&
            !record.pairingRequested && !record.intentionalClose) {
            record.pairingRequested = true;
            record.pairingTimer = setTimeout(async () => {
                record.pairingTimer = null;
                if (record.intentionalClose || sockets.get(key) !== record || state.creds.registered) return;
                const phoneNumber = String(pairing.phoneNumber || '').replace(/\D/g, '');
                try {
                    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
                        throw new Error('Número inválido: usa el código de país seguido de los dígitos, sin + ni espacios.');
                    }
                    const code = await sock.requestPairingCode(phoneNumber);
                    if (record.intentionalClose || sockets.get(key) !== record) return;
                    onStatus({ status: 'pairing-code', code });
                } catch (error) {
                    // Espera a que termine cualquier escritura de auth antes de notificar
                    // el fallo: el módulo propietario podrá limpiar un intento temporal seguro.
                    await record.credsSaveQueue;
                    onStatus({ status: 'pairing-error', error });
                    await recordSessionLog({
                        kind: 'pairing',
                        status: 'error',
                        name: 'Sistema de vinculación',
                        number: phoneNumber,
                        session: `${tipo}:${sessionId || 'principal'}`,
                        chat: '',
                        detail: 'Falló requestPairingCode() para un Sub-bot.',
                        reason: error?.message || String(error),
                        error: JSON.stringify({
                            name: error?.name,
                            message: error?.message,
                            statusCode: error?.output?.statusCode || error?.statusCode || error?.data?.statusCode || null,
                            data: error?.data || error?.output?.payload || null,
                            stack: error?.stack || null,
                        }),
                    }).catch(logError => console.error('[LAG BOT] No se pudo registrar el error de pairing:', logError));
                    console.error('[LAG BOT] No se pudo solicitar el código de vinculación:', error);
                    // Evita dejar un socket fallido ocupando la sesión e impidiendo reintentar .code.
                    await closeSession(tipo, sessionId).catch(closeError =>
                        console.error('[LAG BOT] No se pudo cerrar el socket de pairing fallido:', closeError)
                    );
                }
            }, update.connection === 'connecting' ? 500 : 200);
        }

        if (update.connection === 'close') {
            const wasConnected = record.connected;
            record.connected = false;
            detach();
            antiprivateGuard.close();
            if (sockets.get(key) === record) sockets.delete(key);
            const disconnectError = update.lastDisconnect?.error;
            const statusCode = disconnectError?.output?.statusCode || disconnectError?.statusCode || null;
            const loggedOut = statusCode === DisconnectReason.loggedOut;
            if (record.pairingTimer) {
                clearTimeout(record.pairingTimer);
                record.pairingTimer = null;
            }
            const canRestartPairing = pairing?.mode === 'code' && !wasConnected &&
                !record.intentionalClose && !loggedOut && statusCode === 515;
            const restartCount = pairingRestarts.get(key) || 0;
            if (canRestartPairing && restartCount < 2) {
                // No iniciar el siguiente socket hasta terminar de persistir
                // las credenciales emitidas durante el emparejamiento.
                await record.credsSaveQueue;
                const nextAttempt = restartCount + 1;
                pairingRestarts.set(key, nextAttempt);
                const registered = Boolean(record.state.creds.registered);
                onStatus({
                    status: 'pairing-restarting',
                    attempt: nextAttempt,
                    maximum: 2,
                    registered,
                    message: registered
                        ? 'WhatsApp aceptó las credenciales; reiniciando la conexión para terminar la vinculación.'
                        : 'WhatsApp pidió reiniciar el flujo; se volverá a intentar obtener un código.',
                });
                setTimeout(() => {
                    connectSession({
                        tipo,
                        sessionId,
                        config,
                        onStatus,
                        pairing: registered ? null : pairing,
                    }).catch(error => {
                        pairingRestarts.delete(key);
                        onStatus({ status: 'pairing-error', error });
                    });
                }, 1500 * nextAttempt);
                return;
            }

            const pairingFailed = pairing?.mode === 'code' && !wasConnected && !record.intentionalClose;
            if (pairingFailed) {
                // No permitir que la limpieza de una sesión temporal compita con saveCreds().
                await record.credsSaveQueue;
                pairingRestarts.delete(key);
                const pairingError = disconnectError || new Error('La conexión se cerró antes de completar la vinculación.');
                onStatus({ status: 'pairing-error', error: pairingError, statusCode, registered: Boolean(record.state.creds.registered) });
                await recordSessionLog({
                    kind: 'pairing',
                    status: 'error',
                    name: 'Sistema de vinculación',
                    number: String(pairing?.phoneNumber || '').replace(/\D/g, ''),
                    session: `${tipo}:${sessionId || 'principal'}`,
                    chat: '',
                    detail: 'La conexión se cerró durante el intento de vinculación.',
                    reason: pairingError?.message || String(pairingError),
                    error: JSON.stringify({
                        name: pairingError?.name,
                        message: pairingError?.message,
                        statusCode,
                        registered: Boolean(record.state.creds.registered),
                        data: disconnectError?.data || disconnectError?.output?.payload || null,
                        stack: pairingError?.stack || null,
                    }),
                }).catch(logError => console.error('[LAG BOT] No se pudo registrar el cierre de pairing:', logError));
            }

            console.error('[LAG BOT] Detalle de desconexión:', {
                statusCode,
                message: disconnectError?.message || String(disconnectError || 'Sin detalle'),
                data: disconnectError?.data || disconnectError?.output?.payload || null,
                stack: disconnectError?.stack || null,
            });

            if (!pairingFailed) {
                onStatus({
                    status: loggedOut ? 'logged-out' : 'closed',
                    statusCode,
                    error: disconnectError?.message || String(disconnectError || 'Sin detalle'),
                });
            }

            // Durante un emparejamiento por código no crear sockets en bucle:
            // el comando debe recibir el error y permitir un nuevo intento.
            const pairingInProgress = pairing?.mode === 'code' && !wasConnected;
            if (!loggedOut && !record.intentionalClose && !pairingInProgress) setTimeout(() => {
                connectSession({
                    tipo, sessionId, config, onStatus,
                    pairing: record.state.creds.registered ? null : pairing
                }).catch(error => console.error('[LAG BOT] Reconexión fallida:', error));
            }, 2500);
        }
    });

    return record;
}

export async function reloadAllPlugins() {
    const plugins = await loadPlugins({ force: true });
    for (const record of sockets.values()) {
        record.detachEvents?.();
        record.plugins = plugins;
        record.detachEvents = attachBotEvents(record.sock, {
            ...(record.eventContext || { tipo: record.tipo, sessionId: record.sessionId, config: record.config }),
            pluginEvents: plugins.events || [],
        });
    }
    return {
        commands: plugins.size,
        sessions: sockets.size,
    };
}

export async function closeSession(tipo, sessionId) {
    const key = `${tipo}:${sessionId || 'principal'}`;
    const record = sockets.get(key);
    if (!record) return false;
    record.intentionalClose = true;
    record.sock.end(undefined);
    sockets.delete(key);
    return true;
}

export const getSessionSocket = (tipo, sessionId) =>
    sockets.get(`${tipo}:${sessionId || 'principal'}`)?.sock || null;

export const listConnectedSessions = () =>
    [...sockets.entries()]
        .filter(([, value]) => value.connected)
        .map(([key, value]) => ({
            key,
            tipo: value.tipo,
            sessionId: value.sessionId,
            user: value.sock.user,
            config: value.config,
            sock: value.sock
        }));
