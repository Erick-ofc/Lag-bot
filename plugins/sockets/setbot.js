import { askText, setPromptHandler } from '../../system/promptManager.js';
import { saveBotConfig } from '../../system/sessionConfig.js';

const menu = [
    { title: 'Prefijos', id: 'prefix', description: 'Configura entre 1 y 3 prefijos' },
    { title: 'Antilink', id: 'antilink', description: 'WhatsApp, todas las plataformas o personalizado' },
    { title: 'Nombre del bot', id: 'name', description: 'Cambia el nombre visible' },
    { title: 'Moneda', id: 'currency', description: 'Cambia la moneda del bot' },
    { title: 'Banner', id: 'banner', description: 'Cambia la imagen del panel' },
    { title: 'Modo Self', id: 'self', description: 'Permite comandos enviados desde la propia cuenta' },
    { title: 'Traductor manual LID', id: 'lidmap', description: 'Asocia una LID con su número para reconocer al botowner' },
];

function sessionContext(tipo) {
    return tipo === 'Principal' ? 'principal' : tipo === 'Main' ? 'main' : tipo === 'Sub' ? 'subbots' : 'premium';
}

async function save(context, updates) {
    const tipo = sessionContext(context.config.tipo);
    const saved = await saveBotConfig(tipo, context.sessionId, updates, context.config);
    Object.assign(context.config, saved);
    return saved;
}

async function prompt(context, conn, msg, question, onAnswer, options = []) {
    const key = context.promptSenderKey || context.senderJid;
    await askText({ sock: conn, chatId: msg.key.remoteJid, senderKey: key, sessionKey: context.sessionKey, question, options, quoted: msg });
    setPromptHandler({
        sessionKey: context.sessionKey,
        chatId: msg.key.remoteJid,
        senderKey: key,
        onAnswer,
    });
}

const handler = async (msg, { conn, config, isBotOwner, sessionId, ...context }) => {
    const chatId = msg.key.remoteJid;
    if (!isBotOwner) return conn.sendMessage(chatId, { text: '《✧》 Este comando es solo para el dueño de este socket' }, { quoted: msg });

    const botName = config.nombre || config.name || 'LAG BOT';
    const panelMessage = {
        interactive: {
            body: `Ξ《❀》 *panel de configuración de ${botName}*\\nAquí puedes configurar tu bot desde el botón de abajo, gracias por ser parte del sistema de bots de lag system - locos y asociados`,
            footer: 'LAG BOT · Powered by Lag System',
            nativeFlow: {
                buttons: [{
                    type: 'single_select',
                    title: 'Configurar mi bot',
                    sections: [{
                        title: 'Opciones de configuración',
                        rows: menu.map(item => ({
                            title: item.title,
                            id: item.id,
                            description: item.description,
                        })),
                    }],
                }],
            },
        },
    };

    if (config.banner && /^https?:\\/\\//i.test(config.banner)) {
        panelMessage.interactive.header = {
            title: botName,
            image: { url: config.banner },
        };
    }

    try {
        await conn.sendMessage(chatId, panelMessage, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el panel interactivo:', error);
        await conn.sendMessage(chatId, {
            text: `Ξ《❀》 *panel de configuración de ${botName}*\\nAquí puedes configurar tu bot desde el botón de abajo, gracias por ser parte del sistema de bots de lag system - locos y asociados\\n\\n《✧》 No se pudo cargar el selector interactivo.`,
        }, { quoted: msg });
        return;
    }

    // El menú se procesa mediante la respuesta del selector interactivo de WhatsApp.
    const key = context.promptSenderKey || context.senderJid;
    setPromptHandler({
        sessionKey: context.sessionKey,
        chatId,
        senderKey: key,
        onAnswer: async (choice, answerMsg) => {
            const selected = choice.toLowerCase().trim();
            if (selected === 'prefix') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg, '¿Cuántos prefijos quieres usar? Escribe 1, 2 o 3.', async countText => {
                    const count = Number(countText.trim());
                    if (![1, 2, 3].includes(count)) {
                        await conn.sendMessage(chatId, { text: 'Cantidad no válida. Vuelve a escribir .setbot y elige Prefijos.' });
                        return;
                    }
                    await prompt({ ...context, config, sessionId }, conn, answerMsg, `Escribe tus ${count} prefijos separados por espacios. Ejemplo: . ! #`, async value => {
                        const prefixes = [...new Set(value.trim().split(/[\s,]+/).filter(Boolean))];
                        if (prefixes.length !== count || prefixes.some(item => item.length > 5)) {
                            await conn.sendMessage(chatId, { text: `Debes escribir exactamente ${count} prefijos (máximo 5 caracteres cada uno).` });
                            return;
                        }
                        await save({ config, sessionId }, { prefix: prefixes });
                        await conn.sendMessage(chatId, { text: `《✿》 Prefijos guardados: ${prefixes.join('  ')}` });
                    });
                });
                return;
            }
            if (selected === 'antilink') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg, 'Configura el antilink. Elige una opción:', async value => {
                    const mode = value.trim().toLowerCase();
                    const modes = { whatsapp: { enabled: true, mode: 'whatsapp' }, todos: { enabled: true, mode: 'all' }, personalizado: { enabled: true, mode: 'custom' }, apagar: { enabled: false, mode: 'whatsapp' } };
                    if (!modes[mode]) return conn.sendMessage(chatId, { text: 'Opción no válida. Usa: whatsapp, todos, personalizado o apagar.' });
                    const antilink = modes[mode];
                    if (mode === 'personalizado') {
                        await prompt({ ...context, config, sessionId }, conn, answerMsg, 'Escribe las plataformas separadas por comas (ejemplo: tiktok, instagram, youtube).', async platforms => {
                            antilink.platforms = platforms.split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
                            await save({ config, sessionId }, { antilink });
                            await conn.sendMessage(chatId, { text: '《✿》 Antilink personalizado guardado.' });
                        });
                    } else {
                        await save({ config, sessionId }, { antilink });
                        await conn.sendMessage(chatId, { text: `《✿》 Antilink: ${antilink.enabled ? antilink.mode : 'apagado'}.` });
                    }
                }, [
                    { title: 'Solo WhatsApp', id: 'whatsapp' },
                    { title: 'Todos los enlaces', id: 'todos' },
                    { title: 'Personalizado', id: 'personalizado' },
                    { title: 'Apagar', id: 'apagar' },
                ]);
                return;
            }
            if (selected === 'name' || selected === 'currency' || selected === 'banner') {
                const field = { name: 'nombre', currency: 'currency', banner: 'banner' }[selected];
                const label = { name: 'nombre del bot', currency: 'moneda', banner: 'URL de imagen del banner' }[selected];
                await prompt({ ...context, config, sessionId }, conn, answerMsg, `Escribe el nuevo ${label}.`, async value => {
                    const clean = value.trim();
                    if (!clean || clean.length > 300) return conn.sendMessage(chatId, { text: 'Valor no válido.' });
                    await save({ config, sessionId }, { [field]: clean });
                    await conn.sendMessage(chatId, { text: `《✿》 ${label} actualizado correctamente.` });
                });
                return;
            }
            if (selected === 'lidmap') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《✿》 Envía la LID exacta que quieres traducir. Ejemplo: 123456789012345@lid',
                    async lidText => {
                        const lid = lidText.trim();
                        if (!/^\d{5,25}@lid$/.test(lid)) return conn.sendMessage(chatId, { text: '《✧》 LID no válida. Debe terminar en @lid.' });
                        await prompt({ ...context, config, sessionId }, conn, answerMsg,
                            'Ahora envía el número telefónico con código de país, solo números. Ejemplo: 54911XXXXXXXX',
                            async phoneText => {
                                const phone = phoneText.replace(/\D/g, '');
                                if (phone.length < 8 || phone.length > 15) return conn.sendMessage(chatId, { text: '《✧》 Número no válido. Usa entre 8 y 15 dígitos.' });
                                const lidMap = { ...(config.lidMap || {}), [lid]: phone };
                                await save({ config, sessionId }, { lidMap });
                                await conn.sendMessage(chatId, { text: '《✿》 Traducción manual guardada.\\nLID: ' + lid + '\\nNúmero: ' + phone + '\\n\\nReinicia el bot para aplicar el cambio.' });
                            });
                    });
                return;
            }
            if (selected === 'self') {
                const enabled = config.self !== true;
                await save({ config, sessionId }, { self: enabled });
                await conn.sendMessage(chatId, { text: `《✿》 Modo Self ${enabled ? 'activado' : 'desactivado'}.${enabled ? '\nAhora puedes enviar comandos desde la propia cuenta vinculada.' : ''}` });
                return;
            }
            await conn.sendMessage(chatId, { text: 'Opción desconocida. Escribe .setbot para abrir el panel.' });
        },
    });
};

handler.command = ['setbot'];
handler.tags = ['socket-owner'];
handler.help = ['setbot'];
handler.description = 'Abre el panel interactivo de configuración del bot';
export default handler;
