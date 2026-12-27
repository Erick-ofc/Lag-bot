const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function toPhoneJid(value) {
    if (!value) return null;
    if (typeof value === 'object') {
        value = value.jid || value.pn || value.phoneNumber || value.phoneJid || value.id || value.user || '';
    }
    const raw = String(value);
    if (raw.endsWith('@s.whatsapp.net')) return raw;
    const number = raw.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
    return number ? `${number}@s.whatsapp.net` : null;
}

/**
 * Resolves a WhatsApp LID to its phone JID.
 * It retries at most three times and always falls back to the original LID.
 */
export async function resolveLid(sock, jid, { attempts = 3, delayMs = 350 } = {}) {
    const original = String(jid || '');
    if (!original.endsWith('@lid')) {
        return {
            jid: original,
            original,
            phoneJid: toPhoneJid(original),
            phoneNumber: toPhoneJid(original)?.split('@')[0] || null,
            resolved: Boolean(toPhoneJid(original)),
            attempts: 0,
        };
    }

    const lookup = sock?.signalRepository?.lidMapping?.getPNForLID;
    if (typeof lookup !== 'function') {
        return { jid: original, original, phoneJid: null, phoneNumber: null, resolved: false, attempts: 0 };
    }

    let tried = 0;
    for (let index = 0; index < Math.min(3, Math.max(1, attempts)); index++) {
        tried++;
        try {
            const result = await lookup.call(sock.signalRepository.lidMapping, original);
            const phoneJid = toPhoneJid(result);
            if (phoneJid) {
                return {
                    jid: phoneJid,
                    original,
                    phoneJid,
                    phoneNumber: phoneJid.split('@')[0],
                    resolved: true,
                    attempts: tried,
                };
            }
        } catch (error) {
            if (index === Math.min(3, Math.max(1, attempts)) - 1) {
                console.warn('[LAG BOT] No se pudo resolver la LID; se conservará el identificador original.');
            }
        }
        if (index < Math.min(3, Math.max(1, attempts)) - 1) await sleep(delayMs);
    }

    return { jid: original, original, phoneJid: null, phoneNumber: null, resolved: false, attempts: tried };
}

export function getMessageSenderJid(message) {
    return message?.key?.participant || message?.key?.remoteJid || '';
}
