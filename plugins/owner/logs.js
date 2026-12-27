import { getRecentCommandLogs } from '../../system/commandLogs.js';

const handler = async (msg, { conn, args, isOwner, sessionKey }) => {
    const chatId = msg.key.remoteJid;
    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es exclusivo para owners.'
        }, { quoted: msg });
    }

    const rawAmount = args[0];
    if (!rawAmount || !/^\d+$/.test(rawAmount) || Number(rawAmount) < 1) {
        return conn.sendMessage(chatId, {
            text: '《✿》 Uso: *.logs <cantidad>*\nEjemplo: *.logs 50*'
        }, { quoted: msg });
    }

    const requested = Number(rawAmount);
    if (!Number.isSafeInteger(requested)) {
        return conn.sendMessage(chatId, { text: '《✧》 Cantidad no válida.' }, { quoted: msg });
    }

    const amount = Math.min(requested, 10000);
    try {
        const logs = await getRecentCommandLogs(amount, sessionKey);
        if (!logs.length) {
            return conn.sendMessage(chatId, { text: '《✿》 Todavía no hay logs guardados.' }, { quoted: msg });
        }

        const header = [
            '《✿》 *LAG BOT · REGISTROS*',
            `Bot/Sesión: ${sessionKey || 'principal:principal'}`, 
            `Mostrando ${logs.length} de los últimos ${requested} solicitados.`,
            'Orden: más reciente → más antiguo.',
            '',
        ].join('\n');

        if (requested > 1000) {
            const source = [
                '// LAG BOT - Exportación de registros',
                `// Generado: ${new Date().toISOString()}`,
                `// Registros incluidos: ${logs.length}`,
                '',
                'export default ' + JSON.stringify(logs, null, 2) + ';',
                '',
            ].join('\n');
            return conn.sendMessage(chatId, {
                document: Buffer.from(source, 'utf8'),
                mimetype: 'application/javascript',
                fileName: 'lagbot-logs.js',
                caption: header + '《✿》 Se adjunta el archivo JavaScript con los registros.',
            }, { quoted: msg });
        }

        const lines = logs.map((entry, index) => {
            const date = entry.date ? new Date(entry.date).toLocaleString('es-AR') : 'Fecha desconocida';
            const error = entry.error ? `\n   CMD error: ${String(entry.error).split('\n')[0].slice(0, 180)}` : '';
            return `*#${index + 1}* ${date}\nNombre: ${entry.name}\nNúmero: ${entry.number}\nComando: ${entry.command}\nEstado: ${entry.error ? 'ERROR' : 'OK'}${error}`;
        });
        const output = header + lines.join('\n\n');
        if (output.length > 60000) {
            const source = '// LAG BOT - Registros\nexport default ' + JSON.stringify(logs, null, 2) + ';\n';
            return conn.sendMessage(chatId, {
                document: Buffer.from(source, 'utf8'),
                mimetype: 'application/javascript',
                fileName: 'lagbot-logs.js',
                caption: header + 'El resultado era demasiado extenso para un mensaje; se adjunta como archivo.',
            }, { quoted: msg });
        }
        return conn.sendMessage(chatId, { text: output }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error consultando logs:', error);
        return conn.sendMessage(chatId, {
            text: `《✧》 No se pudieron consultar los logs: ${error.message}`
        }, { quoted: msg });
    }
};

handler.command = ['logs'];
handler.tags = ['owner'];
handler.help = ['logs <cantidad>'];
handler.description = 'Muestra los registros recientes de ejecución de comandos';
export default handler;
