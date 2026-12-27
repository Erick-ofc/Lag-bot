import { startPremiumSession, releasePremiumToken } from '../../lib/prem.js';
import { sendPairingCode, waitForPairingCode } from '../../system/pairing.js';

const handler = async (msg, { conn, args, senderNumber, senderJid }) => {
    const chatId = msg.key.remoteJid;
    const token = String(args[0] || '').trim();
    const phoneNumber = String(senderNumber || (String(senderJid || '').endsWith('@s.whatsapp.net') ? senderJid.split('@')[0] : '')).replace(/\D/g, '');
    if (!token) return conn.sendMessage(chatId, { text: '《✧》Usa .codepremium <token>.' }, { quoted: msg });
    if (!phoneNumber || phoneNumber.length < 8 || phoneNumber.length > 15) {
        return conn.sendMessage(chatId, { text: '《✧》No pude obtener tu número. Contacta a un Owner para revisar tu vinculación.' }, { quoted: msg });
    }
    try {
        const code = await waitForPairingCode(onStatus => startPremiumSession({
            sessionId: phoneNumber,
            token,
            pairing: { mode: 'code', phoneNumber },
            onStatus,
        }));
        await sendPairingCode(conn, chatId, code, msg, 'PREMIUM');
    } catch (error) {
        await releasePremiumToken(token, phoneNumber);
        await conn.sendMessage(chatId, { text: \`《✧》No se pudo iniciar la vinculación premium: \${error.message}\` }, { quoted: msg });
    }
};

handler.command = ['codepremium'];
handler.tags = ['main'];
handler.help = ['codepremium <token>'];
handler.description = 'Canjea un token y vincula un bot premium';
export default handler;
