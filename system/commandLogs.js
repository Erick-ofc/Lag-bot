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
    return String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) || 'No disponible';
}

function printBox(entry) {
    const color = entry.error ? '\x1b[31m' : '\x1b[32m';
    const reset = '\x1b[0m';
    const lines = [
        '╔══════════════《 LAG BOT · LOG 》══════════════╗',
        `║ Nombre = ${clean(entry.name, 42)}`,
        `║ Número = ${clean(entry.number, 42)}`,
        `║ Comando ejecutado = ${clean(entry.command, 34)}`,
        `║ CMD error = ${clean(entry.error ? entry.error.split('\n')[0] : 'Ninguno', 42)}`,
        `║ Fecha = ${clean(entry.date, 38)}`,
        '╚══════════════════════════════════════════════╝',
    ];
    const output = lines.join('\n');
    if (entry.error) console.error(color + output + reset);
    else console.log(color + output + reset);
}

export async function recordCommandLog(data) {
    const entry = {
        date: new Date().toISOString(),
        name: clean(data.name, 100),
        number: clean(data.number, 32),
        command: clean(data.command, 100),
        error: data.error ? clean(data.error, 2000) : null,
        session: clean(data.session, 60),
        chat: clean(data.chat, 100),
    };

    printBox(entry);
    const logPath = getLogPath(entry.session);
    const line = JSON.stringify(entry) + '\n';
    const previous = queues.get(logPath) || Promise.resolve();
    const queue = previous.then(async () => {
        await mkdir(dirname(logPath), { recursive: true });
        await appendFile(logPath, line, 'utf8');
    }).catch(error => {
        console.error('[LAG BOT] No se pudo guardar el registro:', error);
    });
    queues.set(logPath, queue);
    await queue;
    return entry;
}

export async function getRecentCommandLogs(amount, session) {
    const logPath = getLogPath(session);
    try {
        const content = await readFile(logPath, 'utf8');
        const rows = content.split('\n').filter(Boolean);
        const result = [];
        for (let index = rows.length - 1; index >= 0 && result.length < amount; index--) {
            try {
                result.push(JSON.parse(rows[index]));
            } catch {}
        }
        return result;
    } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
    }
}
