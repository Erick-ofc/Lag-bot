const handler = async (msg, { conn, isBotOwner, config }) => {
    const chatId = msg.key.remoteJid;

    if (!isBotOwner || config.tipo !== 'Principal') {
        return conn.sendMessage(chatId, {
            text: '《✧》 Solo el propietario principal puede reiniciar LAG BOT.'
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
