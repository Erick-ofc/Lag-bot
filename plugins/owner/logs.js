import { getRecentCommandLogs } from '../../system/commandLogs.js';

const handler = async (msg, { conn, args, isOwner, sessionKey }) => {
    const chatId = msg.key.remoteJid;
    if (!isOwner) return conn.sendMessage(chatId, { text: '《✧》 Este comando es exclusivo para owners.' }, { quoted: msg });
    const rawAmount = args[0];
    if (!rawAmount || !/^\\d+$/.test(rawAmount) || Number(rawAmount) < 1) {
        return conn.sendMessage(chatId, { text: '《✿》 Uso: *.logs <cantidad>*\\nEjemplo: *.logs 50*' }, { quoted: msg });
    }
    const requested = Number(rawAmount);
    if (!Number.isSafeInteger(requested)) return conn.sendMessage(chatId, { text: '《✧》 Cantidad no válida.' }, { quoted: msg });
    try {
        const logs = await getRecentCommandLogs(Math.min(requested, 10000), sessionKey);
        if (!logs.length) return conn.sendMessage(chatId, { text: '《✿》 Todavía no hay actividad registrada para esta sesión.' }, { quoted: msg });
        const counts = logs.reduce((acc, item) => { acc[item.kind] = (acc[item.kind] || 0) + 1; return acc; }, {});
        const header = [
            '《✿》 *LAG BOT · REGISTROS DE ACTIVIDAD*',
            `Bot/Sesión: ${sessionKey || 'principal:principal'}`,
            `Mostrando ${logs.length} de los últimos ${requested} registros.`,
            `Recibidos: ${counts.message_received || 0} · Enviados: ${counts.message_sent || 0} · Comandos: ${counts.command || 0}`,
            'Orden: más reciente → más antiguo.',
            '',
        ].join('\\n');
        const lines = logs.map((entry, index) => {
            const date = entry.date ? new Date(entry.date).toLocaleString('es-AR') : 'Fecha desconocida';
            return [
                `*#${index + 1}* ${date}`,
                `Tipo: ${entry.kind} · Estado: ${entry.status}`,
                `Nombre: ${entry.name} · Número: ${entry.number}`,
                `Chat: ${entry.chat}`,
                `Detalle: ${entry.detail || entry.command || 'No disponible'}`,
                `Motivo: ${entry.reason || 'No especificado'}`,
                entry.error ? `Error: ${String(entry.error).split('\\n')[0].slice(0, 180)}` : '',
            ].filter(Boolean).join('\\n');
        });
        const output = header + lines.join('\\n\\n');
        if (requested > 1000 || output.length > 60000) {
            const source = '// LAG BOT - Registros de actividad\\nexport default ' + JSON.stringify(logs, null, 2) + ';\\n';
            return conn.sendMessage(chatId, { document: Buffer.from(source, 'utf8'), mimetype: 'application/javascript', fileName: 'lagbot-activity-logs.js', caption: header + 'Se adjunta el archivo con los registros.' }, { quoted: msg });
        }
        return conn.sendMessage(chatId, { text: output }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error consultando logs:', error);
        return conn.sendMessage(chatId, { text: `《✧》 No se pudieron consultar los logs: ${error.message}` }, { quoted: msg });
    }
};
handler.command = ['logs'];
handler.tags = ['owner'];
handler.help = ['logs <cantidad>'];
handler.description = 'Muestra mensajes, comandos y motivos de actividad de esta sesión';
export default handler;
