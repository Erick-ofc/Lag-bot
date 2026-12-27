const handler = async (msg, { conn }) => {
    const chatId = msg.key.remoteJid;
    const startedAt = process.hrtime.bigint();

    try {
        if (typeof conn.query !== 'function') {
            throw new Error('La conexión no ofrece una consulta de latencia.');
        }

        // Ping IQ al servidor de WhatsApp: mide el viaje de ida y vuelta
        // entre esta sesión y el servidor, no la antigüedad del mensaje.
        await conn.query({
            tag: 'iq',
            attrs: {
                to: 's.whatsapp.net',
                type: 'get',
                xmlns: 'w:p',
            },
            content: [{ tag: 'ping', attrs: {} }],
        });

        const elapsedNs = process.hrtime.bigint() - startedAt;
        const latency = Number(elapsedNs) / 1e6;

        await conn.sendMessage(chatId, {
            text: `🏓 Pong!\nLatencia de la sesión: ${latency.toFixed(0)} ms`,
        }, { quoted: msg });
    } catch (error) {
        await conn.sendMessage(chatId, {
            text: '⚠️ No pude medir la latencia de la sesión. Comprueba que WhatsApp siga conectado.',
        }, { quoted: msg });
    }
};

handler.command = ['ping', 'p'];
handler.tags = ['main'];
handler.help = ['ping'];
handler.description = 'Mide el tiempo de ida y vuelta entre la sesión y WhatsApp';

export default handler;
