import { updateFromGitHub } from '../../system/updater.js';

const handler = async (msg, { conn, isOwner, config }) => {
    const chatId = msg.key.remoteJid;

    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es solo para owners.\\n> Usa *.menu* si quieres ver los comandos que sí puedes usar'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: '《✿》 Buscando y descargando actualizaciones...'
    }, { quoted: msg });

    try {
        const result = await updateFromGitHub();

        if (!result.updated) {
            return conn.sendMessage(chatId, {
                text: '《✿》 LAG BOT ya tiene la última versión. No hay nada que actualizar.'
            }, { quoted: msg });
        }

        const prefixes = Array.isArray(config.prefix) && config.prefix.length
            ? config.prefix
            : ['.'];
        const prefix = prefixes[0];

        const changedFiles = Array.isArray(result.changedFiles)
            ? result.changedFiles
            : [];
        const fileLines = changedFiles.length
            ? changedFiles.slice(0, 12).map(file => `《✓》 ${file}`)
            : [`《✓》 ${result.files} archivos aplicados (detalle no disponible)`];
        if (changedFiles.length > 12) {
            fileLines.push(`《✧》 Y ${changedFiles.length - 12} archivos más...`);
        }

        await conn.sendMessage(chatId, {
            interactive: {
                body: [
                    '*《✧》 LAG BOT actualizado correctamente.*',
                    '',
                    '《✿》 Archivos modificados:',
                    ...fileLines,
                    '',
                    `《✿》 Dependencias: ${result.dependenciesChanged ? 'actualizadas' : 'sin cambios'}`,
                    '',
                    'Pulsa el botón para reiniciar y aplicar los cambios.'
                ].join('\\n'),
                footer: '🐉 Powered by LAG SYSTEM',
                nativeFlow: {
                    buttons: [{
                        type: 'quick_reply',
                        id: `${prefix}restart`,
                        text: '《✧》 Reiniciar LAG BOT',
                    }],
                },
            },
        }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error en actualización manual:', error);
        await conn.sendMessage(chatId, {
            text: `《✧》 La actualización falló: ${error.message}\\nNo se reinició el bot.`
        }, { quoted: msg });
    }
};

handler.command = ['update', 'actualizar'];
handler.tags = ['owner'];
handler.help = ['update'];
handler.description = 'Descarga actualizaciones y permite reiniciar desde un botón';

export default handler;
