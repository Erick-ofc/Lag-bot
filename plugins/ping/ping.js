export default {
    name: 'ping',
    aliases: [],

    async execute({ sock, jid, message }) {
        const receivedAt = Number(message.messageTimestamp || 0) * 1000;
        const latency = receivedAt > 0
            ? Math.max(0, Date.now() - receivedAt)
            : 0;

        await sock.sendMessage(jid, {
            text: `Pong!\nLatencia aproximada: ${latency} ms`,
        }, { quoted: message });
    },
};
