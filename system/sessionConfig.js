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
export async function loadBotConfig(tipo = 'principal', sessionId = null, baseConfig = rootConfig) {
    const dir = resolveDir(tipo, sessionId);
    const path = join(dir, 'config', 'bot.json');
    const saved = await readJson(path, {});
    const isRoot = tipo === 'principal';
    const runtimeType = isRoot ? 'Principal' : tipo === 'main' ? 'Main' : tipo === 'subbots' ? 'Sub' : 'Prem';
    const value = {
        ...baseConfig, ...saved,
        tipo: runtimeType,
        nombre: saved.nombre || (isRoot ? rootConfig.nombre : baseConfig.nombre),
        botowner: String(saved.botowner || (isRoot ? baseConfig.botowner : baseConfig.botowner)),
        owner: Array.isArray(saved.owner) ? saved.owner : (isRoot ? baseConfig.owner : baseConfig.owner),
        prefix: Array.isArray(saved.prefix) && saved.prefix.length ? saved.prefix : baseConfig.prefix,
        currency: saved.currency || baseConfig.currency,
        sessionId: sessionId || 'principal',
        self: saved.self === true,
        antilink: saved.antilink && typeof saved.antilink === 'object'
            ? saved.antilink
            : { enabled: true, mode: 'whatsapp', platforms: [] },
    };
    await writeJson(path, value);
    const functionsPath = join(dir, 'config', 'funciones.json');
    const functions = await readJson(functionsPath, {});
    await writeJson(functionsPath, Object.fromEntries(Object.entries(DEFAULT_FUNCTIONS).map(([key, fallback]) => [key, typeof functions[key] === 'boolean' ? functions[key] : fallback])));
    await loadWelcomeConfig(tipo === 'principal' ? 'principal' : `${tipo}/${sessionId}`);
    return value;
}
export async function saveBotConfig(tipo, sessionId, updates = {}, baseConfig = rootConfig) {
    const current = await loadBotConfig(tipo, sessionId, baseConfig);
    const allowed = ['nombre', 'nombre2', 'banner', 'botowner', 'owner', 'prefix', 'currency', 'version', 'creador', 'canalId', 'canalNombre', 'self', 'antilink', 'lidMap'];
    const next = { ...current };
    for (const key of allowed) if (updates[key] !== undefined) next[key] = updates[key];
    await writeJson(join(resolveDir(tipo, sessionId), 'config', 'bot.json'), next);
    return next;
}
