import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import rootConfig from '../config.js';
import { DEFAULT_FUNCTIONS, loadWelcomeConfig } from './intdb.js';

const root = fileURLToPath(new URL('../storage/sesiones/', import.meta.url));
const types = new Set(['principal', 'main', 'subbots', 'premium']);

function resolveDir(tipo, sessionId) {
    if (!types.has(tipo)) throw new Error('Tipo de bot no válido.');
    if (tipo === 'principal') return join(root, 'principal');
    const id = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) throw new Error('Falta el identificador de sesión.');
    return join(root, tipo, id);
}
async function readJson(path, fallback) {
    try { return JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function writeJson(path, value) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}
export async function loadBotConfig(tipo = 'principal', sessionId = null) {
    const dir = resolveDir(tipo, sessionId);
    const path = join(dir, 'config', 'bot.json');
    const saved = await readJson(path, {});
    const isRoot = tipo === 'principal';
    const runtimeType = isRoot ? 'Principal' : tipo === 'main' ? 'principal' : tipo;
    const value = {
        ...rootConfig, ...saved,
        tipo: runtimeType,
        nombre: saved.nombre || (isRoot ? rootConfig.nombre : `${rootConfig.nombre} ${tipo.toUpperCase()}`),
        botowner: String(saved.botowner || (isRoot ? rootConfig.botowner : '')),
        owner: Array.isArray(saved.owner) ? saved.owner : (isRoot ? rootConfig.owner : []),
        prefix: Array.isArray(saved.prefix) && saved.prefix.length ? saved.prefix : rootConfig.prefix,
        currency: saved.currency || rootConfig.currency,
        sessionId: sessionId || 'principal',
    };
    await writeJson(path, value);
    const functionsPath = join(dir, 'config', 'funciones.json');
    const functions = await readJson(functionsPath, {});
    await writeJson(functionsPath, Object.fromEntries(Object.entries(DEFAULT_FUNCTIONS).map(([key, fallback]) => [key, typeof functions[key] === 'boolean' ? functions[key] : fallback])));
    await loadWelcomeConfig(tipo === 'principal' ? 'principal' : `${tipo}/${sessionId}`);
    return value;
}
export async function saveBotConfig(tipo, sessionId, updates = {}) {
    const current = await loadBotConfig(tipo, sessionId);
    const allowed = ['nombre', 'botowner', 'owner', 'prefix', 'currency', 'version', 'creador', 'canalId', 'canalNombre'];
    const next = { ...current };
    for (const key of allowed) if (updates[key] !== undefined) next[key] = updates[key];
    await writeJson(join(resolveDir(tipo, sessionId), 'config', 'bot.json'), next);
    return next;
}
