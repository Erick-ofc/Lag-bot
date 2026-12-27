import { randomInt } from 'node:crypto';
import { requestSubbotPairingCode } from '../../lib/sub.js';
import { sendPairingCode } from '../../system/pairing.js';

const handler = async (msg, { conn, args, senderNumber, senderJid }) => {
    const chatId = msg.key.remoteJid;
    const supplied = String(args[0] || '').replace(/\D/g, '');
    const detected = String(senderNumber || (String(senderJid || '').endsWith('@s.whatsapp.net') ? senderJid.split('@')[0] : '')).replace(/\D/g, '');
    const phoneNumber = supplied || detected;

    if (!phoneNumber) {
        return conn.sendMessage(chatId, {
            text: '《✧》No pude obtener tu número escribe tu número en .code ejemplo .code 549xxxx',
        }, { quoted: msg });
    }
    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
        return conn.sendMessage(chatId, { text: '《✧》Número no válido. Usa el código de país seguido de los dígitos, sin + ni espacios.' }, { quoted: msg });
    }

    const requestId = `LOCO-S${randomInt(100, 1000)}`;
    let codeSent = false;
    let connected = false;
    let connectionFailed = false;
    let finalNoticeSent = false;

    const notifyConnected = async () => {
        if (!codeSent || !connected || finalNoticeSent) return;
        finalNoticeSent = true;
        await conn.sendMessage(chatId, {
            text: '《✿》 *SUB-BOT VINCULADO CORRECTAMENTE*\nLa conexión quedó abierta y el bot ya está listo.',
        }, { quoted: msg });
    };

    try {
        const code = await requestSubbotPairingCode({
            sessionId: phoneNumber,
            phoneNumber,
            onStatus: async update => {
                if (update.status === 'open') {
                    connected = true;
                    await notifyConnected();
                } else if (update.status === 'pairing-error') {
                    connectionFailed = true;
                    if (codeSent && !finalNoticeSent) {
                        finalNoticeSent = true;
                        await conn.sendMessage(chatId, {
                            text: '《✧》WhatsApp cerró la conexión antes de confirmar la vinculación. Si este intento creó una sesión temporal incompleta, se limpió; cualquier sesión previa se conservó. Ejecuta .code para reintentar.',
                        }, { quoted: msg });
                    }
                } else if (update.status === 'pairing-restarting') {
                    // La recuperación se realiza en segundo plano sin solicitar otro código si las credenciales ya fueron aceptadas.
                }
            },
        });

        await sendPairingCode(conn, chatId, code, msg, 'SUB-BOTS', requestId);
        codeSent = true;
        if (connectionFailed && !finalNoticeSent) {
            finalNoticeSent = true;
            await conn.sendMessage(chatId, {
                text: '《✧》WhatsApp cerró la conexión antes de confirmar la vinculación. Si este intento creó una sesión temporal incompleta, se limpió; cualquier sesión previa se conservó. Ejecuta .code para reintentar.',
            }, { quoted: msg });
        }
        await notifyConnected();
    } catch (error) {
        await conn.sendMessage(chatId, {
            text: `《✧》No se pudo iniciar la vinculación: ${error.message}`,
        }, { quoted: msg });
    }
};

handler.command = ['code'];
handler.tags = ['sockets'];
handler.help = ['code', 'code 549xxxx'];
handler.description = 'Vincula un Sub-bot con código de ocho dígitos';
export default handler;
