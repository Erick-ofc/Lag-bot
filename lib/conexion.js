import makeWASocket, { DisconnectReason, useMultiFileAuthState } from 'baileys';
import pino from 'pino';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { attachBotEvents } from '../system/eventos.js';
import loadPlugins from './pluginLoader.js';
import handler from '../system/handler.js';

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
    await mkdir(authPath, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authPath);
    const plugins = await loadPlugins();
    // Dejar que Baileys use su navegador predeterminado compatible.
    // Un identificador de navegador personalizado puede interferir con el emparejamiento.
    const sock = makeWASocket({
        auth: state,
        logger,
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false
    });
    const record = { sock, state, config, tipo, sessionId, connected: false };
    sockets.set(key, record);
    sock.ev.on('creds.update', saveCreds);
    const detach = attachBotEvents(sock, { tipo, sessionId, config });
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' && !(type === 'append' && config.self === true)) return;
        for (const message of messages) {
            try { await handler(sock, message, plugins, config); }
            catch (error) { console.error('[LAG BOT] Error procesando mensaje:', error); }
        }
    });
    sock.ev.on('connection.update', async update => {
        if (update.connection === 'open') {
            record.connected = true;
            onStatus({ status: 'open', user: sock.user });
        }
        if (update.qr && pairing?.mode === 'qr') onStatus({ status: 'qr', qr: update.qr });

        // En modo código, Baileys debe recibir la solicitud DESPUÉS de emitir
        // el primer QR interno: eso indica que el socket ya está listo.
        // No solicitamos otro código durante una reconexión porque podría
        // invalidar el que el usuario ya está intentando introducir.
        if (update.qr && pairing?.mode === 'code' &&
            !state.creds.registered && !record.pairingRequested) {
            record.pairingRequested = true;
            (async () => {
                try {
                    const phoneNumber = String(pairing.phoneNumber || '').split('').filter(char => char >= '0' && char <= '9').join('');
                    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
                        throw new Error('Número inválido: usa el código de país seguido de los dígitos, sin + ni espacios.');
                    }
                    const code = await sock.requestPairingCode(phoneNumber);
                    onStatus({ status: 'pairing-code', code });
                } catch (error) {
                    onStatus({ status: 'pairing-error', error });
                    console.error('[LAG BOT] No se pudo solicitar el código de vinculación:', error);
                }
            })();
        }
        if (update.connection === 'close') {
            record.connected = false;
            detach();
            if (sockets.get(key) === record) sockets.delete(key);
            const disconnectError = update.lastDisconnect?.error;
            const statusCode = disconnectError?.output?.statusCode || disconnectError?.statusCode || null;
            const loggedOut = statusCode === DisconnectReason.loggedOut;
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
            const codeAwaitingUser = pairing?.mode === 'code' &&
                record.pairingRequested && !record.state.creds.registered;
            if (!loggedOut && !record.intentionalClose && !codeAwaitingUser) setTimeout(() => {
                connectSession({ tipo, sessionId, config, onStatus, pairing: record.state.creds.registered ? null : pairing }).catch(error => console.error('[LAG BOT] Reconexión fallida:', error));
            }, 2500);
        }
    });

    return record;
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
export const getSessionSocket = (tipo, sessionId) => sockets.get(`${tipo}:${sessionId || 'principal'}`)?.sock || null;
export const listConnectedSessions = () => [...sockets.entries()].filter(([, v]) => v.connected)
    .map(([key, v]) => ({ key, tipo: v.tipo, sessionId: v.sessionId, user: v.sock.user }));
