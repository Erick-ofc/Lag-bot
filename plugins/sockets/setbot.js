import { askText, setPromptHandler } from '../../system/promptManager.js';
import { saveBotConfig } from '../../system/sessionConfig.js';
import { saveFunctionConfig } from '../../system/intdb.js';

const menu = [
    { title: 'Prefijos', id: 'prefix', description: 'Configura entre 1 y 3 prefijos' },
    { title: 'Antilink', id: 'antilink', description: 'WhatsApp, todas las plataformas o personalizado' },
    { title: 'Antiprivado', id: 'antiprivate', description: 'Bloquea privados de números que no estén en la agenda' },
    { title: 'Nombre del bot', id: 'name', description: 'Cambia el nombre visible' },
    { title: 'Moneda', id: 'currency', description: 'Cambia la moneda del bot' },
    { title: 'Banner', id: 'banner', description: 'Cambia la imagen del panel' },
    { title: 'Modo Self', id: 'self', description: 'Permite comandos enviados desde la propia cuenta' },
    { title: 'Reenviado del canal', id: 'reenviadochannel', description: 'Muestra u oculta el origen del canal en las respuestas' },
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

async function saveFunction(context, updates) {
    const tipo = sessionContext(context.config.tipo);
    const sessionPath = tipo === 'principal' ? 'principal' : `${tipo}/${context.sessionId}`;
    const saved = await saveFunctionConfig(sessionPath, updates);
    Object.assign(context.config, saved);
    return saved;
}

async function prompt(context, conn, msg, question, onAnswer, options = [], ttlMs = 2 * 60 * 1000) {
    const key = context.promptSenderKey || context.senderJid;
    await askText({ sock: conn, chatId: msg.key.remoteJid, senderKey: key, sessionKey: context.sessionKey, question, options, quoted: msg, ttlMs });
    setPromptHandler({
        sessionKey: context.sessionKey,
        chatId: msg.key.remoteJid,
        senderKey: key,
        senderAliases: context.promptSenderAliases || [],
        onAnswer,
    });
}

const handler = async (msg, { conn, config, isBotOwner, sessionId, ...context }) => {
    const chatId = msg.key.remoteJid;
    if (!isBotOwner) return conn.sendMessage(chatId, { text: '《✧》 Este comando es solo para el dueño de este socket' }, { quoted: msg });

    const botName = config.nombre || config.name || 'LAG BOT';
    const panelMessage = {
        interactive: {
            body: `Ξ《❀》 *panel de configuración de ${botName}*\nAquí puedes configurar tu bot desde el botón de abajo, gracias por ser parte del sistema de bots de lag system - locos y asociados`,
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

    if (config.banner && /^https?:/i.test(config.banner)) {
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
            text: `Ξ《❀》 *panel de configuración de ${botName}*\nAquí puedes configurar tu bot desde el botón de abajo, gracias por ser parte del sistema de bots de lag system - locos y asociados\n\n《✧》 No se pudo cargar el selector interactivo.`,
        }, { quoted: msg });
        return;
    }

    // El menú se procesa mediante la respuesta del selector interactivo de WhatsApp.
    const key = context.promptSenderKey || context.senderJid;
    setPromptHandler({
        sessionKey: context.sessionKey,
        chatId,
        senderKey: key,
        senderAliases: context.promptSenderAliases || [],
        onAnswer: async (choice, answerMsg) => {
            const rawChoice = String(choice || '').toLowerCase().trim();
            const selected = menu.find(item => item.id === rawChoice || item.title.toLowerCase() === rawChoice)?.id || rawChoice;
            if (selected === 'prefix') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 Mándame tu prefijo nuevo. Pueden ser varios o uno, tienes (20) segundos para escribirlo. Ejemplo: . # !',
                    async value => {
                        const prefixes = [...new Set(value.trim().split(/[\s,]+/).filter(Boolean))];
                        if (!prefixes.length || prefixes.length > 3 || prefixes.some(item => item.length > 5)) {
                            await conn.sendMessage(chatId, { text: '《✧》 Prefijos no válidos. Envía de 1 a 3 prefijos, de máximo 5 caracteres cada uno.' });
                            return;
                        }
                        await save({ config, sessionId }, { prefix: prefixes });
                        await conn.sendMessage(chatId, { text: `《❀》 Prefijos actualizados: ${prefixes.join('  ')}` });
                    }, [], 20_000);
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
            if (selected === 'currency') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 Escríbeme el nombre de la nueva moneda para este bot, tienes (20) segundos para escribirlo.',
                    async value => {
                        const currency = value.trim();
                        if (!currency || currency.length > 20) {
                            await conn.sendMessage(chatId, { text: '《✧》 Nombre de moneda no válido. Usa entre 1 y 20 caracteres.' });
                            return;
                        }
                        await save({ config, sessionId }, { currency });
                        await conn.sendMessage(chatId, { text: `《❀》 Moneda actualizada: ${currency}` });
                    }, [], 20_000);
                return;
            }
            if (selected === 'name') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 Escríbeme el nuevo nombre para este bot, tienes (20) segundos para escribirlo.',
                    async value => {
                        const nombre = value.trim();
                        if (!nombre || nombre.length > 40) {
                            await conn.sendMessage(chatId, { text: '《✧》 Nombre no válido. Usa entre 1 y 40 caracteres.' });
                            return;
                        }
                        await save({ config, sessionId }, { nombre });
                        await conn.sendMessage(chatId, { text: `《❀》 Nombre del bot actualizado: ${nombre}` });
                    }, [], 20_000);
                return;
            }
            if (selected === 'banner') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 Envíame la URL de tu nuevo banner. Puedes conseguirla enviando una foto al chat y respondiéndola con .tourl; después pega aquí la URL que te devuelva. Tienes (20) segundos para escribirla.',
                    async value => {
                        const banner = value.trim();
                        if (!/^https?:\/\//i.test(banner) || banner.length > 2000) {
                            await conn.sendMessage(chatId, { text: '《✧》 URL no válida. Usa el enlace que te devuelve .tourl.' });
                            return;
                        }
                        await save({ config, sessionId }, { banner });
                        await conn.sendMessage(chatId, { text: '《❀》 Banner actualizado correctamente. Ya aparecerá en el próximo panel.' });
                    }, [], 20_000);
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
                                await conn.sendMessage(chatId, { text: '《✿》 Traducción manual guardada.\nLID: ' + lid + '\nNúmero: ' + phone + '\n\nReinicia el bot para aplicar el cambio.' });
                            });
                    });
                return;
            }
            if (selected === 'antiprivate') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 ¿Quieres activar o desactivar Antiprivado? Solo bloqueará números que no estén guardados en la agenda de esta cuenta. Si la agenda no está sincronizada, no bloqueará a nadie.',
                    async value => {
                        const choice = value.trim().toLowerCase();
                        if (!['on', 'off'].includes(choice)) {
                            await conn.sendMessage(chatId, { text: '《✧》 Opción no válida. Selecciona ON u OFF.' });
                            return;
                        }
                        const enabled = choice === 'on';
                        await saveFunction({ config, sessionId }, { antiprivate: enabled });
                        await conn.sendMessage(chatId, {
                            text: `《✿》 Antiprivado ${enabled ? 'activado' : 'desactivado'} para este bot.${enabled ? '\\nSolo se aplicará cuando la agenda de esta cuenta esté sincronizada.' : ''}`,
                        });
                    }, [
                        { title: 'Activar (ON)', id: 'on' },
                        { title: 'Desactivar (OFF)', id: 'off' },
                    ]);
                return;
            }
            if (selected === 'reenviadochannel') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 ¿Quieres mostrar el reenviado del canal en las respuestas?',
                    async value => {
                        const choice = value.trim().toLowerCase();
                        if (!['on', 'off'].includes(choice)) {
                            await conn.sendMessage(chatId, { text: '《✧》 Opción no válida. Selecciona ON u OFF.' });
                            return;
                        }
                        const enabled = choice === 'on';
                        await saveFunction({ config, sessionId }, { reenviadochannel: enabled });
                        await conn.sendMessage(chatId, {
                            text: `《✿》 Reenviado del canal ${enabled ? 'activado' : 'desactivado'}.${enabled ? '\\nLas respuestas de los comandos mostrarán el canal de origen.' : ''}`,
                        });
                    }, [
                        { title: 'Activar (ON)', id: 'on' },
                        { title: 'Desactivar (OFF)', id: 'off' },
                    ]);
                return;
            }
            if (selected === 'self') {
                await prompt({ ...context, config, sessionId }, conn, answerMsg,
                    '《❀》 ¿Quieres activar o desactivar el Modo Self?',
                    async value => {
                        const choice = value.trim().toLowerCase();
                        if (!['on', 'off'].includes(choice)) {
                            await conn.sendMessage(chatId, { text: '《✧》 Opción no válida. Selecciona ON u OFF.' });
                            return;
                        }
                        const enabled = choice === 'on';
                        await save({ config, sessionId }, { self: enabled });
                        await conn.sendMessage(chatId, {
                            text: `《✿》 Modo Self ${enabled ? 'activado' : 'desactivado'}.${enabled ? '\\nAhora puedes enviar comandos desde la propia cuenta vinculada.' : ''}`,
                        });
                    }, [
                        { title: 'Activar (ON)', id: 'on' },
                        { title: 'Desactivar (OFF)', id: 'off' },
                    ]);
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
