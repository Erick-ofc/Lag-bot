const normalizeJid = value => {
    const jid = String(value || '').trim();
    if (!jid || !jid.includes('@')) return '';
    return jid.split(':')[0].toLowerCase();
};

const phoneFromJid = value => {
    const jid = normalizeJid(value);
    if (!jid.endsWith('@s.whatsapp.net')) return '';
    const number = jid.split('@')[0].replace(/\D/g, '');
    return /^\d{8,15}$/.test(number) ? number : '';
};

function contactKeys(contact) {
    if (!contact || typeof contact !== 'object') return [];
    const values = [contact.id, contact.jid, contact.lid, contact.phoneJid];
    const keys = new Set();
    for (const value of values) {
        const jid = normalizeJid(value);
        if (jid) keys.add(jid);
        const phone = phoneFromJid(value);
        if (phone) keys.add(phone);
    }
    if (contact.phoneNumber) {
        const phone = String(contact.phoneNumber).replace(/\D/g, '');
        if (/^\d{8,15}$/.test(phone)) keys.add(phone);
    }
    return [...keys];
}

/**
 * A session-local contact guard. It only enforces blocking after Baileys
 * delivers a complete latest contact snapshot. Partial contact events alone
 * never mark the address book as ready.
 */
export function createAntiprivateGuard(sock) {
    const contacts = new Set();
    const blocked = new Set();
    let ready = false;

    const addContact = contact => {
        for (const key of contactKeys(contact)) contacts.add(key);
    };
    const removeContact = contact => {
        for (const key of contactKeys(contact)) contacts.delete(key);
    };

    const historyHandler = update => {
        if (!Array.isArray(update?.contacts)) return;
        // isLatest marks the first chunk, not the end of synchronization.
        if (update.isLatest === true) {
            contacts.clear();
            ready = false;
        }
        for (const contact of update.contacts) addContact(contact);
    };
    const historyStatusHandler = update => {
        if (update?.status !== 'complete') return;
        // An empty or missing snapshot is not trusted: fail open rather than
        // risking blocks against a contact list that was not actually received.
        ready = contacts.size > 0;
        console.info(`[LAG BOT] Sincronización de agenda ${ready ? 'completada' : 'incompleta'}: ${contacts.size} identificadores.`);
    };
    const upsertHandler = items => {
        if (!ready || !Array.isArray(items)) return;
        for (const contact of items) addContact(contact);
    };
    const updateHandler = items => {
        if (!ready || !Array.isArray(items)) return;
        for (const contact of items) {
            if (contact?.isContact === false) removeContact(contact);
            else addContact(contact);
        }
    };

    sock.ev.on('messaging-history.set', historyHandler);
    sock.ev.on('messaging-history.status', historyStatusHandler);
    sock.ev.on('contacts.upsert', upsertHandler);
    sock.ev.on('contacts.update', updateHandler);

    async function shouldBlock(message) {
        if (!message?.message || message.key?.fromMe) return false;
        const chatId = String(message.key?.remoteJid || '');
        if (!chatId.endsWith('@s.whatsapp.net') && !chatId.endsWith('@lid')) return false;
        if (!ready) return false;

        const senderJid = normalizeJid(message.key?.participant || chatId);
        const alternateJid = normalizeJid(message.key?.participantAlt || message.key?.remoteJidAlt);
        const phone = phoneFromJid(senderJid) || phoneFromJid(alternateJid);
        const candidates = [senderJid, alternateJid, phone].filter(Boolean);
        if (!candidates.length) return false;
        if (candidates.some(candidate => contacts.has(candidate))) return false;

        const blockJid = phone ? `${phone}@s.whatsapp.net`
            : senderJid.endsWith('@s.whatsapp.net') ? senderJid : '';
        if (!blockJid || blocked.has(blockJid)) return true;

        // Only mark as blocked after WhatsApp confirms the block operation.
        try {
            await sock.updateBlockStatus(blockJid, 'block');
            blocked.add(blockJid);
            console.info('[LAG BOT] Antiprivado bloqueó un número no guardado.');
            return true;
        } catch (error) {
            console.error('[LAG BOT] No se pudo bloquear el remitente de Antiprivado:', error);
            return false;
        }
    }

    return {
        shouldBlock,
        get ready() { return ready; },
        close() {
            sock.ev.off('messaging-history.set', historyHandler);
            sock.ev.off('messaging-history.status', historyStatusHandler);
            sock.ev.off('contacts.upsert', upsertHandler);
            sock.ev.off('contacts.update', updateHandler);
        },
    };
}
