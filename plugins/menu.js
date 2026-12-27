const CATEGORY_NAMES = {
    main: 'Main',
    general: 'Generales',
    info: 'Información',
    tools: 'Herramientas',
    herramientas: 'Herramientas',
    fun: 'Diversión',
    juegos: 'Juegos',
    game: 'Juegos',
    group: 'Grupos',
    grupos: 'Grupos',
    admin: 'Administración',
    owner: 'Administración',
    'socket-owner': 'Mi socket',
    economy: 'Economía',
    economia: 'Economía',
    downloader: 'Descargas',
    download: 'Descargas',
    logros: 'Logros',
};

const clean = value => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');

function getAccessiblePlugins(plugins, isOwner, isBotOwner) {
    const unique = new Set();
    const result = [];

    for (const [name, plugin] of plugins.entries()) {
        if (unique.has(plugin)) continue;
        unique.add(plugin);

        const tags = Array.isArray(plugin.tags)
            ? plugin.tags.map(tag => String(tag).toLowerCase())
            : [];
        if (tags.includes('owner') && !isOwner) continue;
        if (tags.includes('socket-owner') && !isBotOwner) continue;

        const commands = Array.isArray(plugin.command) ? plugin.command : [name];
        const canonical = String(plugin.help?.[0] || commands[0] || name).toLowerCase();
        const aliases = commands
            .map(String)
            .filter(command => command.toLowerCase() !== canonical);

        result.push({
            tags,
            canonical,
            aliases,
            description: plugin.description || 'Comando disponible',
        });
    }

    return result;
}

const handler = async (msg, {
    conn, plugins, isOwner, isBotOwner, config, args = [], pushName = 'Usuario'
}) => {
    const chatId = msg.key.remoteJid;
    const prefixes = Array.isArray(config.prefix) && config.prefix.length
        ? config.prefix
        : ['.'];
    const prefix = prefixes[0];
    const botName = config.nombre || config.name || 'LAG BOT';
    const botType = config.tipo || config.type || 'Bot';
    const accessible = getAccessiblePlugins(plugins, isOwner, isBotOwner);
    const grouped = new Map();

    for (const item of accessible) {
        const restricted = item.tags.includes('owner')
            ? 'owner'
            : item.tags.includes('socket-owner')
                ? 'socket-owner'
                : null;
        const ordinaryTags = item.tags.filter(tag =>
            !['owner', 'socket-owner'].includes(tag)
        );
        const category = restricted || ordinaryTags[0] || 'general';

        if (!grouped.has(category)) grouped.set(category, []);
        grouped.get(category).push(item);
    }

    const subcommand = String(args[0] || '').toLowerCase();

    if (subcommand === 'categoria' && args[1]) {
        const category = clean(args[1]);
        const entries = grouped.get(category);

        if (!entries?.length) {
            return conn.sendMessage(chatId, {
                text: '『✧』 Esa categoría no está disponible para tu usuario. Escribe .menu para volver.',
            }, { quoted: msg });
        }

        const label = CATEGORY_NAMES[category]
            || category.replace(/[-_]/g, ' ').toUpperCase();
        const lines = [
            `『✿』 ${label.toUpperCase()}`,
            '',
            ...entries.map(item => {
                const aliasText = item.aliases.length
                    ? ` | Alias: ${item.aliases.map(alias => prefix + alias).join(', ')}`
                    : '';
                return `『✧』 ${prefix}${item.canonical}${aliasText}\n${item.description}`;
            }),
            '',
            '『❀』 Powered by Lag System',
        ];

        return conn.sendMessage(chatId, {
            interactive: {
                body: lines.join('\n'),
                footer: 'LAG BOT · Powered by Lag System',
                nativeFlow: {
                    buttons: [{
                        type: 'quick_reply',
                        id: `${prefix}menu categorias`,
                        text: 'Volver a categorías',
                    }],
                },
            },
        }, { quoted: msg });
    }

    if (subcommand === 'categorias') {
        const rows = [...grouped.entries()].map(([key, entries]) => ({
            title: `『✿』 ${CATEGORY_NAMES[key] || key.toUpperCase()}`,
            id: `${prefix}menu categoria ${clean(key)}`,
            description: `${entries.length} ${entries.length === 1 ? 'comando' : 'comandos'}`,
        }));

        return conn.sendMessage(chatId, {
            list: {
                title: 'Categorías de LAG BOT',
                body: '『✧』 Selecciona la categoría que quieres consultar.',
                footer: 'Powered by Lag System',
                buttonText: 'Seleccionar categoría',
                sections: [{
                    title: '『✿』 Categorías disponibles',
                    rows,
                }],
            },
        }, { quoted: msg });
    }

    const senderJid = msg.key.participant || chatId;
    const greeting = [
        `『✧』Hola @${String(senderJid).split('@')[0]}, soy ${botName} ${botType}`,
        'Aquí tienes la lista de comandos a tu disposición.',
        '',
        `『✿』Comandos: ${accessible.length}`,
        `『❀』Prefijos: (${prefixes.map(item => `'${item}'`).join(' · ')})`,
        '',
        'Powered by Lag System',
    ].join('\n');

    const categoryRows = [...grouped.entries()].map(([key, entries]) => ({
        title: CATEGORY_NAMES[key] || key.replace(/[-_]/g, ' ').toUpperCase(),
        description: `${entries.length} ${entries.length === 1 ? 'comando' : 'comandos'}`,
        id: `${prefix}menu categoria ${clean(key)}`,
    }));

    const interactive = {
        interactive: {
            body: greeting,
            footer: 'Powered by Lag System',
            nativeFlow: {
                buttons: [{
                    type: 'single_select',
                    paramsJson: JSON.stringify({
                        title: 'Seleccionar categoría',
                        sections: [{
                            title: 'Categorías disponibles',
                            rows: categoryRows,
                        }],
                    }),
                }],
            },
        },
        mentions: [senderJid],
    };

    if (config.banner) {
        interactive.interactive.header = {
            title: botName,
            image: { url: config.banner },
        };
    }

    try {
        return await conn.sendMessage(chatId, interactive, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el menú interactivo:', error);
        // Fallback legible si WhatsApp rechaza el formato interactivo.
        return conn.sendMessage(chatId, {
            text: greeting + '\\n\\n《✧》 No se pudo cargar el selector interactivo.',
            mentions: [senderJid],
        }, { quoted: msg });
    }
};

handler.command = ['menu', 'help', 'ayuda'];
handler.tags = ['main'];
handler.help = ['menu'];
handler.description = 'Muestra el menú interactivo de comandos según tus permisos';

export default handler;
