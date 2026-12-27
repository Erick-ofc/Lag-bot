import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import rootConfig from '../config.js';

const root = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));

export const DEFAULT_FUNCTIONS = Object.freeze({
    onlyadmin: false,
    bot: true,
    self: false,
    gacha: true,
    economy: true,
    antilink: true,
    alertas: false,
    subbots: true,
    antiprivate: false,
    welcome: false,
    despedidas: false,
    reenviadochannel: true,
});

function safeSessionPath(value) {
    const parts = String(value || '').split('/').filter(Boolean);
    if (!parts.length || parts.some(part => part === '.' || part === '..' || !/^[a-zA-Z0-9_-]+$/.test(part))) {
        throw new Error('Identificador de sesión no válido.');
    }
    return join(root, ...parts, 'config');
}

function sessionConfigDir(sessionId) {
    return safeSessionPath(sessionId);
}

async function readJson(path, fallback) {
    try {
        return JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
        if (error.code === 'ENOENT') return fallback;
        throw error;
    }
}

async function writeJson(path, value) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

export async function loadFunctionConfig(sessionId, { tipo = 'subbots' } = {}) {
    const path = join(sessionConfigDir(sessionId), 'funciones.json');
    const saved = await readJson(path, {});
    const functions = { ...DEFAULT_FUNCTIONS };

    for (const [key, defaultValue] of Object.entries(DEFAULT_FUNCTIONS)) {
        if (typeof saved[key] === 'boolean') functions[key] = saved[key];
        else if (typeof defaultValue === 'boolean') functions[key] = defaultValue;
    }

    // maxsubbots is deliberately not part of a bot's ordinary feature switches.
    delete functions.maxsubbots;
    await writeJson(path, functions);
    return Object.freeze({ ...functions, tipo });
}

export async function saveFunctionConfig(sessionId, updates) {
    const current = await loadFunctionConfig(sessionId);
    const next = { ...current };
    for (const key of Object.keys(DEFAULT_FUNCTIONS)) {
        if (typeof updates?.[key] === 'boolean') next[key] = updates[key];
    }
    delete next.maxsubbots;
    delete next.tipo;
    await writeJson(join(sessionConfigDir(sessionId), 'funciones.json'), next);
    return next;
}

export async function loadWelcomeConfig(sessionId) {
    const path = join(sessionConfigDir(sessionId), 'welcome.json');
    const saved = await readJson(path, {});
    const value = {
        enabled: typeof saved.enabled === 'boolean' ? saved.enabled : false,
        text: typeof saved.text === 'string' ? saved.text : '¡Bienvenido/a al grupo!',
        image: typeof saved.image === 'string' ? saved.image : '',
        footer: typeof saved.footer === 'string' ? saved.footer : rootConfig.nombre,
    };
    await writeJson(path, value);
    return value;
}

export async function saveWelcomeConfig(sessionId, updates) {
    const current = await loadWelcomeConfig(sessionId);
    const next = {
        enabled: typeof updates?.enabled === 'boolean' ? updates.enabled : current.enabled,
        text: typeof updates?.text === 'string' ? updates.text : current.text,
        image: typeof updates?.image === 'string' ? updates.image : current.image,
        footer: typeof updates?.footer === 'string' ? updates.footer : current.footer,
    };
    await writeJson(join(sessionConfigDir(sessionId), 'welcome.json'), next);
    return next;
}

export async function loadPrincipalLinkConfig() {
    const path = join(root, 'principal', 'config', 'vinculacion.json');
    const saved = await readJson(path, {});
    const value = {
        maxsubbots: Number.isInteger(saved.maxsubbots) && saved.maxsubbots >= 0
            ? saved.maxsubbots
            : 20,
    };
    await writeJson(path, value);
    return value;
}

export function getBotOwner({ tipo, rootConfig: config = rootConfig, socketUser } = {}) {
    if (String(tipo || config.tipo) === 'Principal') {
        return String(config.botowner || '').replace(/[^0-9]/g, '');
    }
    const jid = socketUser?.id || socketUser?.jid || '';
    const number = String(jid).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
    return number || null;
}
