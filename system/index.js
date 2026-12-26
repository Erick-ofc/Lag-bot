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
async function ask(question) {
    const rl = createInterface({ input: stdin, output: stdout });
    try { return (await rl.question(question)).trim(); }
    finally { rl.close(); }
}
async function selectPairing() {
    const configuredMode = String(process.env.LAG_PAIRING_MODE || '').toLowerCase();
    if (configuredMode === 'qr') return { mode: 'qr' };
    if (configuredMode === 'code') {
        const phoneNumber = String(process.env.LAG_PHONE_NUMBER || '').replace(/\D/g, '');
        if (/^\d{8,15}$/.test(phoneNumber)) return { mode: 'code', phoneNumber };
        throw new Error('Configura LAG_PHONE_NUMBER con código de país y LAG_PAIRING_MODE=code.');
    }
    if (!stdin.isTTY || !stdout.isTTY) {
        throw new Error('En servidor configura LAG_PAIRING_MODE=qr o code y, para code, LAG_PHONE_NUMBER.');
    }
    while (true) {
        const answer = await ask('Vinculación: [1] QR  [2] Código de 8 caracteres: ');
        if (answer === '1') return { mode: 'qr' };
        if (answer === '2') {
            const phoneNumber = (await ask('Número con código de país (solo números): ')).replace(/\D/g, '');
            if (/^\\d{8,15}$/.test(phoneNumber)) return { mode: 'code', phoneNumber };
            console.log('《✧》Número no válido. Inténtalo otra vez.');
        } else console.log('《✧》Elige 1 o 2.');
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
}
