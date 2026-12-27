const handler = async (msg, { conn }) => {
    const chatId = msg.key.remoteJid;

    // Estimación del tiempo transcurrido desde que se envió el mensaje.
    const sentAt = Number(msg.messageTimestamp || 0) * 1000;
    const latency = sentAt > 0
        ? Math.max(0, Date.now() - sentAt)
        : 0;

    await conn.sendMessage(chatId, {
        text: `Pong!\nLatencia aproximada: ${latency} ms`,
    }, { quoted: msg });
};

handler.command = ['ping', 'p'];
handler.tags = ['main'];
handler.help = ['ping'];
handler.description = 'Muestra la latencia aproximada del bot';

export default handler;
