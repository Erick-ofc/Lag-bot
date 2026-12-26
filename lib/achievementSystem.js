import { readFile, readdir, mkdir, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const catalogPath = fileURLToPath(new URL('../plugins/logros.json', import.meta.url));
const storagePath = fileURLToPath(new URL('../storage/logros/', import.meta.url));
const queues = new Map();
let catalogCache;

export const categorias = [
    { id: 'mensajes', nombre: 'Mensajes' },
    { id: 'comandos', nombre: 'Comandos' },
    { id: 'niveles', nombre: 'Niveles' },
    { id: 'actividad', nombre: 'Días activos' },
    { id: 'comunidad', nombre: 'Grupos' },
    { id: 'variedad', nombre: 'Variedad' },
    { id: 'constancia', nombre: 'Antigüedad' },
    { id: 'rachas', nombre: 'Rachas' },
    { id: 'fechas', nombre: 'Fechas especiales' },
];

export async function getCatalog() {
    if (!catalogCache) {
        const data = JSON.parse(await readFile(catalogPath, 'utf8'));
        catalogCache = Array.isArray(data) ? data : data.logros;
    }
    return catalogCache;
}

function safeFileName(jid) {
    return Buffer.from(jid).toString('base64url') + '.json';
}

function emptyProgress(jid) {
    return {
        jid,
        nombre: jid.split('@')[0],
        creadoEn: new Date().toISOString(),
        mensajes: 0,
        comandos: 0,
        comandosUsados: {},
        grupos: [],
        diasActivos: [],
        xp: 0,
        nivel: 1,
        logros: {}
    };
}

async function readProgress(jid) {
    await mkdir(storagePath, { recursive: true });
    try {
        return JSON.parse(await readFile(join(storagePath, safeFileName(jid)), 'utf8'));
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return emptyProgress(jid);
    }
}

async function writeProgress(progress) {
    const target = join(storagePath, safeFileName(progress.jid));
    const temporary = target + '.tmp';
    await writeFile(temporary, JSON.stringify(progress, null, 2));
    await rename(temporary, target);
}

function getLevel(xp) {
    return Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
}

function consecutiveDays(days, today) {
    const set = new Set(days);
    let count = 0;
    const date = new Date(today + 'T12:00:00.000Z');
    while (set.has(date.toISOString().slice(0, 10))) {
        count++;
        date.setUTCDate(date.getUTCDate() - 1);
    }
    return count;
}

function matches(achievement, progress, today) {
    const age = Math.floor((Date.now() - new Date(progress.creadoEn).getTime()) / 86400000);
    switch (achievement.tipo) {
        case 'mensajes': return progress.mensajes >= achievement.objetivo;
        case 'comandos': return progress.comandos >= achievement.objetivo;
        case 'nivel': return progress.nivel >= achievement.objetivo;
        case 'dias': return progress.diasActivos.length >= achievement.objetivo;
        case 'grupos': return progress.grupos.length >= achievement.objetivo;
        case 'variedad': return Object.keys(progress.comandosUsados).length >= achievement.objetivo;
        case 'antiguedad': return age >= achievement.objetivo;
        case 'racha': return consecutiveDays(progress.diasActivos, today) >= achievement.objetivo;
        case 'fecha': return today.slice(5) === achievement.objetivo;
        default: return false;
    }
}

function unlockEligible(progress, catalog, today) {
    const unlockedNow = [];
    for (const achievement of catalog) {
        if (!progress.logros[achievement.id] && matches(achievement, progress, today)) {
            progress.logros[achievement.id] = new Date().toISOString();
            unlockedNow.push(achievement);
        }
    }
    return unlockedNow;
}

export async function recordActivity(message, command = null) {
    const jid = message.key?.participant || message.key?.remoteJid;
    if (!jid || jid === 'status@broadcast' || jid.endsWith('@broadcast')) return null;

    const previous = queues.get(jid) || Promise.resolve();
    const task = previous.catch(() => {}).then(async () => {
        const progress = await readProgress(jid);
        const now = new Date();
        const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
        const dateParts = Object.fromEntries(parts.map(part => [part.type, part.value]));
        const today = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
        progress.nombre = message.pushName || progress.nombre || jid.split('@')[0];
        progress.mensajes += 1;
        if (!progress.diasActivos.includes(today)) progress.diasActivos.push(today);

        const chat = message.key.remoteJid;
        if (chat?.endsWith('@g.us') && !progress.grupos.includes(chat)) progress.grupos.push(chat);

        if (command) {
            progress.comandos += 1;
            progress.comandosUsados[command] = (progress.comandosUsados[command] || 0) + 1;
            progress.xp += 3;
        } else {
            progress.xp += 1;
        }

        progress.nivel = getLevel(progress.xp);
        const catalog = await getCatalog();
        const unlocked = unlockEligible(progress, catalog, today);
        await writeProgress(progress);
        return { progress, unlocked };
    });
    queues.set(jid, task);
    try {
        return await task;
    } finally {
        if (queues.get(jid) === task) queues.delete(jid);
    }
}

export async function getUserProgress(jid) {
    return readProgress(jid);
}

export async function getLeaderboard(limit = 10) {
    await mkdir(storagePath, { recursive: true });
    const files = (await readdir(storagePath)).filter(file => file.endsWith('.json') && !file.endsWith('.tmp'));
    const rows = [];
    for (const file of files) {
        try {
            const data = JSON.parse(await readFile(join(storagePath, file), 'utf8'));
            rows.push(data);
        } catch {}
    }
    return rows
        .sort((a, b) => Object.keys(b.logros || {}).length - Object.keys(a.logros || {}).length
            || (b.nivel || 1) - (a.nivel || 1)
            || (b.xp || 0) - (a.xp || 0))
        .slice(0, limit);
}

export function countUnlocked(progress) {
    return Object.keys(progress.logros || {}).length;
}
