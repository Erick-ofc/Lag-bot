import { resolveLid, getMessageSenderJid } from '../../lib/lidResolver.js';

const baseJid = value => String(value || '').split(':')[0];

function unwrapMessage(message) {
    let current = message?.message || {};
    while (
        current.ephemeralMessage?.message ||
        current.viewOnceMessage?.message ||
        current.viewOnceMessageV2?.message
    ) {
        current = current.ephemeralMessage?.message
            || current.viewOnceMessage?.message
            || current.viewOnceMessageV2?.message;
    }
    return current;
}

function getContextInfo(message) {
    const content = unwrapMessage(message);
    return content.extendedTextMessage?.contextInfo
        || content.imageMessage?.contextInfo
        || content.videoMessage?.contextInfo
        || content.documentMessage?.contextInfo
        || content.stickerMessage?.contextInfo
        || {};
}

function normalizePhone(value) {
    if (!value) return null;
    const raw = String(value).trim();
    if (raw.endsWith('@lid') || raw.endsWith('@g.us') || raw.endsWith('@broadcast')) return null;
    const number = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    return /^\d{8,15}$/.test(number) ? number : null;
}

function participantLid(participant) {
    const candidates = [
        participant?.id,
        participant?.jid,
        participant?.lid,
        participant?.participantAlt,
    ].filter(Boolean);

    return candidates.map(baseJid).find(value => value.endsWith('@lid')) || null;
}

const handler = async (message, context) => {
    const { conn } = context;
    const chatId = message.key?.remoteJid;
    const info = getContextInfo(message);

    const mentions = [
        ...(Array.isArray(info.mentionedJid) ? info.mentionedJid : []),
        ...(Array.isArray(info.mentionedJidAlt) ? info.mentionedJidAlt : []),
    ];

    const quoted = info.participant || info.participantAlt || '';
    const argument = String(context.args?.[0] || '').trim();
    const sender = getMessageSenderJid(message);

    // Prioridad: mención, respuesta a un mensaje, argumento y, por último, el propio usuario.
    const target = mentions[0] || quoted || argument || sender;
    let lid = String(target).endsWith('@lid') ? baseJid(target) : null;

    if (!lid && chatId?.endsWith('@g.us')) {
        try {
            const metadata = await conn.groupMetadata(chatId);
            const targetPhone = normalizePhone(target);

            const participant = (metadata.participants || []).find(item => {
                const ids = [
                    item.id,
                    item.jid,
                    item.phoneNumber,
                    item.phoneJid,
                    item.pn,
                    item.participantAlt,
                ].filter(Boolean);

                return ids.some(value => {
                    const raw = String(value);
                    return baseJid(raw) === baseJid(target)
                        || (targetPhone && normalizePhone(raw) === targetPhone);
                });
            });

            lid = participantLid(participant);
        } catch (error) {
            console.warn('[LAG BOT] No se pudo consultar la LID del participante:', error?.message || error);
        }
    }

    if (!lid && target === sender) {
        const resolved = await resolveLid(conn, baseJid(sender), { attempts: 1, delayMs: 0 });
        if (String(sender).endsWith('@lid')) lid = baseJid(sender);
        else if (resolved.original?.endsWith('@lid')) lid = baseJid(resolved.original);
    }

    if (!lid) {
        return conn.sendMessage(chatId, {
            text: '《✧》 No pude obtener la LID de ese usuario. Prueba mencionándolo o respondiendo a uno de sus mensajes dentro del grupo.',
        }, { quoted: message });
    }

    return conn.sendMessage(chatId, {
        text: `《✿》 *LID DEL USUARIO*\n\nLID: ${lid}\n\n_Este es el identificador que WhatsApp le muestra a esta sesión._`,
    }, { quoted: message });
};

handler.command = ['damelid'];
handler.tags = ['main'];
handler.help = ['damelid @usuario', 'damelid (respondiendo un mensaje)'];
handler.description = 'Muestra la LID de un usuario tal como la ve esta sesión del bot';

export default handler;
