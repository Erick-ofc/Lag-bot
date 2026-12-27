import { deleteStickerMetadata } from '../../lib/stickerMetadata.js';

const handler = async (msg, { conn, senderJid, senderNumber }) => {
    const chatId = msg.key.remoteJid;
    try {
        const deleted = await deleteStickerMetadata(senderNumber || senderJid);
        const text = deleted
            ? '《✧》Has eliminado tu metada con éxito ahora usaras la por defecto, si quieres poner una nueva metadata pon .setmeta'
            : '《✧》No tenías metada para eliminar usa .setmeta para crear una';
        return conn.sendMessage(chatId, { text }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error eliminando metadata de stickers:', error);
        return conn.sendMessage(chatId, {
            text: '《✧》 No pude eliminar tu metadata. Inténtalo nuevamente.',
        }, { quoted: msg });
    }
};

handler.command = ['delmeta'];
handler.tags = ['stickers'];
handler.help = ['delmeta'];
handler.description = 'Restablece la metadata predeterminada de tus stickers';

export default handler;
