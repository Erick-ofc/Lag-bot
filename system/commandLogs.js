import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const logDirectory = join(root, 'storage', 'logs', 'bots');
const queues = new Map();

function getLogPath(session) {
    const safeSession = String(session || 'principal:principal').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
    return join(logDirectory, `${safeSession}.jsonl`);
}

function clean(value, max = 500) {
    return String(value ?? '').replace(/[\\r\\n\\t]+/g, ' ').trim().slice(0, max) || 'No disponible';
}

function printBox(entry) {
    const color = entry.status === 'error' || entry.status === 'blocked' ? '\\x1b[31m' : '\\x1b[32m';
    const reset = '\\x1b[0m';
    const lines = [
        '╔══════════════《 LAG BOT · LOG 》══════════════╗',
        `║ Sesión = ${clean(entry.session, 42)}`,
        `║ Tipo = ${clean(entry.kind, 42)}`,
        `║ Estado = ${clean(entry.status, 42)}`,
        `║ Nombre = ${clean(entry.name, 42)}`,
        `║ Número = ${clean(entry.number, 42)}`,
        `║ Chat = ${clean(entry.chat, 42)}`,
        `║ Detalle = ${clean(entry.detail, 42)}`,
        `║ Motivo = ${clean(entry.reason, 42)}`,
        `║ Fecha = ${clean(entry.date, 38)}`,
        '╚══════════════════════════════════════════════╝',
    ];
    const output = lines.join('\\n');
    if (entry.status === 'error' || entry.status === 'blocked') console.error(color + output + reset);
    else console.log(color + output + reset);
}

export async function recordSessionLog(data) {
    const entry = {
        date: new Date().toISOString(),
        kind: clean(data.kind || 'activity', 40),
        status: clean(data.status || 'info', 40),
        name: clean(data.name, 100),
        number: clean(data.number, 32),
        command: clean(data.command, 100),
        detail: clean(data.detail, 500),
        reason: clean(data.reason, 500),
        session: clean(data.session, 60),
        chat: clean(data.chat, 100),
        error: data.error ? clean(data.error, 2000) : null,
    };
    printBox(entry);
    const logPath = getLogPath(entry.session);
    const line = JSON.stringify(entry) + '\\n';
    const previous = queues.get(logPath) || Promise.resolve();
    const queue = previous.then(async () => {
        await mkdir(dirname(logPath), { recursive: true });
        await appendFile(logPath, line, 'utf8');
    }).catch(error => console.error('[LAG BOT] No se pudo guardar el registro:', error));
    queues.set(logPath, queue);
    await queue;
    return entry;
}

export async function recordCommandLog(data) {
    return recordSessionLog({
        ...data,
        kind: 'command',
        status: data.error ? 'error' : 'success',
        detail: data.command,
        reason: data.error || 'Plugin finalizó sin excepción',
    });
}

export async function getRecentCommandLogs(amount, session) {
    const logPath = getLogPath(session);
    try {
        const content = await readFile(logPath, 'utf8');
        const rows = content.split('\\n').filter(Boolean);
        const result = [];
        for (let index = rows.length - 1; index >= 0 && result.length < amount; index--) {
            try { result.push(JSON.parse(rows[index])); } catch {}
        }
        return result;
    } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
    }
}
