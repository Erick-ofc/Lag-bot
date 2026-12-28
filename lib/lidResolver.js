import * as pkg from 'baileys';

const B = pkg.default?.jidNormalizedUser ? pkg.default : pkg;

function baseJid(value) {
    return String(value || '').trim().replace(/^([^@]+):\d+(@)/, '$1$2');
}

function normalizeJid(value) {
    if (!value) return '';
    const raw = baseJid(value);
    try {
        return B.jidNormalizedUser(raw) || raw;
    } catch {
        return raw;
    }
}

function isPhoneJid(value) {
    return typeof value === 'string' && value.endsWith('@s.whatsapp.net');
}

function phoneFrom(value) {
    if (!value) return '';
    const raw = String(value).trim();
    if (raw.endsWith('@lid') || raw.endsWith('@g.us') || raw.endsWith('@broadcast')) return '';
    const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    return /^\d{8,15}$/.test(digits) ? digits : '';
}

function identityResult(original, phoneJid = '', attempts = 0, extra = {}) {
    const normalizedOriginal = normalizeJid(original);
    const normalizedPhone = normalizeJid(phoneJid);
    const phoneNumber = phoneFrom(normalizedPhone);
    return {
        original: normalizedOriginal,
        jid: normalizedPhone || normalizedOriginal,
        phoneJid: normalizedPhone,
        phoneNumber,
        resolved: Boolean(phoneNumber),
        attempts,
        ...extra,
    };
}

async function findPhoneInGroup(sock, lid, chat) {
    if (!chat?.endsWith('@g.us') || typeof sock?.groupMetadata !== 'function') return '';
    try {
        const metadata = await sock.groupMetadata(chat);
        const target = normalizeJid(lid);
        const participant = (metadata.participants || []).find(item => {
            const ids = [item.id, item.jid, item.lid, item.participantAlt]
                .filter(Boolean)
                .map(normalizeJid);
            return ids.includes(target);
        });
        if (!participant) return '';
        for (const candidate of [
            participant.phoneNumber,
            participant.phoneJid,
            participant.pn,
            participant.id,
            participant.jid,
            participant.participantAlt,
        ]) {
            const number = phoneFrom(candidate);
            if (number) return `${number}@s.whatsapp.net`;
        }
    } catch (error) {
        // El mapa LID puede no estar disponible para todos los grupos/sockets.
    }
    return '';
}

/**
 * Resuelve una LID a JID telefónico cuando Baileys dispone de esa relación.
 * Si no existe una traducción verificable, conserva la LID para no perder identidad.
 */
export async function resolveLid(sock, jid, options = {}) {
    const original = normalizeJid(jid);
    const alternate = normalizeJid(options.alternate || options.alt || '');
    const directPhone = phoneFrom(original) || phoneFrom(alternate);
    if (directPhone) {
        return identityResult(original || alternate, `${directPhone}@s.whatsapp.net`, 0, {
            alternate: Boolean(!phoneFrom(original) && phoneFrom(alternate)),
        });
    }

    if (!original.endsWith('@lid')) {
        return identityResult(original, '', 0);
    }

    const attemptsLimit = Math.max(1, Math.min(5, Number(options.attempts) || 3));
    const delayMs = Math.max(0, Math.min(1000, Number(options.delayMs) || 0));
    let attempts = 0;

    for (let attempt = 0; attempt < attemptsLimit; attempt++) {
        attempts++;
        try {
            const mapping = sock?.signalRepository?.lidMapping;
            const pn = await mapping?.getPNForLID?.(original);
            const number = phoneFrom(pn);
            if (number) {
                return identityResult(original, `${number}@s.whatsapp.net`, attempts, {
                    source: 'lidMapping',
                });
            }
        } catch {}

        const groupPhone = await findPhoneInGroup(sock, original, options.chat || options.chatId);
        if (groupPhone) {
            return identityResult(original, groupPhone, attempts, {
                source: 'groupMetadata',
            });
        }

        if (attempt + 1 < attemptsLimit && delayMs) {
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
    }

    return identityResult(original, '', attempts, { source: 'unresolved' });
}

/** Devuelve el JID telefónico si se puede traducir; si no, conserva el JID original. */
export async function aJid(sock, jid, alt, chat) {
    const result = await resolveLid(sock, jid, {
        alternate: alt,
        chat,
        attempts: 3,
    });
    return result.phoneJid || result.jid;
}

export function getMessageSenderJid(message = {}) {
    const key = message.key || {};
    return normalizeJid(
        key.participant
        || key.participantAlt
        || key.remoteJid
        || key.remoteJidAlt
        || '',
    );
}

export function tag(jid) {
    const normalized = normalizeJid(jid);
    return normalized ? `@${normalized.split('@')[0]}` : '';
}

export { normalizeJid, phoneFrom };
