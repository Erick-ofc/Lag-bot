
import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const storageDir = fileURLToPath(new URL('../storage/group-timers/', import.meta.url));
const activeTimers = new Map();
const MAX_TIMEOUT = 2 ** 31 - 1;

function timerKey(sessionKey, groupId) {
    return `${sessionKey}:${groupId}`;
}

function fileName(sessionKey, groupId) {
    return Buffer.from(`${sessionKey}|${groupId}`).toString('base64url') + '.json';
}

async function saveTimer(timer) {
    await mkdir(storageDir, { recursive: true });
    const path = join(storageDir, fileName(timer.sessionKey, timer.groupId));
    const temp = `${path}.tmp`;
    await writeFile(temp, JSON.stringify(timer, null, 2), 'utf8');
    await rename(temp, path);
    return path;
}

async function removeTimer(timer) {
    const key = timerKey(timer.sessionKey, timer.groupId);
    const running = activeTimers.get(key);
    if (running) clearTimeout(running);
    activeTimers.delete(key);

    await unlink(join(storageDir, fileName(timer.sessionKey, timer.groupId))).catch(error => {
        if (error.code !== 'ENOENT') throw error;
    });
}

function scheduleTimer(sock, timer) {
    const key = timerKey(timer.sessionKey, timer.groupId);
    const previous = activeTimers.get(key);
    if (previous) clearTimeout(previous);

    const remaining = timer.dueAt - Date.now();

    if (remaining <= 0) {
        const handle = setTimeout(async () => {
            try {
                await sock.groupSettingUpdate(
                    timer.groupId,
                    timer.action === 'close' ? 'announcement' : 'not_announcement'
                );
                await removeTimer(timer);
                console.log(`[LAG BOT] Temporizador ejecutado: ${timer.groupId}`);
            } catch (error) {
                console.error('[LAG BOT] Error ejecutando temporizador:', error);
                scheduleTimer(sock, { ...timer, dueAt: Date.now() + 60_000 });
            }
        }, 1000);
        activeTimers.set(key, handle);
        return;
    }

    const handle = setTimeout(async () => {
        activeTimers.delete(key);
        if (timer.dueAt > Date.now()) {
            scheduleTimer(sock, timer);
            return;
        }

        try {
            await sock.groupSettingUpdate(
                timer.groupId,
                timer.action === 'close' ? 'announcement' : 'not_announcement'
            );
            await removeTimer(timer);
            console.log(`[LAG BOT] Temporizador ejecutado: ${timer.groupId}`);
        } catch (error) {
            console.error('[LAG BOT] Error ejecutando temporizador:', error);
            scheduleTimer(sock, { ...timer, dueAt: Date.now() + 60_000 });
        }
    }, Math.min(remaining, MAX_TIMEOUT));

    activeTimers.set(key, handle);
}

export async function saveGroupTimer(sock, timer) {
    const completeTimer = {
        ...timer,
        createdAt: Date.now(),
    };

    await saveTimer(completeTimer);
    scheduleTimer(sock, completeTimer);
    return completeTimer;
}

export async function cancelGroupTimer(sessionKey, groupId) {
    const timer = { sessionKey, groupId };
    await removeTimer(timer);
}

export async function restoreGroupTimers(sock, sessionKey) {
    await mkdir(storageDir, { recursive: true });
    const files = await readdir(storageDir);

    for (const file of files) {
        if (!file.endsWith('.json')) continue;

        const path = join(storageDir, file);

        try {
            const timer = JSON.parse(await readFile(path, 'utf8'));
            if (timer.sessionKey !== sessionKey) continue;

            if (!timer.groupId || !['open', 'close'].includes(timer.action)) {
                await unlink(path).catch(() => {});
                continue;
            }

            scheduleTimer(sock, timer);
        } catch (error) {
            console.error(`[LAG BOT] No se pudo restaurar ${file}:`, error);
        }
    }

    console.log(`[LAG BOT] Temporizadores restaurados para ${sessionKey}`);
}
