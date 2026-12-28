import { setGroupEconomy } from './runtime.js';
import { resolveLid } from '../../lib/lidResolver.js';

const handler = async (message, ctx) => {
    const chatId = message.key?.remoteJid || '';
    if (!chatId.endsWith('@g.us')) {
        return ctx.conn.sendMessage(chatId, { text: '《✧》 Este comando solo se puede usar en grupos.' }, { quoted: message });
    }

    const action = String(ctx.args?.[0] || '').toLowerCase();
    if (!['on', 'off'].includes(action)) {
        return ctx.conn.sendMessage(chatId, { text: `《✧》 Uso: ${ctx.prefix || '.'}economy on | off` }, { quoted: message });
    }

    const senderIds = [
        ctx.senderJid, ctx.senderOriginalJid, message.key?.participant,
        message.key?.participantAlt,
    ].filter(Boolean);
    const candidates = new Set();
    for (const value of senderIds) {
        if (String(value).endsWith('@lid')) {
            const result = await resolveLid(ctx.conn, value, { attempts: 3 });
            if (result?.jid) candidates.add(String(result.jid).split('@')[0].split(':')[0]);
            if (result?.phoneJid) candidates.add(String(result.phoneJid).split('@')[0].split(':')[0]);
        } else candidates.add(String(value).split('@')[0].split(':')[0]);
    }

    let isAdmin = false;
    try {
        const metadata = await ctx.conn.groupMetadata(chatId);
        isAdmin = (metadata.participants || []).some(item => {
            const id = String(item.id || '').split('@')[0].split(':')[0];
            return candidates.has(id) && (item.admin === 'admin' || item.admin === 'superadmin');
        });
    } catch (error) {
        console.error('[LAG BOT] No se pudieron comprobar los administradores para .economy:', error);
    }

    if (!isAdmin && !ctx.isBotOwner && !ctx.isOwner) {
        return ctx.conn.sendMessage(chatId, { text: '《✧》 Solo los administradores del grupo pueden cambiar la economía.' }, { quoted: message });
    }

    const enabled = action === 'on';
    await setGroupEconomy(ctx, chatId, enabled);
    return ctx.conn.sendMessage(chatId, {
        text: `《✿》 La economía quedó *${enabled ? 'ACTIVADA' : 'DESACTIVADA'}* en este grupo para esta sesión de bot.`,
    }, { quoted: message });
};

handler.command = ['economy'];
handler.help = ['economy'];
handler.tags = ['group', 'economy'];
handler.description = 'Activa o desactiva la economía en el grupo.';
export default handler;
