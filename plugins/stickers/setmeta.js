import { setStickerMetadata } from '../../lib/stickerMetadata.js';

const handler = async (msg, { conn, args, senderJid, senderNumber }) => {
    const chatId = msg.key.remoteJid;
    const input = args.join(' ').trim();
    const separator = input.indexOf('/');
    if (separator < 1 || separator === input.length - 1) {
        return conn.sendMessage(chatId, {
            text: '『✰』Uso correcto de este comando\n.setmeta descripción / autor',
        }, { quoted: msg });
    }

    const pack = input.slice(0, separator).trim();
    const author = input.slice(separator + 1).trim();
    if (!pack || !author || pack.length > 100 || author.length > 100) {
        return conn.sendMessage(chatId, {
            text: '《✧》 La descripción y el autor deben tener entre 1 y 100 caracteres.',
        }, { quoted: msg });
    }

    try {
        await setStickerMetadata(senderNumber || senderJid, { pack, author });
        return conn.sendMessage(chatId, {
            text: '《❀》Se a aplicado tu nuevo metadata para tus próximos stickers que agas',
        }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error guardando metadata de stickers:', error);
        return conn.sendMessage(chatId, {
            text: '《✧》 No pude guardar tu metadata. Inténtalo nuevamente.',
        }, { quoted: msg });
    }
};

handler.command = ['setmeta', 'setmetadata'];
handler.tags = ['stickers'];
handler.help = ['setmeta descripción / autor'];
handler.description = 'Personaliza la metadata de tus próximos stickers';

export default handler;
