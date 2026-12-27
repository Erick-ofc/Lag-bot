export const PAIRING_STEPS = [
    '『1』☞ Abre WhatsApp en tu teléfono',
    '『2』☞ Ve a Ajustes/Configuración',
    '『3』☞ Entra en Dispositivos vinculados',
    '『4』☞ Pulsa Vincular un dispositivo',
    '『5』☞ Selecciona Vincular con número de teléfono',
    '『6』☞ Introduce el código y confirma.',
].join('\n');

export async function sendPairingCode(conn, chatId, code, quoted, label = 'SUB-BOT', requestId = '') {
    const body = [
        `*◢ CONEXIÓN - ${label} ◣*`,
        '',
        requestId ? `《✧》 Referencia: *${requestId}*` : '',
        `《✿》 Código oficial de WhatsApp: *${code}*`,
        '',
        PAIRING_STEPS,
        '',
        '> Intenta introducirlo rápido. El código vence en 60 segundos; después ya no servirá.',
    ].join('\n');

    return conn.sendMessage(chatId, {
        interactive: {
            body,
            footer: 'LAG BOT · Sistema de vinculación',
            nativeFlow: {
                buttons: [{
                    type: 'cta_copy',
                    text: '🌴 Copiar codigo',
                    code: String(code),
                }],
            },
        },
    }, { quoted });
}

// Espera únicamente la generación del código, pero mantiene el observador activo
// para comunicar también los eventos posteriores (open o cierre).
export function waitForPairingCode(start) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let timer;

        const finish = (error, value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(value);
        };

        timer = setTimeout(() => {
            finish(new Error('No llegó el código de vinculación. Vuelve a intentarlo.'));
        }, 100_000);

        Promise.resolve()
            .then(() => start(update => {
                if (update?.status === 'pairing-code') {
                    finish(null, update.code);
                } else if (update?.status === 'pairing-error') {
                    finish(update.error || new Error('No se pudo generar el código.'));
                } else if (update?.status === 'logged-out') {
                    const detail = update.error || 'WhatsApp cerró la conexión.';
                    const code = update.statusCode ? ` (código ${update.statusCode})` : '';
                    finish(new Error(`La sesión se cerró durante la vinculación: ${detail}${code}`));
                }
            }))
            .catch(error => finish(error));
    });
}
