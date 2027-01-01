
const CATEGORY_NAMES = {
    main: 'PRINCIPAL',
    general: 'GENERAL',
    info: 'INFORMACIÓN',
    tools: 'HERRAMIENTAS',
    herramientas: 'HERRAMIENTAS',
    fun: 'DIVERSIÓN',
    juegos: 'JUEGOS',
    game: 'JUEGOS',
    group: 'GRUPO',
    grupos: 'GRUPO',
    admin: 'ADMINISTRACIÓN',
    owner: 'OWNERS',
    'socket-owner': 'MI SOCKET',
    economy: 'ECONOMY',
    economia: 'ECONOMY',
    downloader: 'DESCARGAS',
    download: 'DESCARGAS',
    logros: 'LOGROS',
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
        if (!plugin || unique.has(plugin)) continue;
        unique.add(plugin);

        const tags = Array.isArray(plugin.tags)
            ? plugin.tags.map(tag => String(tag).toLowerCase())
            : [];

        if (tags.includes('owner') && !isOwner) continue;
        if (tags.includes('socket-owner') && !isBotOwner) continue;

        const commands = Array.isArray(plugin.command)
            ? plugin.command
            : [name];

        const canonical = String(
            plugin.help?.[0] || commands[0] || name
        ).toLowerCase();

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
    conn,
    plugins,
    isOwner,
    isBotOwner,
    config,
    args = [],
    pushName = 'Usuario'
}) => {
    const chatId = msg.key.remoteJid;

    const prefixes = Array.isArray(config.prefix) && config.prefix.length
        ? config.prefix
        : ['.'];

    const prefix = prefixes[0];
    const botName = config.nombre || config.name || 'LAG BOT';
    const botType = config.tipo || config.type || 'Principal';

    const accessible = getAccessiblePlugins(
        plugins,
        isOwner,
        isBotOwner
    );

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

        if (!grouped.has(category)) {
            grouped.set(category, []);
        }

        grouped.get(category).push(item);
    }

    const subcommand = String(args[0] || '').toLowerCase();

    const menuHeader = [
        '⊹₊ ˚‧︵︵︵‿₊୨ .🍟. ୧₊‿︵︵︵‧ ˚ ₊⊹',
        `ᯓ★Bot: ${botName}`,
        `ᯓ★Tipo: ${botType}`,
        `ᯓ★user: ${pushName}`,
        `ᯓ★Plugins: ${accessible.length}`,
        `ᯓ★Prefijos: (${prefixes.join(' ')})`,
        '꒷꒦︶꒷︶꒦︶꒦ ๋ .🍟. ⭑꒷꒦︶꒷︶꒦︶',
    ].join('\n');

    const welcome = 'ִ ࣪ ˖ ࣪ ᨰꫀᥣᥴ᥆ꩇꫀ. ! ദ്ദി（• ˕ •マ.ᐟ';

    const formatEntries = entries => entries.flatMap(item => {
        const commands = [item.canonical, ...item.aliases]
            .map(command => `${prefix}${command}`)
            .join(' / ');

        return [
            `𖥻 ׁ ׅ ${commands}﹒ ◡◡`,
            `╰┈➤ ${item.description}`
        ];
    });

    const sendText = (body, quoted = msg) =>
        conn.sendMessage(
            chatId,
            { text: body },
            { quoted }
        );

    // MENÚ COMPLETO
    if (subcommand === 'completo') {
        const fullLines = [
            menuHeader,
            '',
            welcome,
            ''
        ];

        for (const [key, entries] of grouped.entries()) {
            const categoryName =
                CATEGORY_NAMES[key] || key.toUpperCase();

            fullLines.push(`────୨ৎ── ${categoryName}`);
            fullLines.push(...formatEntries(entries));
            fullLines.push('');
        }

        return sendText(fullLines.join('\n').trim());
    }

    // MENÚ POR CATEGORÍA
    if (subcommand === 'categoria' && args[1]) {
        const category = clean(args[1]);
        const entries = grouped.get(category);

        if (!entries?.length) {
            return sendText(
                'Ξ✿ Esa categoría no está disponible para tu usuario. Escribe .menu para abrir el menú.'
            );
        }

        const categoryName =
            CATEGORY_NAMES[category] || category.toUpperCase();

        const categoryLines = [
            menuHeader,
            '',
            welcome,
            '',
            `────୨ৎ── ${categoryName}`,
            ...formatEntries(entries)
        ];

        return sendText(categoryLines.join('\n'));
    }

    // BOTÓN DE SELECCIÓN DE CATEGORÍAS
    const categoryRows = [...grouped.entries()].map(([key, entries]) => ({
        title: CATEGORY_NAMES[key] || key.replace(/[-_]/g, ' ').toUpperCase(),
        description: `${entries.length} ${entries.length === 1 ? 'comando' : 'comandos'}`,
        id: `${prefix}menu categoria ${clean(key)}`,
    }));

    const interactive = {
        interactive: {
            body: `${menuHeader}\n\nSelecciona una opción:`,
            footer: 'LAG BOT',
            nativeFlow: {
                buttons: [
                    {
                        name: 'single_select',
                        buttonParamsJson: JSON.stringify({
                            title: 'Seleccionar categoría',
                            sections: [{
                                title: 'Categorías disponibles',
                                rows: categoryRows,
                            }],
                        }),
                    },
                    {
                        name: 'quick_reply',
                        buttonParamsJson: JSON.stringify({
                            display_text: 'Ξ✿ Menú completo',
                            id: `${prefix}menu completo`,
                        }),
                    },
                ],
                messageVersion: 1,
            },
        },
    };

    if (config.banner) {
        interactive.interactive.header = {
            title: botName,
            image: { url: config.banner },
        };
    }

    try {
        return await conn.sendMessage(
            chatId,
            interactive,
            { quoted: msg }
        );
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el menú interactivo:', error);

        return sendText(
            `${menuHeader}\n\n` +
            'Selecciona una opción:\n' +
            `${prefix}menu completo — Ver todos los comandos\n` +
            `${prefix}menu categoria nombre — Ver una categoría`
        );
    }
};

handler.command = ['menu', 'help', 'ayuda'];
handler.tags = ['main'];
handler.help = ['menu'];
handler.description = 'Muestra el menú con selector de categorías y menú completo';

export default handler;
