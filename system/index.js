import qrcode from 'qrcode-terminal';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { loadBotConfig } from './sessionConfig.js';
import { getCommandStats, loadCommandStats } from './handler.js';
import { connectSession, isSessionRegistered } from '../lib/conexion.js';

function showBanner() {
    const stats = getCommandStats();
    console.log('');
    console.log('╔══════════════════════════════════════╗');
    console.log('║               LAG BOT                ║');
    console.log('║          LOCOS Y ASOCIADOS            ║');
    console.log('╚══════════════════════════════════════╝');
    console.log(`《✿》Comandos correctos: ${stats.success}`);
    console.log(`《✿》Comandos con error: ${stats.errors}`);
    console.log('');
}

// Una sola interfaz durante toda la elección: permite recibir entradas
// desde la consola de Pterodactyl aunque stdin no sea un TTY.
const rl = createInterface({ input: stdin, output: stdout });
function ask(question) {
    return rl.question(question).then(answer => answer.trim());
}

function normalizePhone(value) {
    return String(value || '').replace(/\D/g, '');
}

function isPhoneNumber(value) {
    return /^\d{8,15}$/.test(value);
}

async function selectPairing() {
    console.log('《✿》Selecciona el método de vinculación:');
    console.log('');
    console.log('[1] Escanear código QR');
    console.log('[2] Vincular mediante código');
    console.log('');

    while (true) {
        const answer = await ask('Selecciona una opción (1 o 2):');
        const trimmed = answer.trim();

        if (trimmed === '1') return { mode: 'qr' };

        // Acepta también "2 549..." en una sola entrada o directamente
        // un número telefónico para elegir automáticamente el modo código.
        const combined = trimmed.match(/^2[\s,:;-]+(.+)$/);
        if (combined) {
            const phoneNumber = normalizePhone(combined[1]);
            if (isPhoneNumber(phoneNumber)) return { mode: 'code', phoneNumber };
            console.log('《✧》Número no válido. Incluye el código de país.');
            continue;
        }

        if (trimmed === '2') {
            while (true) {
                const rawPhone = await ask('Número con código de país (puedes incluir +):');
                const phoneNumber = normalizePhone(rawPhone);
                if (isPhoneNumber(phoneNumber)) return { mode: 'code', phoneNumber };
                console.log('《✧》Número no válido. Inténtalo otra vez.');
            }
        }

        const phoneNumber = normalizePhone(trimmed);
        if (isPhoneNumber(phoneNumber)) {
            console.log('《✿》Número detectado. Se usará la vinculación mediante código.');
            return { mode: 'code', phoneNumber };
        }

        console.log('《✧》Escribe 1 para QR, 2 para código o introduce directamente el número.');
    }
}

await loadCommandStats();
showBanner();

try {
    const config = await loadBotConfig('principal');
    const registered = await isSessionRegistered('Principal');
    const pairing = registered ? null : await selectPairing();

    await connectSession({
        tipo: 'Principal',
        sessionId: null,
        config,
        pairing,
        onStatus(update) {
            if (update.status === 'qr') {
                console.log('《✿》Escanea el QR desde Dispositivos vinculados:');
                qrcode.generate(update.qr, { small: true });
            } else if (update.status === 'pairing-code') {
                console.log('');
                console.log('《✿》Código de vinculación:');
                console.log(String(update.code).replace(/(.{4})/, '$1-'));
            } else if (update.status === 'pairing-error') {
                console.error('[LAG BOT] Error solicitando código:', update.error?.message || update.error);
            } else if (update.status === 'open') {
                console.log(`《✿》${config.nombre} conectado correctamente.`);
                console.log(`Número vinculado: ${update.user?.id || 'No disponible'}`);
            } else if (update.status === 'logged-out') {
                console.error('[LAG BOT] WhatsApp cerró la sesión. Vuelve a vincularla.');
            } else if (update.status === 'closed') {
                console.log('[LAG BOT] Conexión cerrada; se intentará reconectar.');
            }
        },
    });
} catch (error) {
    console.error('[LAG BOT] No se pudo iniciar:', error);
    process.exitCode = 1;
} finally {
    rl.close();
}
