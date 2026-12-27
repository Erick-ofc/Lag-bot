import qrcode from 'qrcode-terminal';
import readlineSync from 'readline-sync';
import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { loadBotConfig } from './sessionConfig.js';
import { getCommandStats, loadCommandStats } from './handler.js';
import { connectSession, isSessionRegistered } from '../lib/conexion.js';

function showBanner() {
    const stats = getCommandStats();
    console.log('');
    console.log('╔════════════════════════════════════════════╗');
    console.log('║                                            ║');
    console.log('║                 LAG BOT                    ║');
    console.log('║             LOCOS Y ASOCIADOS              ║');
    console.log('║                                            ║');
    console.log('╚════════════════════════════════════════════╝');
    console.log('《✿》 Sistema principal iniciado');
    console.log(`《✿》 Comandos correctos : ${stats.success}`);
    console.log(`《✿》 Comandos con error : ${stats.errors}`);
    console.log('《✿》 Administrador: consola Pterodactyl');
    console.log('');
}

function ask(question) {
    return readlineSync.question(question).trim();
}

function normalizePhone(value) {
    let phone = String(value || '').replace(/\D/g, '').replace(/^00/, '');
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
    console.log('╭────────────────────────────────────────────╮');
    console.log('│           VINCULACIÓN DE WHATSAPP          │');
    console.log('╰────────────────────────────────────────────╯');
    console.log('');
    console.log('《1》 Escanear código QR');
    console.log('《2》 Vincular con código de 8 dígitos');
    console.log('');
    console.log('《✿》 También puedes escribir directamente tu número con código de país.');
    console.log('');

    while (true) {
        const answer = ask('《LAG BOT》 Selecciona una opción: ');
        if (answer === '1') return { mode: 'qr' };

        const combined = answer.match(/^2[\s,:;-]+(.+)$/);
        if (combined) {
            const phoneNumber = normalizePhone(combined[1]);
            if (isPhoneNumber(phoneNumber)) return { mode: 'code', phoneNumber };
            console.log('《✧》 Número no válido. Incluye el código de país.');
            continue;
        }

        if (answer === '2') {
            while (true) {
                const rawPhone = ask('《✿》 Número con código de país: ');
                const phoneNumber = normalizePhone(rawPhone);
                if (isPhoneNumber(phoneNumber)) return { mode: 'code', phoneNumber };
                console.log('《✧》 Número no válido. Inténtalo otra vez.');
            }
        }

        const phoneNumber = normalizePhone(answer);
        if (isPhoneNumber(phoneNumber)) {
            console.log('《✿》 Número detectado. Se usará el código de vinculación.');
            return { mode: 'code', phoneNumber };
        }

        console.log('《✧》 Escribe 1, 2 o introduce directamente el número.');
    }
}

await loadCommandStats();
showBanner();

const restartNoticePath = path.join(process.cwd(), 'storage', '.lagbot-restart-notice.json');
let restartNotice = null;
try {
    restartNotice = JSON.parse(await readFile(restartNoticePath, 'utf8'));
} catch (error) {
    if (error.code !== 'ENOENT') {
        console.error('[LAG BOT] No se pudo leer el aviso de reinicio pendiente:', error);
    }
}

let principalSession = null;

try {
    const config = await loadBotConfig('principal');
    const registered = await isSessionRegistered('Principal');
    const pairing = registered ? null : selectPairing();

    principalSession = await connectSession({
        tipo: 'Principal',
        sessionId: null,
        config,
        pairing,
        onStatus(update) {
            if (update.status === 'qr') {
                console.log('《✿》 Escanea el QR desde WhatsApp > Dispositivos vinculados:');
                qrcode.generate(update.qr, { small: true });
            } else if (update.status === 'pairing-code') {
                console.log('');
                console.log('╭────────────────────────────────────────────╮');
                console.log('│             CÓDIGO DE VINCULACIÓN          │');
                console.log('╰────────────────────────────────────────────╯');
                console.log(`《✿》 ${String(update.code).match(/.{1,4}/g)?.join('-') || update.code}`);
                console.log('《✿》 WhatsApp > Dispositivos vinculados > Vincular con número.');
            } else if (update.status === 'pairing-error') {
                console.error('《✧》 Error solicitando el código:', update.error?.message || update.error);
            } else if (update.status === 'open') {
                console.log('');
                console.log('《✿》 CONEXIÓN ESTABLECIDA');
                console.log(`《✿》 Bot: ${config.nombre}`);
                console.log(`《✿》 Número: ${update.user?.id || 'No disponible'}`);
                console.log('《✿》 LAG BOT está en línea.');
                console.log('');

                if (restartNotice?.chatId && (update.sock || principalSession?.sock)) {
                    const readyText = `『✰』${config.nombre || 'Bot'} ya estoy funcionando y operando de nuevo correctamente  ദ്ദി（• ˕ •マ.ᐟ`;
                    (update.sock || principalSession.sock).sendMessage(restartNotice.chatId, { text: readyText })
                        .then(() => unlink(restartNoticePath))
                        .catch(error => console.error('[LAG BOT] No se pudo enviar el aviso de regreso:', error));
                }
            } else if (update.status === 'logged-out') {
                console.error('《✧》 WhatsApp cerró la sesión. Debes volver a vincularla.');
            } else if (update.status === 'closed') {
                console.error('《✧》 Conexión cerrada. Código:', update.statusCode ?? 'desconocido');
                console.error('《✧》 Motivo:', update.error || 'No se recibió detalle');
            }
        },
    });
} catch (error) {
    console.error('[LAG BOT] No se pudo iniciar:', error);
    process.exitCode = 1;
}
