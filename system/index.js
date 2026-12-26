import makeWASocket, {
    DisconnectReason,
    useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import config from '../config.js';
import handler from './handler.js';
import loadPlugins from '../lib/pluginLoader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const sessionPath = join(__dirname, '..', 'storage', 'sesiones');

const logger = pino({ level: 'silent' });

async function startBot() {
    await mkdir(sessionPath, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    const plugins = await loadPlugins();

    const sock = makeWASocket({
        auth: state,
        logger,
        printQRInTerminal: true,
        browser: [config.nombre, 'Chrome', config.version],
        markOnlineOnConnect: false,
        syncFullHistory: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const message of messages) {
            try {
                await handler(sock, message, plugins);
            } catch (error) {
                console.error('[LAG BOT] Error procesando mensaje:', error);
            }
        }
    });

    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        if (connection === 'open') {
            console.log(`[LAG BOT] ${config.nombre} conectado correctamente.`);
        }

        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

            console.log('[LAG BOT] Conexión cerrada.', shouldReconnect ? 'Reconectando...' : 'Sesión cerrada.');

            if (shouldReconnect) {
                startBot().catch(error => console.error('[LAG BOT] Error al reconectar:', error));
            } else {
                console.log('[LAG BOT] La sesión fue cerrada. Elimina la sesión local solo si deseas vincular otra cuenta.');
            }
        }
    });
}

startBot().catch(error => {
    console.error('[LAG BOT] No se pudo iniciar:', error);
    process.exitCode = 1;
});
