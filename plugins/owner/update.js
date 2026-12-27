import { updateFromGitHub } from '../../system/updater.js';

const handler = async (msg, { conn, isOwner, config }) => {
    const chatId = msg.key.remoteJid;

    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es solo para owners.\\n> Usa *.menu* si quieres ver los comandos que sí puedes usar'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: '《✿》 Buscando y descargando actualizaciones desde GitHub...'
    }, { quoted: msg });

    try {
        const result = await updateFromGitHub();

        if (!result.updated) {
            return conn.sendMessage(chatId, {
                text: '《✿》 LAG BOT ya tiene la última versión. No hay nada que actualizar.'
            }, { quoted: msg });
        }

        await conn.sendMessage(chatId, {
            text: [
                '《✿》 ACTUALIZACIÓN DESCARGADA',
                '',
                `《✓》 Archivos aplicados: ${result.files}`,
                `《✓》 Dependencias: ${result.dependenciesChanged ? 'actualizadas' : 'sin cambios'}`,
                '',
                'El bot se reiniciará para cargar la nueva versión.'
            ].join('\n')
        }, { quoted: msg });

        setTimeout(() => process.exit(1), 1200);
    } catch (error) {
        console.error('[LAG BOT] Error en actualización manual:', error);
        await conn.sendMessage(chatId, {
            text: `《✧》 La actualización falló: ${error.message}\nNo se reinició el bot.`
        }, { quoted: msg });
    }
};

handler.command = ['update', 'actualizar'];
handler.tags = ['owner'];
handler.help = ['update'];
handler.description = 'Descarga la última versión directamente desde GitHub';

export default handler;
