import { createPremiumToken } from '../../lib/prem.js';

const handler = async (msg, { conn, args, isOwner }) => {
    const chatId = msg.key.remoteJid;
    if (!isOwner) return conn.sendMessage(chatId, { text: '《✧》Este comando es exclusivo para Owners.' }, { quoted: msg });
    const days = Number(args[0]);
    if (!Number.isSafeInteger(days) || days < 1 || days > 36500) {
        return conn.sendMessage(chatId, { text: '《✧》Usa .addtoken <días>. El plazo debe ser de 1 a 36500 días.' }, { quoted: msg });
    }
    try {
        const result = await createPremiumToken({ actorIsRootOwner: true, durationDays: days });
        await conn.sendMessage(chatId, {
            text: [
                '《✿》 TOKEN PREMIUM GENERADO',
                '',
                \`『✧』Token: \${result.token}\`,
                \`『✧』Duración: \${days} días desde que se vincule\`,
                '『✧』Uso único: sí',
            ].join('\n'),
        }, { quoted: msg });
    } catch (error) {
        await conn.sendMessage(chatId, { text: \`《✧》\${error.message}\` }, { quoted: msg });
    }
};

handler.command = ['addtoken'];
handler.tags = ['owner'];
handler.help = ['addtoken <días>'];
handler.description = 'Genera un token premium con duración definida';
export default handler;
