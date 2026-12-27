import { getCommandStats } from '../../system/handler.js';
import { listConnectedSessions } from '../../lib/conexion.js';

function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return [days ? `${days}d` : '', hours ? `${hours}h` : '', minutes ? `${minutes}m` : '', `${secs}s`]
        .filter(Boolean).join(' ');
}

const handler = async (msg, { conn, plugins, config }) => {
    const chatId = msg.key.remoteJid;
    const stats = getCommandStats();
    const memory = process.memoryUsage();
    const sessions = listConnectedSessions();
    const uptime = formatDuration(process.uptime());
    const sessionLines = sessions.length
        ? sessions.map(session => {
            const name = session.tipo || 'Sesión';
            const number = session.user?.id?.split(':')[0] || 'número no disponible';
            return `  • ${name}: conectada (${number})`;
        })
        : ['  • No hay sesiones registradas como conectadas'];

    const text = [
        '📊  ESTADO DE LAG BOT',
        '────────────────────',
        `🤖 Bot: ${config.nombre || 'LAG BOT'}`,
        `🟢 Estado: en ejecución`,
        `⏱️ Tiempo activo: ${uptime}`,
        `🧩 Comandos cargados: ${plugins?.size ?? 'N/D'}`,
        `✅ Comandos sin errores: ${stats.success}`,
        `⚠️ Comandos con errores: ${stats.errors}`,
        `🧠 Memoria RAM: ${(memory.rss / 1024 / 1024).toFixed(1)} MB`,
        `📦 Heap usado: ${(memory.heapUsed / 1024 / 1024).toFixed(1)} MB`,
        '',
        '🔌 SESIONES',
        ...sessionLines,
        '────────────────────',
        '🐾 Powered by LAG SYSTEM',
    ].join('\n');

    return conn.sendMessage(chatId, { text }, { quoted: msg });
};

handler.command = ['status', 'estado'];
handler.tags = ['main'];
handler.help = ['status'];
handler.description = 'Muestra el estado del proceso, memoria, comandos y sesiones conectadas';

export default handler;
