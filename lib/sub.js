const botBaseConfig = {
    nombre: 'LAG BOT',
    nombre2: 'LAG BOT SYTEM',
    prefix: ['.', '#', '!', '/'],
    banner: 'https://raw.githubusercontent.com/starlyn-chann/Mistic-star/main/tourl/1798344952179-xJTwj3UD8sw8.jpg',
    botowner: '5492645746772',
    owner: ['140888466575588@lid', '4987212013754@lid', '5219992042946'],
    version: '3.0.4',
    tipo: 'Sub',
    currency: '$pesos',
    creador: 'LAG SYSTEM',
    canalId: '120363430325832555@newsletter',
    canalNombre: 'LOCOS Y ASOCIADOS',
};
export default botBaseConfig;
import { readdir, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPrincipalLinkConfig } from '../system/intdb.js';
import { loadBotConfig, saveBotConfig } from '../system/sessionConfig.js';
import { waitForPairingCode } from '../system/pairing.js';
import { connectSession, closeSession, getSessionSocket } from './conexion.js';

const sessionsRoot = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const cleanId = value => {
    const id = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de subbot no válido.');
    return id;
};
export const getSubbotSessionId = phoneOrId => cleanId(phoneOrId);
export async function listSubbotSessions() {
    const directory = join(sessionsRoot, 'subbots');
    await mkdir(directory, { recursive: true });
    const entries = await readdir(directory, { withFileTypes: true });
    return entries.filter(item => item.isDirectory()).map(item => item.name);
}
export async function canCreateSubbot() {
    const [sessions, limits] = await Promise.all([listSubbotSessions(), loadPrincipalLinkConfig()]);
    return { allowed: sessions.length < limits.maxsubbots, current: sessions.length, maximum: limits.maxsubbots };
}
export async function saveSubbotIdentity(sessionId, identity) {
    const id = cleanId(sessionId);
    const path = join(sessionsRoot, 'subbots', id, 'config', 'identity.json');
    await mkdir(dirname(path), { recursive: true });
    const value = { tipo: 'subbots', botowner: String(identity?.botowner || ''), linkedAt: identity?.linkedAt || new Date().toISOString() };
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}
export async function readSubbotIdentity(sessionId) {
    const path = join(sessionsRoot, 'subbots', cleanId(sessionId), 'config', 'identity.json');
    try { return JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function startSubbotSession({ sessionId, pairing, onStatus = () => {}, configUpdates = {} }) {
    const id = cleanId(sessionId);
    const capacity = await canCreateSubbot();
    const alreadyExists = (await listSubbotSessions()).includes(id);
    if (!capacity.allowed && !alreadyExists) throw new Error(`Límite de subbots alcanzado (${capacity.current}/${capacity.maximum}).`);
    let botConfig = await loadBotConfig('subbots', id, botBaseConfig);
    if (Object.keys(configUpdates).length) botConfig = await saveBotConfig('subbots', id, configUpdates, botConfig);
    return connectSession({
        tipo: 'subbots', sessionId: id, config: botConfig, pairing,
        onStatus: async update => {
            if (update.status === 'open') {
                const number = String(update.user?.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                if (number) await saveBotConfig('subbots', id, { botowner: number }, botConfig);
                await saveSubbotIdentity(id, { botowner: number });
            }
            await onStatus(update);
        },
    });
}

// Este módulo centraliza la vinculación de Sub-bots; conexion.js realiza la única solicitud a Baileys.
async function hasExistingSubbotAuth(sessionId) {
    const authPath = join(sessionsRoot, 'subbots', cleanId(sessionId), 'auth');
    try {
        return (await readdir(authPath)).length > 0;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

async function removeFreshIncompleteSubbotAuth(sessionId, { freshAuth, opened }) {
    if (!freshAuth || opened) return false;
    const authPath = join(sessionsRoot, 'subbots', cleanId(sessionId), 'auth');
    await rm(authPath, { recursive: true, force: true });
    return true;
}

export async function requestSubbotPairingCode({ sessionId, phoneNumber, onStatus = () => {} }) {
    const id = cleanId(sessionId);
    const number = String(phoneNumber || '').replace(/\\D/g, '');
    if (number.length < 8 || number.length > 15) {
        throw new Error('Número inválido: usa el código de país seguido de los dígitos.');
    }

    // Solo se considera temporal una carpeta auth que estaba vacía/inexistente
    // antes de este intento. Nunca se toca una sesión que ya tenía credenciales.
    const freshAuth = !(await hasExistingSubbotAuth(id));
    let opened = false;
    let cleanupPromise = null;
    const cleanup = () => {
        if (!cleanupPromise) {
            cleanupPromise = removeFreshIncompleteSubbotAuth(id, { freshAuth, opened })
                .catch(error => {
                    console.error('[LAG BOT] No se pudo limpiar la sesión temporal incompleta:', error);
                    return false;
                });
        }
        return cleanupPromise;
    };

    try {
        return await waitForPairingCode(emitStatus => startSubbotSession({
            sessionId: id,
            pairing: { mode: 'code', phoneNumber: number },
            onStatus: async update => {
                if (update.status === 'open') opened = true;
                if (update.status === 'pairing-error' || update.status === 'logged-out') {
                    await cleanup();
                }
                emitStatus(update);
                await onStatus(update);
            },
        }));
    } catch (error) {
        // Detiene el socket antes de retirar únicamente el auth recién creado.
        await closeSession('subbots', id).catch(() => {});
        await cleanup();
        throw error;
    }
}onst botBaseConfig = {
    nombre: 'LAG BOT',
    nombre2: 'LAG BOT SYTEM',
    prefix: ['.', '#', '!', '/'],
    banner: 'https://raw.githubusercontent.com/starlyn-chann/Mistic-star/main/tourl/1798344952179-xJTwj3UD8sw8.jpg',
    botowner: '5492645746772',
    owner: ['140888466575588@lid', '4987212013754@lid', '5219992042946'],
    version: '3.0.4',
    tipo: 'Sub',
    currency: '$pesos',
    creador: 'LAG SYSTEM',
    canalId: '120363430325832555@newsletter',
    canalNombre: 'LOCOS Y ASOCIADOS',
};
export default botBaseConfig;
import { readdir, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPrincipalLinkConfig } from '../system/intdb.js';
import { loadBotConfig, saveBotConfig } from '../system/sessionConfig.js';
import { waitForPairingCode } from '../system/pairing.js';
import { connectSession, closeSession, getSessionSocket } from './conexion.js';

const sessionsRoot = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const cleanId = value => {
    const id = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('ID de subbot no válido.');
    return id;
};
export const getSubbotSessionId = phoneOrId => cleanId(phoneOrId);
export async function listSubbotSessions() {
    const directory = join(sessionsRoot, 'subbots');
    await mkdir(directory, { recursive: true });
    const entries = await readdir(directory, { withFileTypes: true });
    return entries.filter(item => item.isDirectory()).map(item => item.name);
}
export async function canCreateSubbot() {
    const [sessions, limits] = await Promise.all([listSubbotSessions(), loadPrincipalLinkConfig()]);
    return { allowed: sessions.length < limits.maxsubbots, current: sessions.length, maximum: limits.maxsubbots };
}
export async function saveSubbotIdentity(sessionId, identity) {
    const id = cleanId(sessionId);
    const path = join(sessionsRoot, 'subbots', id, 'config', 'identity.json');
    await mkdir(dirname(path), { recursive: true });
    const value = { tipo: 'subbots', botowner: String(identity?.botowner || ''), linkedAt: identity?.linkedAt || new Date().toISOString() };
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
    return value;
}
export async function readSubbotIdentity(sessionId) {
    const path = join(sessionsRoot, 'subbots', cleanId(sessionId), 'config', 'identity.json');
    try { return JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function startSubbotSession({ sessionId, pairing, onStatus = () => {}, configUpdates = {} }) {
    const id = cleanId(sessionId);
    const capacity = await canCreateSubbot();
    const alreadyExists = (await listSubbotSessions()).includes(id);
    if (!capacity.allowed && !alreadyExists) throw new Error(`Límite de subbots alcanzado (${capacity.current}/${capacity.maximum}).`);
    let botConfig = await loadBotConfig('subbots', id, botBaseConfig);
    if (Object.keys(configUpdates).length) botConfig = await saveBotConfig('subbots', id, configUpdates, botConfig);
    return connectSession({
        tipo: 'subbots', sessionId: id, config: botConfig, pairing,
        onStatus: async update => {
            if (update.status === 'open') {
                const number = String(update.user?.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                if (number) await saveBotConfig('subbots', id, { botowner: number }, botConfig);
                await saveSubbotIdentity(id, { botowner: number });
            }
            await onStatus(update);
        },
    });
}

// Este módulo centraliza la vinculación de Sub-bots; conexion.js realiza la única solicitud a Baileys.
async function hasExistingSubbotAuth(sessionId) {
    const authPath = join(sessionsRoot, 'subbots', cleanId(sessionId), 'auth');
    try {
        return (await readdir(authPath)).length > 0;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

async function removeFreshIncompleteSubbotAuth(sessionId, { freshAuth, opened }) {
    if (!freshAuth || opened) return false;
    const authPath = join(sessionsRoot, 'subbots', cleanId(sessionId), 'auth');
    await rm(authPath, { recursive: true, force: true });
    return true;
}

export async function requestSubbotPairingCode({ sessionId, phoneNumber, onStatus = () => {} }) {
    const id = cleanId(sessionId);
    const number = String(phoneNumber || '').replace(/\D/g, '');
    if (number.length < 8 || number.length > 15) {
        throw new Error('Número inválido: usa el código de país seguido de los dígitos.');
    }

    try {
        return await waitForPairingCode(emitStatus => startSubbotSession({
            sessionId: id,
            pairing: { mode: 'code', phoneNumber: number },
            onStatus: update => {
                emitStatus(update);
                onStatus(update);
            },
        }));
    } catch (error) {
        // Si vence el plazo o falla antes de obtener código, libera el socket.
        // Las credenciales quedan intactas para diagnóstico o reintento.
        await closeSession('subbots', id).catch(() => {});
        throw error;
    }
}

export async function stopSubbotSession(sessionId) {
    return closeSession('subbots', cleanId(sessionId));
}
export function getSubbotSocket(sessionId) {
    return getSessionSocket('subbots', cleanId(sessionId));
}
