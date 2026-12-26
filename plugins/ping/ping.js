import { performance } from 'node:perf_hooks';

export default {
    name: 'ping',
    aliases: [],

    async execute({ sock, jid, message }) {
        const startedAt = performance.now();
        const latency = Math.max(0, Math.round(performance.now() - startedAt));

        await sock.sendMessage(jid, {
            text: `Pong!\nLatencia de procesamiento: ${latency} ms`,
        }, { quoted: message });
    },
};
