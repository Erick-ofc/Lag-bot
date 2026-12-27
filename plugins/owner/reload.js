import { reloadAllPlugins } from '../../lib/conexion.js';

const handler = async (msg, { conn, isBotOwner, config }) => {
    const chatId = msg.key.remoteJid;

    if (!isBotOwner || config.tipo !== 'Principal') {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando está reservado al propietario principal de LAG BOT.'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: '《✿》 Recargando plugins...'
    }, { quoted: msg });

    try {
        const result = await reloadAllPlugins();
        await conn.sendMessage(chatId, {
            text: [
                '《✿》 PLUGINS RECARGADOS',
                '',
                `《✓》 Comandos disponibles: ${result.commands}`,
                `《✓》 Sesiones actualizadas: ${result.sessions}`,
                '',
                'No fue necesario reiniciar WhatsApp.'
            ].join('\n')
        }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error recargando plugins:', error);
        await conn.sendMessage(chatId, {
            text: `《✧》 No se pudieron recargar los plugins: ${error.message}`
        }, { quoted: msg });
    }
};

handler.command = ['reload', 'recargar'];
handler.tags = ['owner'];
handler.help = ['reload'];
handler.description = 'Recarga los plugins sin desconectar WhatsApp';

export default handler;
