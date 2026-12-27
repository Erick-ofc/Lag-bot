const handler = async (msg, { conn, isOwner }) => {
    const chatId = msg.key.remoteJid;

    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es solo para owners.\\n> Usa *.menu* si quieres ver los comandos que sí puedes usar'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: [
            '《✿》 Reinicio solicitado.',
            '《✿》 LAG BOT volverá a iniciar automáticamente en unos segundos.'
        ].join('\\n')
    }, { quoted: msg });

    // El proceso supervisor interpreta el código 75 como una solicitud de reinicio.
    setTimeout(() => process.exit(75), 1000);
};

handler.command = ['restart', 'reiniciar'];
handler.tags = ['owner'];
handler.help = ['restart'];
handler.description = 'Reinicia LAG BOT automáticamente sin intervención manual';

export default handler;
