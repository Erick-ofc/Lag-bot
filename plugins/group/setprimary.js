import { listConnectedSessions } from '../../lib/conexion.js';
import { resolveLid } from '../../lib/lidResolver.js';
import { loadGroupPrimary, saveGroupPrimary } from '../../system/groupPrimary.js';
import { setPromptHandler } from '../../system/promptManager.js';

const jidBase = value => String(value || '').split(':')[0];

function phoneNumber(value) {
    if (!value) return null;
    if (typeof value === 'object') {
        for (const candidate of [value.phoneNumber, value.phoneJid, value.pn, value.jid, value.id, value.user]) {
            const found = phoneNumber(candidate);
            if (found) return found;
        }
        return null;
    }
    const raw = String(value).trim();
    if (!raw || raw.endsWith('@lid') || raw.endsWith('@g.us') || raw.endsWith('@broadcast')) return null;
    if (raw.endsWith('@s.whatsapp.net')) {
        const number = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
        return /^\d{8,15}$/.test(number) ? number : null;
    }
    if (/^\+?\d{8,15}$/.test(raw)) return raw.replace(/\D/g, '');
    return null;
}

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

async function collectIdentity(sock, values = []) {
    const numbers = new Set();
    const jids = new Set();
    const queue = [...values.flat(Infinity).filter(Boolean)];
    for (let index = 0; index < queue.length; index++) {
        const value = queue[index];
        if (typeof value === 'object') {
            for (const key of ['id', 'jid', 'phoneNumber', 'phoneJid', 'pn', 'lid', 'participantAlt']) {
                if (value[key]) queue.push(value[key]);
            }
            continue;
        }
        const raw = String(value);
        if (raw.endsWith('@lid')) {
            jids.add(jidBase(raw));
            const resolved = await resolveLid(sock, raw, { attempts: 2, delayMs: 100 });
            const number = phoneNumber(resolved.phoneNumber || resolved.phoneJid || resolved.jid);
            if (number) numbers.add(number);
            continue;
        }
        const number = phoneNumber(raw);
        if (number) {
            numbers.add(number);
            jids.add(`${number}@s.whatsapp.net`);
        } else if (raw.includes('@')) {
            jids.add(jidBase(raw));
        }
    }
    return { numbers, jids };
}

async function getBotIdentity(sock) {
    const user = sock.user || {};
    return collectIdentity(sock, [
        user.id, user.lid, user.phoneNumber, user.phoneJid, user.jid,
    ]);
}

async function getGroupParticipantsIdentity(sock, metadata) {
    const identities = [];
    for (const participant of metadata.participants || []) {
        identities.push(await collectIdentity(sock, [
            participant.id,
            participant.jid,
            participant.phoneNumber,
            participant.phoneJid,
            participant.pn,
            participant.lid,
            participant.participantAlt,
        ]));
    }
    return identities;
}

function identitiesMatch(left, right) {
    for (const number of left.numbers) if (right.numbers.has(number)) return true;
    for (const jid of left.jids) if (right.jids.has(jid)) return true;
    return false;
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
    const senderIdentity = await collectIdentity(conn, senderJids);

    for (const participant of metadata.participants || []) {
        const participantIdentity = await collectIdentity(conn, [
            participant.id, participant.jid, participant.phoneNumber,
            participant.phoneJid, participant.pn, participant.lid,
            participant.participantAlt,
        ]);
        if (identitiesMatch(senderIdentity, participantIdentity)) {
            return participant.admin === 'admin' || participant.admin === 'superadmin';
        }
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
            const botIdentity = await getBotIdentity(liveSock);
            if (!botIdentity.numbers.size && !botIdentity.jids.size) continue;

            const participants = await getGroupParticipantsIdentity(liveSock, metadata);
            const isMember = participants.some(identity => identitiesMatch(botIdentity, identity));
            if (!isMember) continue;

            const tipo = session.config?.tipo || session.tipo;
            const typeLabel = tipo === 'Principal' || tipo === 'principal'
                ? 'Principal'
                : tipo === 'Main' || tipo === 'main'
                    ? 'Main'
                    : tipo === 'Sub' || tipo === 'subbots'
                        ? 'Sub'
                        : 'Premium';
            const number = [...botIdentity.numbers][0];
            results.push({
                sessionKey: sessionKeyFor(session),
                number: number || [...botIdentity.jids][0],
                title: `${typeLabel} · ${number ? '+' + number : 'LID verificada'}`,
                description: liveSock.user?.name || 'Bot vinculado',
            });
        } catch (error) {
            console.warn('[LAG BOT] No se pudo comprobar la pertenencia de un socket al grupo:', error?.message || error);
        }
    }
    return [...new Map(results.map(item => [item.sessionKey, item])).values()];
}

async function sendHelp(message, context, chatId, bots) {
    const body = [
        '*𓏲๋࣭࣪˖🏮˖⁩ Usos del setprimary*',
        'Selecciona el bot primario con:',
        ' *.setprimary @user*',
        'O utilizando:',
        ' *.setprimary 549xxxx*',
        '_《❀》También puedes abrir la lista de bots y seleccionar uno._',
    ].join('\n');

    if (!bots.length) {
        return context.conn.sendMessage(chatId, {
            text: body + '\n\n《✧》 No encontré sesiones conectadas cuyo número o identidad coincida con un participante de este grupo.',
        }, { quoted: message });
    }

    await context.conn.sendMessage(chatId, {
        interactive: {
            body,
            footer: 'LAG BOT · Bot primario del grupo',
            nativeFlow: {
                buttons: [{
                    type: 'single_select',
                    title: '🌱 Selecciona un socket',
                    sections: [{
                        title: 'Bots detectados en este grupo',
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
                    text: '《✧》 Ese socket ya no está conectado o ya no aparece como participante del grupo. Vuelve a usar .setprimary.',
                }, { quoted: answerMessage });
            }

            await saveGroupPrimary(chatId, selected.sessionKey, selected.number);
            await context.conn.sendMessage(chatId, {
                text: `《✿》 Bot primario actualizado.\n\nBot: ${selected.number}\nSesión: ${selected.sessionKey}\n\nSolo este bot ejecutará los comandos en este grupo.`,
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

    if (!rawTarget) {
        await loadGroupPrimary(chatId);
        return sendHelp(message, context, chatId, bots);
    }

    let targetNumber = phoneNumber(rawTarget);
    if (String(rawTarget).endsWith('@lid')) {
        const targetIdentity = await collectIdentity(context.conn, [rawTarget]);
        targetNumber = [...targetIdentity.numbers][0] || null;
    }
    if (!targetNumber) {
        return context.conn.sendMessage(chatId, {
            text: '《✧》 No pude traducir esa identidad a un número telefónico. Menciona al bot o escribe su número con código de país.',
        }, { quoted: message });
    }

    const selected = bots.find(bot => bot.number === targetNumber);
    if (!selected) {
        return context.conn.sendMessage(chatId, {
            text: `《✧》 El número +${targetNumber} no coincide con ninguna sesión de bot conectada que figure como participante de este grupo. No se cambió el bot primario.`,
        }, { quoted: message });
    }

    await saveGroupPrimary(chatId, selected.sessionKey, selected.number);
    return context.conn.sendMessage(chatId, {
        text: `《✿》 Bot primario actualizado.\n\nBot: ${selected.number}\nSesión: ${selected.sessionKey}\n\nSolo este bot ejecutará los comandos en este grupo.`,
    }, { quoted: message });
};

handler.command = ['setprimary'];
handler.tags = ['group'];
handler.help = ['setprimary @user', 'setprimary 549xxxx'];
handler.description = 'Selecciona el único bot que ejecutará comandos en este grupo';
export default handler;
