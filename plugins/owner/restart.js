const handler = async (msg, { conn, isOwner, config }) => {
    const chatId = msg.key.remoteJid;

    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es solo para owners.\\n> Usa *.menu* si quieres ver los comandos que sí puedes usar'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: [
            '《✿》 Reinicio solicitado.',
            '《✿》 El proceso se cerrará para que Pterodactyl lo inicie nuevamente.'
        ].join('\n')
    }, { quoted: msg });

    setTimeout(() => process.exit(1), 1000);
};

handler.command = ['restart', 'reiniciar'];
handler.tags = ['owner'];
handler.help = ['restart'];
handler.description = 'Reinicia el proceso principal de LAG BOT';

export default handler;
