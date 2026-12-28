import { saveBotConfig } from '../../system/sessionConfig.js';

function getMentionedJid(msg) {
    const context = msg.message?.extendedTextMessage?.contextInfo
        || msg.message?.imageMessage?.contextInfo
        || msg.message?.videoMessage?.contextInfo
        || msg.message?.documentMessage?.contextInfo
        || {};
    return context.mentionedJid?.[0] || context.participant || '';
}

function normalizeOwner(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (raw.endsWith('@lid')) return raw;
    if (raw.endsWith('@s.whatsapp.net')) {
        const number = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
        return /^\d{8,15}$/.test(number) ? number : '';
    }
    const number = raw.replace(/\D/g, '');
    return /^\d{8,15}$/.test(number) ? number : '';
}

const handler = async (msg, { conn, args, isOwner, config, sessionType, sessionId }) => {
    const chatId = msg.key.remoteJid;

    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es solo para owners.'
        }, { quoted: msg });
    }

    const target = normalizeOwner(getMentionedJid(msg) || args[0]);
    if (!target) {
        return conn.sendMessage(chatId, {
            text: [
                '《✿》 USO DE ADDOWNER',
                '',
                'Menciona a la persona:',
                '⇝ *.addowner @usuario*',
                '',
                'O escribe su número con código de país:',
                '⇝ *.addowner 549XXXXXXXXXX*'
            ].join('\n')
        }, { quoted: msg });
    }

    const owners = Array.isArray(config.owner) ? [...config.owner] : [];
    const alreadyOwner = owners.some(owner => {
        const current = normalizeOwner(owner);
        return current && current === target;
    });

    if (alreadyOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Esa persona ya está registrada como owner.'
        }, { quoted: msg });
    }

    owners.push(target);
    const type = sessionType || (
        config.tipo === 'Principal' ? 'principal'
            : config.tipo === 'Main' ? 'main'
                : config.tipo === 'Sub' ? 'subbots'
                    : 'premium'
    );

    try {
        const updated = await saveBotConfig(type, sessionId || 'principal', { owner: owners }, config);
        config.owner = updated.owner;
        return conn.sendMessage(chatId, {
            text: [
                '《✿》 OWNER AGREGADO',
                '',
                `《✓》 Identificador: ${target}`,
                `《✓》 Total de owners: ${owners.length}`,
                '',
                'El cambio quedó guardado en la configuración de esta sesión.'
            ].join('\n')
        }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] No se pudo guardar el nuevo owner:', error);
        return conn.sendMessage(chatId, {
            text: `《✧》 No se pudo guardar el owner: ${error.message}`
        }, { quoted: msg });
    }
};

handler.command = ['addowner'];
handler.tags = ['owner'];
handler.help = ['addowner @usuario', 'addowner <número>'];
handler.description = 'Agrega un owner a la configuración de esta sesión';

export default handler;
