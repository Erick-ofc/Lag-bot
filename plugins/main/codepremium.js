import { startPremiumSession, releasePremiumToken } from '../../lib/prem.js';
import { sendPairingCode, waitForPairingCode } from '../../system/pairing.js';

const handler = async (msg, { conn, args, senderNumber, senderJid }) => {
    const chatId = msg.key.remoteJid;
    const token = String(args[0] || '').trim();
    // Sintaxis opcional: .codepremium TOKEN / NUMERO
    const suppliedNumber = String(args[2] || '').replace(/\D/g, '');
    const detectedNumber = String(
        senderNumber
        || (String(senderJid || '').endsWith('@s.whatsapp.net') ? senderJid.split('@')[0] : '')
    ).replace(/\D/g, '');
    const phoneNumber = detectedNumber || suppliedNumber;

    if (!token) {
        return conn.sendMessage(chatId, {
            text: '《✧》Usa .codepremium <TOKEN> o .codepremium <TOKEN> / <NUMERO>.',
        }, { quoted: msg });
    }

    if (!phoneNumber) {
        return conn.sendMessage(chatId, {
            text: [
                '《✧》No pude obtener tu número.',
                'Escribe el comando con el token, una barra y tu número:',
                '.codepremium <TOKEN> / <NUMERO>',
                'Ejemplo: .codepremium LAG-ABC123 / 549xxxx',
            ].join('\n'),
        }, { quoted: msg });
    }

    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
        return conn.sendMessage(chatId, {
            text: '《✧》Número no válido. Usa el código de país seguido de los dígitos, sin + ni espacios.',
        }, { quoted: msg });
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
        await conn.sendMessage(chatId, {
            text: \`《✧》No se pudo iniciar la vinculación premium: \${error.message}\`,
        }, { quoted: msg });
    }
};

handler.command = ['codepremium'];
handler.tags = ['main'];
handler.help = ['codepremium <token>', 'codepremium <token> / <número>'];
handler.description = 'Canjea un token y vincula un bot premium';
export default handler;
