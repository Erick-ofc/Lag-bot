import { Sticker, Exif } from 'wa-sticker-formatter';
import { getStickerMetadata } from '../../lib/stickerMetadata.js';

function unwrap(content = {}) {
    let value = content;
    while (value?.ephemeralMessage || value?.viewOnceMessage || value?.viewOnceMessageV2 || value?.documentWithCaptionMessage) {
        value = value.ephemeralMessage?.message
            || value.viewOnceMessage?.message
            || value.viewOnceMessageV2?.message
            || value.documentWithCaptionMessage?.message
            || value;
    }
    return value || {};
}

function findMedia(message) {
    const current = unwrap(message?.message);
    const candidates = [
        ['imageMessage', 'image'],
        ['videoMessage', 'video'],
        ['stickerMessage', 'sticker'],
    ];

    for (const [key, type] of candidates) {
        if (current[key]) return { media: current[key], type, source: message };
    }

    const context = current.extendedTextMessage?.contextInfo
        || current.imageMessage?.contextInfo
        || current.videoMessage?.contextInfo
        || current.stickerMessage?.contextInfo;

    const quoted = unwrap(context?.quotedMessage);
    for (const [key, type] of candidates) {
        if (quoted[key]) {
            return {
                media: quoted[key],
                type,
                source: {
                    key: {
                        remoteJid: message.key.remoteJid,
                        id: context.stanzaId,
                        participant: context.participant,
                        fromMe: false,
                    },
                    message: context.quotedMessage,
                },
            };
        }
    }

    return null;
}

async function downloadBuffer(conn, media, type, source) {
    // Baileys 7 ofrece downloadContentFromMessage en el socket.
    if (typeof conn.downloadContentFromMessage === 'function') {
        const stream = await conn.downloadContentFromMessage(media, type);
        const chunks = [];
        for await (const chunk of stream) chunks.push(Buffer.from(chunk));
        return Buffer.concat(chunks);
    }

    // Respaldo compatible con el descargador de mensajes completo de Baileys.
    const { downloadMediaMessage } = await import('baileys');
    return downloadMediaMessage(source, 'buffer', {});
}

async function getMetadata(userKey, chatId, config, pushName, senderNumber, conn) {
    const custom = await getStickerMetadata(userKey);
    if (custom) return custom;

    let groupName = '';
    if (chatId.endsWith('@g.us')) {
        try {
            const group = await conn.groupMetadata(chatId);
            groupName = group?.subject || 'Grupo';
        } catch {
            groupName = 'Grupo';
        }
    }

    return {
        pack: `❏ Bot: ${config.nombre || 'LAG BOT'}\n『✰』Grupo: ${groupName}`,
        author: `✧ user: ${pushName || senderNumber || 'Usuario'}`,
    };
}

const handler = async (msg, { conn, config, senderJid, senderNumber, pushName }) => {
    const chatId = msg.key.remoteJid;
    const found = findMedia(msg);

    if (!found) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Envía una foto, vídeo o sticker con .sticker, o responde a uno de esos archivos con .s.',
        }, { quoted: msg });
    }

    try {
        const userKey = senderNumber || senderJid;
        const metadata = await getMetadata(userKey, chatId, config, pushName, senderNumber, conn);
        const mediaBuffer = await downloadBuffer(conn, found.media, found.type, found.source);

        let stickerMessage;
        if (found.type === 'sticker') {
            // Reescribe EXIF sin volver a codificar el WebP: conserva mejor la animación original.
            const tagged = await new Exif({
                pack: metadata.pack,
                author: metadata.author,
            }).add(mediaBuffer);
            stickerMessage = {\n                sticker: tagged,\n                isAnimated: Boolean(found.media.isAnimated),\n            };
        } else {
            const sticker = new Sticker(mediaBuffer, {
                pack: metadata.pack,
                author: metadata.author,
                type: 'default',
                categories: [],
                maxSize: 1024 * 1024,
                maxDuration: 10,
                fps: 15,
            });
            stickerMessage = await sticker.toMessage();
        }

        await conn.sendMessage(chatId, stickerMessage, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] Error creando/clonando sticker:', error);
        const isVideo = found.type === 'video';
        await conn.sendMessage(chatId, {
            text: isVideo
                ? '《✧》 No pude convertir ese vídeo. Comprueba que FFmpeg esté disponible en el servidor e inténtalo con un vídeo de hasta 10 segundos.'
                : '《✧》 No pude crear el sticker. Comprueba que el archivo sea válido e inténtalo otra vez.',
        }, { quoted: msg });
    }
};

handler.command = ['sticker', 's'];
handler.tags = ['stickers'];
handler.help = ['sticker'];
handler.description = 'Crea stickers desde fotos y vídeos, y clona stickers con metadata personal';

export default handler;
