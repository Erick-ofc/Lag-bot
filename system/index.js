import qrcode from 'qrcode-terminal';
import readlineSync from 'readline-sync';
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

function ask(question) {
    return readlineSync.question(question).trim();
}

function normalizePhone(value) {
    let phone = String(value || '').replace(/\D/g, '').replace(/^00/, '');
    // En Argentina, WhatsApp usa 549 para números móviles.
    if (phone.startsWith('54') && !phone.startsWith('549')) {
        const national = phone.slice(2);
        if (national.length >= 10 && national.length <= 11) phone = '549' + national;
    }
    return phone;
}

function isPhoneNumber(value) {
    return /^\d{8,15}$/.test(value);
}

function selectPairing() {
    console.log('《✿》Selecciona el método de vinculación:');
    console.log('');
    console.log('[1] Escanear código QR');
    console.log('[2] Vincular mediante código');
    console.log('');
    console.log('También puedes escribir directamente el número con código de país.');
    console.log('');

    while (true) {
        const answer = ask('Selecciona una opción (1 o 2):');
        if (answer === '1') return { mode: 'qr' };

        const combined = answer.match(/^2[\s,:;-]+(.+)$/);
        if (combined) {
            const phoneNumber = normalizePhone(combined[1]);
            if (isPhoneNumber(phoneNumber)) return { mode: 'code', phoneNumber };
            console.log('《✧》Número no válido. Incluye el código de país.');
            continue;
        }

        if (answer === '2') {
            while (true) {
                const rawPhone = ask('Número con código de país (puedes incluir +):');
                const phoneNumber = normalizePhone(rawPhone);
                if (isPhoneNumber(phoneNumber)) return { mode: 'code', phoneNumber };
                console.log('《✧》Número no válido. Inténtalo otra vez.');
            }
        }

        const phoneNumber = normalizePhone(answer);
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
    const pairing = registered ? null : selectPairing();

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
                console.log(String(update.code).match(/.{1,4}/g)?.join('-') || update.code);
                console.log('《✿》Escríbelo en WhatsApp > Dispositivos vinculados > Vincular con número.');
            } else if (update.status === 'pairing-error') {
                console.error('[LAG BOT] Error solicitando código:', update.error?.message || update.error);
            } else if (update.status === 'open') {
                console.log(`《✿》${config.nombre} conectado correctamente.`);
                console.log(`Número vinculado: ${update.user?.id || 'No disponible'}`);
            } else if (update.status === 'logged-out') {
                console.error('[LAG BOT] WhatsApp cerró la sesión. Vuelve a vincularla.');
            } else if (update.status === 'closed') {
                console.error('[LAG BOT] Conexión cerrada. Código:', update.statusCode ?? 'desconocido');
                console.error('[LAG BOT] Motivo:', update.error || 'No se recibió detalle');
            }
        },
    });
} catch (error) {
    console.error('[LAG BOT] No se pudo iniciar:', error);
    process.exitCode = 1;
}
