import qrcode from 'qrcode-terminal';
import readlineSync from 'readline-sync';
import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { loadBotConfig } from './sessionConfig.js';
import { getCommandStats, loadCommandStats } from './handler.js';
import { connectSession, isSessionRegistered } from '../lib/conexion.js';
import { listMainSessions, startMainSession } from '../lib/main.js';
import { listSubbotSessions, startSubbotSession } from '../lib/sub.js';
import { restorePremiumSessions } from '../lib/prem.js';

function showBanner() {
    const stats = getCommandStats();
    console.log('');
    console.log('🐾  LAG BOT  |  LOCOS Y ASOCIADOS');
    console.log('────────────────────────────────────');
    console.log('🚀  Sistema principal iniciado');
    console.log(`✅  Comandos correctos: ${stats.success}`);
    console.log(`⚠️  Comandos con errores: ${stats.errors}`);
    console.log('🖥️  Panel: Pterodactyl');
    console.log('────────────────────────────────────');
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
    console.log('📱  VINCULACIÓN DE WHATSAPP');
    console.log('1. Escanear código QR');
    console.log('2. Vincular con código de 8 dígitos');
    console.log('');
    console.log('💡 También puedes escribir directamente tu número con código de país.');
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
                console.log('✅  CONEXIÓN ESTABLECIDA');
                console.log(`🤖  Bot: ${config.nombre}`);
                console.log(`📱  Número: ${update.user?.id || 'No disponible'}`);
                console.log('🐾  El bot está en línea y listo.');
                console.log('');

                if (restartNotice?.chatId && (update.sock || principalSession?.sock)) {
                    const readyText = `『✰』${config.nombre || 'Bot'} ya esta funcionando y operando nuevamente ദ്ദി（• ˕ •マ.ᐟ`;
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


async function restoreLinkedSessions() {
    console.log('');
    console.log('《✿》 Restaurando bots vinculados guardados...');

    const groups = [
        {
            label: 'Main',
            list: listMainSessions,
            registeredType: 'Main',
            start: startMainSession,
        },
        {
            label: 'Sub',
            list: listSubbotSessions,
            registeredType: 'Sub',
            start: startSubbotSession,
        },
    ];

    for (const group of groups) {
        let ids = [];
        try {
            ids = await group.list();
        } catch (error) {
            console.error(`[LAG BOT] No se pudieron listar sesiones ${group.label}:`, error);
            continue;
        }

        for (const sessionId of ids) {
            try {
                if (!(await isSessionRegistered(group.registeredType, sessionId))) {
                    console.log(`《✧》 ${group.label} ${sessionId}: sin credenciales registradas; se omite.`);
                    continue;
                }
                await group.start({
                    sessionId,
                    onStatus(update) {
                        if (update.status === 'open') {
                            console.log(`《✿》 ${group.label} ${sessionId} volvió a conectarse.`);
                        } else if (update.status === 'logged-out') {
                            console.error(`《✧》 ${group.label} ${sessionId}: WhatsApp cerró la sesión; requiere volver a vincularse.`);
                        } else if (update.status === 'closed') {
                            console.error(`《✧》 ${group.label} ${sessionId}: conexión cerrada (${update.statusCode ?? 'sin código'}).`);
                        }
                    },
                });
                console.log(`《✿》 Conexión de ${group.label} ${sessionId} iniciada.`);
            } catch (error) {
                console.error(`[LAG BOT] No se pudo restaurar ${group.label} ${sessionId}:`, error);
            }
        }
    }

    try {
        const premiumIds = await restorePremiumSessions({
            onStatus(update) {
                if (update.status === 'open') {
                    console.log(`《✿》 Premium ${update.sessionId} volvió a conectarse.`);
                } else if (update.status === 'logged-out') {
                    console.error(`《✧》 Premium ${update.sessionId}: WhatsApp cerró la sesión; requiere volver a vincularse.`);
                } else if (update.status === 'closed') {
                    console.error(`《✧》 Premium ${update.sessionId}: conexión cerrada (${update.statusCode ?? 'sin código'}).`);
                }
            },
        });
        console.log(`《✿》 Sesiones Premium restauradas: ${premiumIds.length}.`);
    } catch (error) {
        console.error('[LAG BOT] No se pudieron restaurar las sesiones Premium:', error);
    }
}

await restoreLinkedSessions();
