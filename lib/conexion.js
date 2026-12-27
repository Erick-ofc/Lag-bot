import makeWASocket, { DisconnectReason, useMultiFileAuthState } from 'baileys';
import pino from 'pino';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { attachBotEvents } from '../system/eventos.js';
import loadPlugins from './pluginLoader.js';
import handler from '../system/handler.js';
import { createAntiprivateGuard } from '../system/antiprivate.js';
import { recordSessionLog } from '../system/commandLogs.js';

const root = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const sockets = new Map();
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

    // Un intento de pairing de Sub-bot puede dejar creds.json sin registrar.
    // Solo en pairing por código de Sub-bot se descarta ese estado incompleto.
    // Nunca se toca Premium, Principal ni una sesión que ya esté registrada.
    if (tipo === 'subbots' && pairing?.mode === 'code') {
        let hasSavedCreds = false;
        try {
            const files = await readdir(authPath);
            hasSavedCreds = files.includes('creds.json');
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }

        if (hasSavedCreds) {
            const previous = await useMultiFileAuthState(authPath);
            if (previous.state.creds.registered === false) {
                await rm(authPath, { recursive: true, force: true });
            }
        }
    }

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

    const record = { sock, state, config, tipo, sessionId, connected: false, plugins };
    sockets.set(key, record);
    sock.ev.on('creds.update', saveCreds);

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
                try {
                    const phoneNumber = String(pairing.phoneNumber || '').replace(/\D/g, '');
                    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
                        throw new Error('Número inválido: usa el código de país seguido de los dígitos, sin + ni espacios.');
                    }
                    const code = await sock.requestPairingCode(phoneNumber);
                    if (record.intentionalClose || sockets.get(key) !== record) return;
                    onStatus({ status: 'pairing-code', code });
                } catch (error) {
                    onStatus({ status: 'pairing-error', error });
                    await recordSessionLog({
                        kind: 'pairing',
                        status: 'error',
                        name: 'Sistema de vinculación',
                        number: phoneNumber,
                        session: 'principal:principal',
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
                }
            }, update.connection === 'connecting' ? 1500 : 300);
        }

        if (update.connection === 'close') {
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
            const pairingFailed = pairing?.mode === 'code' && !record.state.creds.registered;
            if (pairingFailed && !record.intentionalClose) {
                const pairingError = disconnectError || new Error('La conexión se cerró antes de completar la vinculación.');
                onStatus({ status: 'pairing-error', error: pairingError });
                await recordSessionLog({
                    kind: 'pairing',
                    status: 'error',
                    name: 'Sistema de vinculación',
                    number: String(pairing?.phoneNumber || '').replace(/\D/g, ''),
                    session: 'principal:principal',
                    chat: '',
                    detail: 'La conexión del Sub-bot se cerró antes de completar el registro.',
                    reason: pairingError?.message || String(pairingError),
                    error: JSON.stringify({
                        name: pairingError?.name,
                        message: pairingError?.message,
                        statusCode,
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

            onStatus({
                status: loggedOut ? 'logged-out' : 'closed',
                statusCode,
                error: disconnectError?.message || String(disconnectError || 'Sin detalle'),
            });

            // Durante un emparejamiento por código no crear sockets en bucle:
            // el comando debe recibir el error y permitir un nuevo intento.
            const pairingInProgress = pairing?.mode === 'code' && !record.state.creds.registered;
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
            user: value.sock.user
        }));
