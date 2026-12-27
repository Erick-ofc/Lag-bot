import { startMainSession } from '../../lib/main.js';
import { sendPairingCode, waitForPairingCode } from '../../system/pairing.js';

const handler = async (msg, { conn, args, isOwner }) => {
    const chatId = msg.key.remoteJid;
    if (!isOwner) return conn.sendMessage(chatId, { text: '《✧》Este comando es exclusivo para Owners.' }, { quoted: msg });
    const phoneNumber = String(args[0] || '').replace(/\D/g, '');
    if (phoneNumber.length < 8 || phoneNumber.length > 15) {
        return conn.sendMessage(chatId, { text: '《✧》Usa .codemod <número>. Ejemplo: .codemod 549xxxx' }, { quoted: msg });
    }
    try {
        const code = await waitForPairingCode(onStatus => startMainSession({
            sessionId: phoneNumber,
            pairing: { mode: 'code', phoneNumber },
            onStatus,
        }));
        await sendPairingCode(conn, chatId, code, msg, 'MAIN');
    } catch (error) {
        await conn.sendMessage(chatId, { text: \`《✧》No se pudo iniciar la vinculación Main: \${error.message}\` }, { quoted: msg });
    }
};

handler.command = ['codemod'];
handler.tags = ['owner'];
handler.help = ['codemod <número>'];
handler.description = 'Vincula una sesión Main independiente';
export default handler;
