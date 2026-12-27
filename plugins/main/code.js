import { startSubbotSession } from '../../lib/sub.js';
import { sendPairingCode, waitForPairingCode } from '../../system/pairing.js';

const handler = async (msg, { conn, args, senderNumber, senderJid }) => {
    const chatId = msg.key.remoteJid;
    const supplied = String(args[0] || '').replace(/\\D/g, '');
    const detected = String(senderNumber || (String(senderJid || '').endsWith('@s.whatsapp.net') ? senderJid.split('@')[0] : '')).replace(/\\D/g, '');
    const phoneNumber = supplied || detected;

    if (!phoneNumber) {
        return conn.sendMessage(chatId, {
            text: '《✧》No pude obtener tu número. Escribe tu número en .code, ejemplo: .code 549xxxx',
        }, { quoted: msg });
    }
    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
        return conn.sendMessage(chatId, { text: '《✧》Número no válido. Usa el código de país seguido de los dígitos, sin + ni espacios.' }, { quoted: msg });
    }

    try {
        const code = await waitForPairingCode(onStatus => startSubbotSession({
            sessionId: phoneNumber,
            pairing: { mode: 'code', phoneNumber },
            onStatus,
        }));
        await sendPairingCode(conn, chatId, code, msg, 'SUB-BOTS');
    } catch (error) {
        await conn.sendMessage(chatId, { text: `《✧》No se pudo iniciar la vinculación: ${error.message}` }, { quoted: msg });
    }
};

handler.command = ['code'];
handler.tags = ['main'];
handler.help = ['code', 'code 549xxxx'];
handler.description = 'Vincula un Sub-bot con código de ocho dígitos';
export default handler;
