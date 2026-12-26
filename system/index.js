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
import handler, { getCommandStats, loadCommandStats } from './handler.js';
import loadPlugins from '../lib/pluginLoader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const sessionPath = join(__dirname, '..', 'storage', 'sesiones');
const logger = pino({ level: 'silent' });

let selectedMethod = null;

function showBanner() {
    const stats = getCommandStats();
    const art = [
        '        .-================================-.        ',
        '      .+*#%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%#*+.      ',
        '    :*#%%%%%%%@@@@@@@@@@@@@@@@@@@@%%%%%%%%#*:    ',
        '   =#%%%%%@@@@@@%%%%%%%%%%%%%%%%@@@@@@%%%%%#=   ',
        '  :#%%%@@@@@@@%%%%%%########%%%%%%@@@@@@@%%%#:  ',
        '  +#%%@@@@@@%%%%################%%%%@@@@@@%%#+  ',
        '  +#%%@@@@%%%%####################%%%%@@@@%%#+  ',
        '  :#%%%@@@%%%%######################%%%%@@@%%%#: ',
        '   =#%%%%%%%########################%%%%%%%#=   ',
        '    :*#%%%%%%######################%%%%%%#*:    ',
        '      .+*#%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%#*+.      ',
        '        `-================================-`        '
    ];
    console.log('');
    for (const line of art) console.log(line);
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
        while (true) {
            const answer = (await rl.question('» Opción: ')).trim();
            if (answer === '1' || answer === '2') return answer === '1' ? 'qr' : 'code';
            console.log('《✧》Opción no válida. Inténtalo nuevamente.');
        }
    } finally {
        rl.close();
    }
}

async function askPhoneNumber() {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
        while (true) {
            const answer = (await rl.question('ദ്ദി（• ˕ •マ.ᐟ Escribe tu número para vincular, ejemplo: 549XXXXXXXXXX\n» Número: ')).trim();
            const number = answer.replace(/[^\d]/g, '');
            if (/^\d{8,15}$/.test(number)) return number;
            console.log('《✧》Número inválido. Incluye el código de país y usa solo números.');
        }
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

    if (!state.creds.registered) selectedMethod = await askMethod();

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
    let pairingTimer = null;
    let requestedPhoneNumber = null;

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
                    requestedPhoneNumber = await askPhoneNumber();
                    console.log('');
                    console.log('\x1b[32m(⁠◠⁠ᴥ⁠◕⁠ʋ⁠) Vamos a vincular con el código clásico de 8 caracteres. Espera mientras lo solicitamos.\x1b[0m');
                    console.log('');
                    console.log('\x1b[34m❏ Pasos para vincular:\x1b[0m');
                    console.log('\x1b[34m《✧》Abre WhatsApp en tu teléfono.\x1b[0m');
                    console.log('\x1b[34m» Ve a Ajustes o Configuración.\x1b[0m');
                    console.log('\x1b[34m» Entra en Dispositivos vinculados.\x1b[0m');
                    console.log('\x1b[34m» Pulsa Vincular un dispositivo.\x1b[0m');
                    console.log('\x1b[34m» Selecciona Vincular con número de teléfono.\x1b[0m');
                    console.log('\x1b[34m» Introduce el código y confirma.\x1b[0m');
                    console.log('');
                    console.log('《✿》Tienes 60 segundos para introducir el código.');
                    const code = await sock.requestPairingCode(requestedPhoneNumber);
                    console.log('');
                    console.log('╭──┈ Tu código es:');
                    console.log(`│ ദ്ദി（• ˕ •マ.ᐟ ${formatPairingCode(code)}`);
                    console.log('╰───────────────');
                    console.log('');
                    pairingTimer = setTimeout(() => {
                        if (!state.creds.registered) {
                            console.log('《✧》El tiempo de vinculación terminó. Se solicitará un nuevo código.');
                            sock.end(new Error('Pairing code expired'));
                        }
                    }, 60_000);
                } catch (error) {
                    console.error('[LAG BOT] No se pudo solicitar el código:', error?.message || error);
                    sock.end(error);
                }
            }
        }

        if (connection === 'open') {
            if (pairingTimer) clearTimeout(pairingTimer);
            selectedMethod = null;
            const userNumber = requestedPhoneNumber || sock.user?.id?.split(':')[0]?.split('@')[0] || 'No disponible';
            console.log('');
            console.log(`ദ്ദി（• ˕ •マ.ᐟ Vinculado al número: ${userNumber}`);
            console.log(`《✿》${config.nombre} conectado correctamente.`);
            console.log('');
        }

        if (connection === 'close' && !reconnectScheduled) {
            if (pairingTimer) clearTimeout(pairingTimer);
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            console.log('[LAG BOT] Conexión cerrada.', shouldReconnect ? 'Reconectando...' : 'Sesión cerrada.');
            if (shouldReconnect) {
                reconnectScheduled = true;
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

await loadCommandStats();
showBanner();
startBot().catch(error => {
    console.error('[LAG BOT] No se pudo iniciar:', error);
    process.exitCode = 1;
});
