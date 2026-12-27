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
        const redeemCommand = `.codepremium ${result.token}`;
        const text = [
            '《✿》 TOKEN PREMIUM GENERADO',
            '',
            `『✧』Token: ${result.token}`,
            `『✧』Duración: ${days} días desde que se vincule`,
            '『✧』Uso único: sí',
            '',
            '《❀》 ¿CÓMO RECLAMARLO?',
            '1. Abre el chat del bot.',
            '2. Envía el comando de abajo para canjear tu token.',
            '3. Sigue los pasos para vincular tu WhatsApp.',
            '',
            `『✿』Comando: ${redeemCommand}`,
            '『✧』Si el bot no detecta tu número, agrega / y tu número al final.',
            'Ejemplo: .codepremium TOKEN / 549xxxxxxxx',
        ].join('\\n');

        await conn.sendMessage(chatId, {
            interactive: {
                body: text,
                footer: 'LAG BOT · Sistema Premium',
                nativeFlow: {
                    buttons: [{
                        type: 'cta_copy',
                        text: '🌴 Copiar comando',
                        code: redeemCommand,
                    }],
                },
            },
        }, { quoted: msg });
    } catch (error) {
        await conn.sendMessage(chatId, { text: `《✧》${error.message}` }, { quoted: msg });
    }
};

handler.command = ['addtoken'];
handler.tags = ['owner'];
handler.help = ['addtoken <días>'];
handler.description = 'Genera un token premium corto y muestra cómo canjearlo';
export default handler;
