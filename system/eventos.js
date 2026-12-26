import { loadFunctionConfig, loadWelcomeConfig } from './intdb.js';

const listeners = new Map();

export function onBotEvent(eventName, callback) {
    if (typeof callback !== 'function') throw new TypeError('El callback del evento debe ser una función.');
    const name = String(eventName);
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(callback);
    return () => listeners.get(name)?.delete(callback);
}

export async function emitBotEvent(eventName, payload, context = {}) {
    const callbacks = [...(listeners.get(String(eventName)) || [])];
    const results = [];
    for (const callback of callbacks) {
        try {
            results.push(await callback(payload, context));
        } catch (error) {
            console.error(`[LAG BOT] Error en evento ${eventName}:`, error);
        }
    }
    return results;
}

export async function getSessionEventSettings(sessionId, tipo) {
    const [functions, welcome] = await Promise.all([
        loadFunctionConfig(sessionId, { tipo }),
        loadWelcomeConfig(sessionId),
    ]);
    return { functions, welcome };
}

/**
 * Registers the shared WhatsApp event entry points for a session.
 * Feature-specific handlers can subscribe with onBotEvent().
 */
export function attachBotEvents(sock, context = {}) {
    const disposers = [];
    const forward = (eventName, payload) => {
        void emitBotEvent(eventName, payload, { ...context, sock });
    };

    const participantHandler = update => forward('group-participants.update', update);
    const messageHandler = update => forward('messages.upsert', update);

    sock.ev.on('group-participants.update', participantHandler);
    sock.ev.on('messages.upsert', messageHandler);
    disposers.push(() => sock.ev.off('group-participants.update', participantHandler));
    disposers.push(() => sock.ev.off('messages.upsert', messageHandler));

    return () => disposers.forEach(dispose => dispose());
}
