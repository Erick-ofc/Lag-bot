
const API_KEY = "evogb-Jnh8PaN4";
const API_URL = "https://api.evogb.org/tools/whatsapp/check-number";

const handler = async (msg, { conn, args, isOwner }) => {
    const chatId = msg.key.remoteJid;

    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es exclusivo para owners.'
        }, { quoted: msg });
    }

    // Buscar mensaje citado
    let quoted = null;
    const message = msg.message || {};

    const getContext = (obj) => {
        if (!obj || typeof obj !== "object") return null;

        for (const key of [
            "extendedTextMessage",
            "imageMessage",
            "videoMessage",
            "documentMessage",
            "conversation"
        ]) {
            const item = obj[key];
            if (item?.contextInfo) return item.contextInfo;
        }

        if (obj.ephemeralMessage?.message)
            return getContext(obj.ephemeralMessage.message);

        if (obj.viewOnceMessage?.message)
            return getContext(obj.viewOnceMessage.message);

        return null;
    };

    const context = getContext(message);
    quoted = context?.participant || context?.remoteJid || null;

    // Número escrito o remitente del mensaje citado
    let number = args.join("").trim();

    if (!number && quoted) {
        number = quoted.split("@")[0].split(":")[0];
    }

    if (!number) {
        return conn.sendMessage(chatId, {
            text:
                '《✿》 Uso del comando:\n\n' +
                '• *.checkwa 5213350429271*\n' +
                '• Responde a un mensaje con *.checkwa*\n\n' +
                '《✧》 Debes indicar un número o responder a un usuario.'
        }, { quoted: msg });
    }

    number = number.replace(/[^\d]/g, "");

    if (number.length < 7 || number.length > 15) {
        return conn.sendMessage(chatId, {
            text: '《✧》 El número no tiene un formato válido.'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: '《✿》 Consultando número en WhatsApp...\n> Espera un momento.'
    }, { quoted: msg });

    try {
        const url = new URL(API_URL);
        url.searchParams.set("key", API_KEY);
        url.searchParams.set("number", "+" + number);
        url.searchParams.set("lang", "es");

        const response = await fetch(url.toString());

        if (!response.ok) {
            throw new Error(`API respondió con HTTP ${response.status}`);
        }

        const data = await response.json();

        if (data.code !== 200 || !data.resultado) {
            return conn.sendMessage(chatId, {
                text: '《✧》 La API no pudo completar la consulta.'
            }, { quoted: msg });
        }

        const r = data.resultado;
        const info = r.info || {};
        const location = r.location || {};
        const verification = r.verification || {};
        const meta = data.meta || {};

        const text = [
            '╭━━〔 ✿ WHATSAPP CHECK 〕━━╮',
            `┃ Número: ${r.number_formatted || "+" + number}`,
            `┃ País: ${location.country_name_text || "Desconocido"}`,
            '┃',
            `┃ Estado: ${r.status_message_text || "Desconocido"}`,
            `┃ Bloqueado: ${r.isBanned_text || "Desconocido"}`,
            `┃ Riesgo: ${info.risk_text || "Desconocido"}`,
            `┃ Restricciones: ${info.description_text || "Sin información"}`,
            '┃',
            `┃ Puede registrarse: ${verification.can_register_text || "Desconocido"}`,
            `┃ Verificación: ${verification.methods_text || "Sin información"}`,
            `┃ Espera SMS: ${verification.sms_wait_text || "Desconocido"}`,
            '┃',
            `┃ Consulta: ${meta.checked_at_text || "Desconocida"}`,
            `┃ Tiempo: ${meta.execution_time_text || "Desconocido"}`,
            '╰━━━━━━━━━━━━━━━━━━━━╯',
            '',
            `> ${info.description_text || r.status_message_text || "Consulta completada"}`
        ].join("\n");

        return conn.sendMessage(chatId, {
            text
        }, { quoted: msg });

    } catch (error) {
        console.error("[LAG BOT] Error en checkwa:", error);

        return conn.sendMessage(chatId, {
            text: `《✧》 Error consultando la API:\n${error.message}`
        }, { quoted: msg });
    }
};

handler.command = ["checkwa", "wacheck"];
handler.tags = ["owner"];
handler.help = ["checkwa <número>", "checkwa (respondiendo a un mensaje)"];
handler.description = "Consulta información de un número de WhatsApp mediante API.";

export default handler;
