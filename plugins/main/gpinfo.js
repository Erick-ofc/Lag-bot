import { loadGroupConfig, saveGroupConfig } from '../../system/groupConfig.js';
import { loadGroupPrimary } from '../../system/groupPrimary.js';

const options = [
    { key: 'bot', title: 'Bot', label: 'Bot', description: 'Permite o pausa los comandos del bot' },
    { key: 'onlyadmin', title: 'Onlyadmin', label: 'onlyadmin', description: 'Restringe los comandos a administradores' },
    { key: 'antilink', title: 'Antilink', label: 'antilink', description: 'Elimina enlaces según la configuración del grupo' },
];

const displayOptions = [
    ...options,
    { label: 'gacha', available: false },
    { label: 'Bienvenida', available: false },
    { label: 'nsfw', available: false },
    { label: 'despedidas', available: false },
    { label: 'economy', available: false },
];

const sessionType = tipo => tipo === 'Principal' ? 'principal' : tipo === 'Main' ? 'main' : tipo === 'Sub' ? 'subbots' : 'premium';
const mark = value => value ? '『✔️』' : '『✖️』';
const normalize = value => String(value || '').split('@')[0].split(':')[0];

async function isGroupAdmin(conn, chatId, senderIds) {
    const metadata = await conn.groupMetadata(chatId);
    const sender = new Set(senderIds.filter(Boolean).map(normalize));
    const participant = (metadata.participants || []).find(item => sender.has(normalize(item.id)));
    return {
        metadata,
        isAdmin: Boolean(participant?.admin === 'admin' || participant?.admin === 'superadmin'),
    };
}

async function sendInfo(msg, context, settings, metadata, isAdmin) {
    const chatId = msg.key.remoteJid;
    const description = metadata.desc || 'Sin descripción';
    const subject = metadata.subject || 'Grupo';
    const primary = await loadGroupPrimary(chatId);
    const primaryNumber = String(primary?.number || '').replace(/\D/g, '');
    const primaryJid = primaryNumber ? `${primaryNumber}@s.whatsapp.net` : '';
    const primaryLine = primaryJid ? `║『✧』 *Primary:* @${primaryNumber}` : '║『✧』 *Primary:* no definido';
    const lines = [
        '╭─◢ *INFO-GRUPO* ◣',
        '║『❀』Toda la configuración',
        '║『✧』 y ajustes del grupo aquí.',
        '║『✿』 *Configuraciones del grupo:*',
        primaryLine,
        ...displayOptions.map(item => `║『✿』 *${item.label}* ${item.available === false ? '『✖️』' : mark(settings[item.key])}`),
        '║',
        '╰────',
        '*Descripción:*',
        description,
    ];
    const text = lines.join('\n');
    if (!isAdmin) return context.conn.sendMessage(chatId, { text, mentions: primaryJid ? [primaryJid] : [] }, { quoted: msg });

    let image;
    try { image = await context.conn.profilePictureUrl(chatId, 'image'); } catch {}
    const content = {
        interactive: {
            body: `* ${subject} *\n\n${text}`,
            footer: 'LAG BOT · Configuración por grupo',
            nativeFlow: {
                buttons: [{
                    type: 'single_select',
                    title: 'Configurar grupo',
                    sections: [{
                        title: 'Ajustes disponibles',
                        rows: options.map(item => ({
                            title: item.title,
                            id: item.key,
                            description: `${item.description} · ${settings[item.key] ? 'ON' : 'OFF'}`,
                        })),
                    }],
                }],
            },
        },
    };
    if (image) content.interactive.header = { title: subject, image: { url: image } };
    await context.conn.sendMessage(chatId, content, { quoted: msg, mentions: primaryJid ? [primaryJid] : [] });
}

const handler = async (msg, context) => {
    const chatId = msg.key.remoteJid;
    if (!chatId?.endsWith('@g.us')) {
        return context.conn.sendMessage(chatId, { text: '《✧》 Este comando solo funciona en grupos.' }, { quoted: msg });
    }
    const senderIds = [context.senderJid, context.senderOriginalJid, msg.key.participant, msg.key.participantAlt];
    let metadata;
    let isAdmin = false;
    try {
        ({ metadata, isAdmin } = await isGroupAdmin(context.conn, chatId, senderIds));
    } catch {
        return context.conn.sendMessage(chatId, { text: '《✧》 No pude consultar los permisos del grupo. Inténtalo de nuevo.' }, { quoted: msg });
    }
    const tipo = sessionType(context.config.tipo);
    const sessionId = tipo === 'principal' ? 'principal' : context.sessionId;
    let settings = await loadGroupConfig(tipo, sessionId, chatId);

    if (!isAdmin) return sendInfo(msg, context, settings, metadata, false);

    await sendInfo(msg, context, settings, metadata, true);
    const key = context.promptSenderKey || context.senderJid;
    const { setPromptHandler } = await import('../../system/promptManager.js');
    setPromptHandler({
        sessionKey: context.sessionKey,
        chatId,
        senderKey: key,
        senderAliases: context.promptSenderAliases || [],
        onAnswer: async (choice, answerMsg) => {
            const selected = options.find(item => item.key === String(choice).trim().toLowerCase());
            if (!selected) return;
            settings = await loadGroupConfig(tipo, sessionId, chatId);
            const enabled = !settings[selected.key];
            settings = await saveGroupConfig(tipo, sessionId, chatId, { [selected.key]: enabled });
            await context.conn.sendMessage(chatId, {
                text: `《✿》 ${selected.label} ${enabled ? 'activado' : 'desactivado'} para este grupo.\nUsa .gpinfo para ver los ajustes actualizados.`,
            }, { quoted: answerMsg });
        },
    });
};

handler.command = ['gpinfo', 'grupoinfo'];
handler.tags = ['group'];
handler.help = ['gpinfo', 'grupoinfo'];
handler.description = 'Muestra y configura los ajustes de este grupo';
export default handler;
