export const PAIRING_STEPS = [
    '『1』☞ Abre WhatsApp en tu teléfono',
    '『2』☞ Ve a Ajustes/Configuración',
    '『3』☞ Entra en Dispositivos vinculados',
    '『4』☞ Pulsa Vincular un dispositivo',
    '『5』☞ Selecciona Vincular con número de teléfono',
    '『6』☞ Introduce el código y confirma.',
].join('\n');

export async function sendPairingCode(conn, chatId, code, quoted, label = 'SUB-BOT') {
    const body = [
        `*◢ CONEXIÓN - ${label} ◣*`,
        '',
        `《✿》 Tu código de vinculación es: *${code}*`,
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

export function waitForPairingCode(start) {
    return new Promise(async (resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error('No llegó el código de vinculación. Vuelve a intentarlo.'));
        }, 65_000);
        const finish = (error, value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            error ? reject(error) : resolve(value);
        };
        try {
            await start(update => {
                if (update.status === 'pairing-code') finish(null, update.code);
                else if (update.status === 'pairing-error') finish(update.error || new Error('No se pudo generar el código.'));
                else if (update.status === 'logged-out') {
                    const detail = update.error || 'WhatsApp cerró la conexión.';
                    const code = update.statusCode ? ` (código ${update.statusCode})` : '';
                    finish(new Error(`La sesión se cerró durante la vinculación: ${detail}${code}`));
                }
            });
        } catch (error) {
            finish(error);
        }
    });
}
