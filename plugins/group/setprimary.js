import { listConnectedSessions } from '../../lib/conexion.js';
import { resolveLid } from '../../lib/lidResolver.js';
import { loadGroupPrimary, saveGroupPrimary } from '../../system/groupPrimary.js';
import { setPromptHandler } from '../../system/promptManager.js';

const digits = value => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const jidBase = value => String(value || '').split(':')[0];

function sessionKeyFor(session) {
    const tipo = session.config?.tipo || session.tipo;
    const type = tipo === 'Principal' || tipo === 'principal'
        ? 'principal'
        : tipo === 'Main' || tipo === 'main'
            ? 'main'
            : tipo === 'Sub' || tipo === 'subbots'
                ? 'subbots'
                : 'premium';
    return `${type}:${session.sessionId || 'principal'}`;
}

async function getResolvedNumber(sock, jid) {
    const identity = await resolveLid(sock, jid, { attempts: 2, delayMs: 150 });
    return identity.phoneNumber || digits(identity.jid);
}

async function isAdminByCurrentMetadata(conn, chatId, context, message) {
    const metadata = await conn.groupMetadata(chatId);
    const senderJids = [
        context.senderJid,
        context.senderOriginalJid,
        message.key?.participant,
        message.key?.participantAlt,
        ...(context.promptSenderAliases || []),
    ].filter(Boolean);
    const senderNumbers = new Set(senderJids.map(digits).filter(Boolean));
    const senderRaw = new Set(senderJids.map(jidBase));

    for (const participant of metadata.participants || []) {
        const participantJid = participant.id || participant.jid || '';
        if (!participantJid) continue;
        let matched = senderRaw.has(jidBase(participantJid));
        if (!matched) {
            const participantNumber = await getResolvedNumber(conn, participantJid);
            matched = Boolean(participantNumber && senderNumbers.has(participantNumber));
        }
        if (matched) return participant.admin === 'admin' || participant.admin === 'superadmin';
    }
    return false;
}

async function listBotsInGroup(chatId) {
    const connected = listConnectedSessions();
    const results = [];
    for (const session of connected) {
        const liveSock = session.sock;
        if (!liveSock) continue;
        try {
            const metadata = await liveSock.groupMetadata(chatId);
            const botJid = liveSock.user?.id || '';
            const botNumber = await getResolvedNumber(liveSock, botJid);
            if (!botNumber) continue;
            const participantNumbers = new Set();
            for (const participant of metadata.participants || []) {
                const jid = participant.id || participant.jid || '';
                if (!jid) continue;
                participantNumbers.add(await getResolvedNumber(liveSock, jid));
            }
            if (!participantNumbers.has(botNumber)) continue;
            const tipo = session.config?.tipo || session.tipo;
            const typeLabel = tipo === 'Principal' || tipo === 'principal'
                ? 'Principal'
                : tipo === 'Main' || tipo === 'main'
                    ? 'Main'
                    : tipo === 'Sub' || tipo === 'subbots'
                        ? 'Sub'
                        : 'Premium';
            results.push({
                sessionKey: sessionKeyFor(session),
                number: botNumber,
                title: `${typeLabel} · +${botNumber}`,
                description: liveSock.user?.name || 'Bot vinculado',
            });
        } catch {
            // Si no se puede verificar que el socket pertenezca al grupo, no se ofrece.
        }
    }
    return [...new Map(results.map(item => [item.sessionKey, item])).values()];
}

async function sendHelp(message, context, chatId, bots) {
    const text = [
        '*𓏲๋࣭࣪˖🏮˖⁩ Usos del setprimary*',
        'selecciona un bot primario con con:',
        ' *.setprimary @user*',
        'Oh utilizando:',
        ' *.setprimary 549xxxx*',
        '_《❀》Oh utiliza el boton de abajo para ver la lista de bots y seleccionar uno_',
    ].join('\n');

    if (!bots.length) {
        return context.conn.sendMessage(chatId, { text: text + '\n\n《✧》 No hay otros bots conectados y vinculados a este grupo.' }, { quoted: message });
    }

    await context.conn.sendMessage(chatId, {
        interactive: {
            body: text,
            footer: 'LAG BOT · Bot primario del grupo',
            nativeFlow: {
                buttons: [{
                    type: 'single_select',
                    title: '🌱 Selecciona un socket',
                    sections: [{
                        title: 'Bots vinculados a este grupo',
                        rows: bots.map(bot => ({
                            title: bot.title,
                            id: bot.sessionKey,
                            description: bot.description,
                        })),
                    }],
                }],
            },
        },
    }, { quoted: message });

    setPromptHandler({
        sessionKey: context.sessionKey,
        chatId,
        senderKey: context.promptSenderKey || context.senderJid,
        senderAliases: context.promptSenderAliases || [],
        onAnswer: async (choice, answerMessage) => {
            let stillAdmin = false;
            try {
                stillAdmin = await isAdminByCurrentMetadata(context.conn, chatId, context, answerMessage);
            } catch {}
            if (!stillAdmin) {
                return context.conn.sendMessage(chatId, {
                    text: '《✧》 No pude confirmar que sigas siendo administrador. No se modificó el bot primario.',
                }, { quoted: answerMessage });
            }

            const currentBots = await listBotsInGroup(chatId);
            const selected = currentBots.find(bot => bot.sessionKey === String(choice).trim());
            if (!selected) {
                return context.conn.sendMessage(chatId, {
                    text: '《✧》 Ese socket ya no está conectado o no pertenece a este grupo. Vuelve a usar .setprimary.',
                }, { quoted: answerMessage });
            }

            await saveGroupPrimary(chatId, selected.sessionKey, selected.number);
            await context.conn.sendMessage(chatId, {
                text: `《✿》 Bot primario actualizado.\\n\\nBot: +${selected.number}\\nSesión: ${selected.sessionKey}\\n\\nSolo este bot ejecutará los comandos en este grupo.`,
            }, { quoted: answerMessage });
        },
    });
}

const handler = async (message, context) => {
    const chatId = message.key?.remoteJid;
    if (!chatId?.endsWith('@g.us')) {
        return context.conn.sendMessage(chatId, { text: '《✧》 Este comando solo funciona en grupos.' }, { quoted: message });
    }

    let isAdmin = false;
    try {
        isAdmin = await isAdminByCurrentMetadata(context.conn, chatId, context, message);
    } catch {
        return context.conn.sendMessage(chatId, { text: '《✧》 No pude verificar los permisos del grupo. No se modificó el bot primario.' }, { quoted: message });
    }
    if (!isAdmin) {
        return context.conn.sendMessage(chatId, { text: '《✧》 Solo los administradores y creadores del grupo pueden usar .setprimary.' }, { quoted: message });
    }

    const bots = await listBotsInGroup(chatId);
    const mentionedJid = message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
        || message.message?.ephemeralMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
        || '';
    const rawTarget = mentionedJid || context.args?.[0] || '';
    const targetIdentity = String(rawTarget).endsWith('@lid')
        ? await resolveLid(context.conn, rawTarget, { attempts: 3 })
        : null;
    const targetNumber = targetIdentity?.phoneNumber || digits(rawTarget);

    if (!rawTarget) {
        await loadGroupPrimary(chatId);
        return sendHelp(message, context, chatId, bots);
    }

    if (!targetNumber) {
        return context.conn.sendMessage(chatId, { text: '《✧》 No pude identificar el número indicado. Menciona al bot o escribe su número con código de país.' }, { quoted: message });
    }

    const selected = bots.find(bot => bot.number === targetNumber);
    if (!selected) {
        return context.conn.sendMessage(chatId, { text: '《✧》 Ese número no corresponde a una sesión de bot conectada y vinculada a este grupo. No se cambió el bot primario.' }, { quoted: message });
    }

    await saveGroupPrimary(chatId, selected.sessionKey, selected.number);
    return context.conn.sendMessage(chatId, {
        text: `《✿》 Bot primario actualizado.\n\nBot: +${selected.number}\nSesión: ${selected.sessionKey}\n\nSolo este bot ejecutará los comandos en este grupo.`,
    }, { quoted: message });
};

handler.command = ['setprimary'];
handler.tags = ['group'];
handler.help = ['setprimary @user', 'setprimary 549xxxx'];
handler.description = 'Selecciona el único bot que ejecutará comandos en este grupo';
export default handler;
