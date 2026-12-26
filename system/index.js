import makeWASocket, {
    DisconnectReason,
    useMultiFileAuthState,
} from 'baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import config from '../config.js';
import handler, { getCommandStats } from './handler.js';
import loadPlugins from '../lib/pluginLoader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const sessionPath = join(__dirname, '..', 'storage', 'sesiones');
const logger = pino({ level: 'silent' });

let reconnecting = false;
let selectedMethod = null;

function showBanner() {
    const stats = getCommandStats();
    console.log('');
    console.log('© LOCOS Y ASOCIADOS - LAG SYSTEM');
    console.log('DESARROLLADO POR LOCOS STUDIOS 2026');
    console.log(`『Comandos sin error』 『${stats.success}』`);
    console.log(`『Comandos con error』 『${stats.errors}』`);
    console.log('');
}

async function askMethod() {
    if (!stdin.isTTY || !stdout.isTTY) {
        throw new Error('Selecciona el método desde una terminal interactiva (QR o código).');
    }

    const rl = createInterface({ input: stdin, output: stdout });
    try {
        console.log('✿ Elige tu método de vinculación');
        console.log('『1』 Código QR');
        console.log('『2』 Código de 8 caracteres');
        const answer = (await rl.question('» Opción: ')).trim();
        if (answer !== '1' && answer !== '2') {
            console.log('《✧》Opción no válida. Inténtalo nuevamente.');
            return askMethod();
        }
        return answer === '1' ? 'qr' : 'code';
    } finally {
        rl.close();
    }
}

async function askPhoneNumber() {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
        const answer = (await rl.question('✐ Escribe tu número para vincular, ejemplo: 549XXXXXXXXXX\n» Número: ')).trim();
        const number = answer.replace(/[^\d]/g, '');
        if (!/^\d{8,15}$/.test(number)) {
            console.log('《✧》Número inválido. Incluye el código de país y usa solo números.');
            return askPhoneNumber();
        }
        return number;
    } finally {
        rl.close();
    }
}

function formatPairingCode(value) {
    const clean = String(value).replace(/[^a-z\d]/gi, '').toUpperCase();
    return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : String(value);
}

async function startBot() {
    await mkdir(sessionPath, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    const plugins = await loadPlugins();

    if (!state.creds.registered) {
        selectedMethod = await askMethod();
    }

    const sock = makeWASocket({
        auth: state,
        logger,
        printQRInTerminal: false,
        browser: [config.nombre, 'Chrome', config.version],
        markOnlineOnConnect: false,
        syncFullHistory: false,
    });

    let pairingRequested = false;
    let reconnectScheduled = false;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
        if (qr && !state.creds.registered) {
            if (selectedMethod === 'qr') {
                console.log('');
                console.log('《✧》Escanea este código QR desde Dispositivos vinculados:');
                qrcode.generate(qr, { small: true });
            } else if (selectedMethod === 'code' && !pairingRequested) {
                pairingRequested = true;
                try {
                    const phoneNumber = await askPhoneNumber();
                    console.log('');
                    console.log('(⁠◠⁠ᴥ⁠◕⁠ʋ⁠) Vamos a vincular con el código clásico de 8 caracteres. Espera mientras lo solicitamos.');
                    console.log('');
                    console.log('❏ Pasos para vincular:');
                    console.log('《✧》Abre WhatsApp en tu teléfono.');
                    console.log('» Ve a Ajustes o Configuración.');
                    console.log('» Entra en Dispositivos vinculados.');
                    console.log('» Pulsa Vincular un dispositivo.');
                    console.log('» Selecciona Vincular con número de teléfono.');
                    console.log('» Introduce el código y confirma.');
                    console.log('');
                    console.log('《✿》Cuando aparezca el código, introdúcelo en tu teléfono. Hazlo dentro de los próximos 60 segundos.');
                    const code = await sock.requestPairingCode(phoneNumber);
                    console.log('');
                    console.log('╭──┈ Tu código es:');
                    console.log(`│ ✐ ${formatPairingCode(code)}`);
                    console.log('╰───────────────');
                    console.log('');
                } catch (error) {
                    console.error('[LAG BOT] No se pudo solicitar el código:', error?.message || error);
                    sock.end(error);
                }
            }
        }

        if (connection === 'open') {
            reconnecting = false;
            selectedMethod = null;
            const userNumber = sock.user?.id?.split(':')[0]?.split('@')[0] || 'No disponible';
            console.log('');
            console.log(`✐ Vinculado al número: ${userNumber}`);
            console.log(`《✿》${config.nombre} conectado correctamente.`);
            console.log('');
        }

        if (connection === 'close' && !reconnectScheduled) {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            console.log('[LAG BOT] Conexión cerrada.', shouldReconnect ? 'Reconectando...' : 'Sesión cerrada.');
            if (shouldReconnect) {
                reconnectScheduled = true;
                reconnecting = true;
                setTimeout(() => {
                    startBot().catch(error => console.error('[LAG BOT] Error al reconectar:', error));
                }, 1500);
            } else {
                console.log('[LAG BOT] Sesión cerrada desde WhatsApp. Revisa la carpeta de sesión antes de volver a vincular.');
            }
        }
    });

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
}

showBanner();
startBot().catch(error => {
    console.error('[LAG BOT] No se pudo iniciar:', error);
    process.exitCode = 1;
});
