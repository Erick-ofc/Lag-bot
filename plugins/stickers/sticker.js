import { downloadMediaMessage } from 'baileys';
import { Sticker } from 'wa-sticker-formatter';
import { getStickerMetadata } from '../../lib/stickerMetadata.js';

function unwrap(content) {
    let value = content;
    while (value?.ephemeralMessage || value?.viewOnceMessage || value?.viewOnceMessageV2) {
        value = value.ephemeralMessage?.message || value.viewOnceMessage?.message || value.viewOnceMessageV2?.message || value;
    }
    return value || {};
}

function getImageMessage(msg) {
    const current = unwrap(msg.message);
    if (current.imageMessage) return msg;
    const context = current.extendedTextMessage?.contextInfo
        || current.imageMessage?.contextInfo
        || current.videoMessage?.contextInfo;
    const quoted = unwrap(context?.quotedMessage);
    if (!quoted.imageMessage) return null;
    return {
        key: {
            remoteJid: msg.key.remoteJid,
            id: context.stanzaId,
            participant: context.participant,
            fromMe: false,
        },
        message: context.quotedMessage,
    };
}

const handler = async (msg, { conn, config, senderJid, senderNumber, pushName }) => {
    const chatId = msg.key.remoteJid;
    const source = getImageMessage(msg);
    if (!source) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Envía una imagen con .sticker o responde a una imagen con .sticker.',
        }, { quoted: msg });
    }

    try {
        const userKey = senderNumber || senderJid;
        const custom = await getStickerMetadata(userKey);
        let pack = custom?.pack;
        let author = custom?.author;

        if (!custom) {
            let groupName = '';
            if (chatId.endsWith('@g.us')) {
                try {
                    const metadata = await conn.groupMetadata(chatId);
                    groupName = metadata?.subject || 'Grupo';
                } catch {
                    groupName = 'Grupo';
                }
            }
            pack = `❏ Bot: ${config.nombre || 'LAG BOT'}\n『✰』Grupo: ${groupName}`;
            author = `✧ user: ${pushName || senderNumber || 'Usuario'}`;
        }

        const media = await downloadMediaMessage(source, 'buffer', {});
        const sticker = new Sticker(media, {
            pack,
            author,
            type: 'default',
            categories: [],
        });
        await conn.sendMessage(chatId, await sticker.toMessage(), { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error creando sticker:', error);
        await conn.sendMessage(chatId, {
            text: '《✧》 No pude crear el sticker. Comprueba que la imagen sea válida e inténtalo otra vez.',
        }, { quoted: msg });
    }
};

handler.command = ['sticker', 's'];
handler.tags = ['stickers'];
handler.help = ['sticker'];
handler.description = 'Crea un sticker con metadata personal o predeterminada';

export default handler;
