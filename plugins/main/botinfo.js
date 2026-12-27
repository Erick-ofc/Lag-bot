const CHANNEL_URL = 'https://whatsapp.com/channel/0029VbDi2fiFnSz7Ibth1C1s';

const handler = async (msg, { conn, config = {}, botOwnerNumber, botOwnerJid }) => {
    const chatId = msg.key.remoteJid;
    const botName = config.nombre || config.name || 'LAG BOT';
    const longName = config.nombre2 || config.name2 || botName;
    const currency = config.currency || config.moneda || '$pesos';
    const botType = config.tipo || config.type || 'Bot';

    // En los subbots, el propietario es el número de la cuenta que está conectada.
    const ownerNumber = String(botOwnerNumber || '').replace(/\\D/g, '');
    const ownerJid = ownerNumber
        ? `${ownerNumber}@s.whatsapp.net`
        : (botOwnerJid || '');
    const ownerLabel = ownerNumber
        ? `@${ownerNumber}`
        : 'No disponible';

    const text = [
        `《❀》 ◢Información del Bot *${botName}* ◣`,
        '',
        `『✿』 *Nombre corto:* ${botName}`,
        `『✿』 *Nombre largo:* ${longName}`,
        `『✰ 』*Moneda:* ${currency}`,
        `『❒』 *Tipo:* ${botType}`,
        `『❒』 *Dueño:* ${ownerLabel}`,
        `> *Canal* ${CHANNEL_URL}`,
    ].join('\\n');

    let imageUrl = '';
    try {
        if (conn.user?.id && typeof conn.profilePictureUrl === 'function') {
            imageUrl = await conn.profilePictureUrl(conn.user.id, 'image');
        }
    } catch {
        // Si la cuenta no tiene foto pública, usamos el banner configurado.
    }
    imageUrl ||= config.banner || '';

    const payload = {
        caption: text,
        ...(ownerJid ? { mentions: [ownerJid] } : {}),
    };

    if (imageUrl) {
        try {
            return await conn.sendMessage(chatId, {
                image: { url: imageUrl },
                ...payload,
            }, { quoted: msg });
        } catch (error) {
            console.error('[LAG BOT] No se pudo enviar la foto de botinfo:', error);
        }
    }

    return conn.sendMessage(chatId, {
        text,
        ...(ownerJid ? { mentions: [ownerJid] } : {}),
    }, { quoted: msg });
};

handler.command = ['botinfo', 'infobot'];
handler.tags = ['main'];
handler.help = ['botinfo'];
handler.description = 'Muestra la foto y la información de esta sesión del bot';

export default handler;
