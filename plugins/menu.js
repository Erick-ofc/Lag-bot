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
    owner: 'Owners',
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
        if (!plugin || unique.has(plugin)) continue;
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
    const menuHeader = [
        '╭─◢ *MENU DEL BOT* ◣',
        `║『✏️』Bot: ${botName}`,
        `║『🫟』Tipo: ${botType}`,
        `║『🏮』user: ${pushName}`,
        `║『🌱』Plugins: ${accessible.length}`,
        `║『🌾』Prefijos: (${prefixes.join(' ')})`,
        '╰────',
    ].join('\\n');

    const formatEntries = entries => entries.flatMap(item => {
        const commands = [item.canonical, ...item.aliases]
            .map(command => `#${command}`)
            .join(' ');
        return [`║${commands}`, `║✐ ${item.description}`];
    });

    const sendText = (body, quoted = msg) =>
        conn.sendMessage(chatId, { text: body }, { quoted });

    if (subcommand === 'completo') {
        const fullLines = [menuHeader.replace('╰────', '╰──────')];

        for (const [key, entries] of grouped.entries()) {
            fullLines.push(`╭─ *categoría: ${key}*`);
            fullLines.push(...formatEntries(entries));
            fullLines.push('╰──────');
        }

        return sendText(fullLines.join('\\n'));
    }

    if (subcommand === 'categoria' && args[1]) {
        const category = clean(args[1]);
        const entries = grouped.get(category);

        if (!entries?.length) {
            return sendText('《✧》 Esa categoría no está disponible para tu usuario. Escribe .menu para abrir el menú.');
        }

        const categoryLines = [
            menuHeader.replace('╰────', '╰──────'),
            `╭─ *categoría: ${category}*`,
            ...formatEntries(entries),
            '╰──────',
        ];

        return sendText(categoryLines.join('\\n'));
    }

    const page = subcommand === 'pagina'
        ? Math.max(1, Number.parseInt(args[1], 10) || 1)
        : 1;
    const categories = [...grouped.entries()];
    const pageSize = 8;
    const start = (page - 1) * pageSize;
    const pageCategories = categories.slice(start, start + pageSize);

    if (subcommand === 'pagina' && start >= categories.length) {
        return sendText('《✧》 Esa página del menú no existe. Escribe .menu para volver al inicio.');
    }

    const rows = [{
        title: 'Menú completo',
        description: 'Ver todos los comandos y categorías',
        id: `${prefix}menu completo`,
    }, ...pageCategories.map(([key, entries]) => ({
        title: CATEGORY_NAMES[key] || key.replace(/[-_]/g, ' ').toUpperCase(),
        description: `${entries.length} ${entries.length === 1 ? 'comando' : 'comandos'}`,
        id: `${prefix}menu categoria ${clean(key)}`,
    }))];

    if (start + pageSize < categories.length) {
        rows.push({
            title: 'Siguiente página',
            description: 'Ver más categorías',
            id: `${prefix}menu pagina ${page + 1}`,
        });
    } else if (page > 1) {
        rows.push({
            title: 'Página anterior',
            description: 'Volver a las categorías anteriores',
            id: `${prefix}menu pagina ${page - 1}`,
        });
    }

    try {
        // El mensaje de lista clásico es más compatible que single_select native-flow
        // y sus respuestas llegan como listResponseMessage.
        if (config.banner && page === 1) {
            await conn.sendMessage(chatId, {
                image: { url: config.banner },
                caption: `${menuHeader}\\n© Locos y asociados\\nPowered by lag system`,
            }, { quoted: msg });
        }

        return await conn.sendMessage(chatId, {
            text: page === 1
                ? 'Selecciona una opción para explorar el menú:'
                : `Categorías del menú · Página ${page}`,
            title: botName,
            footer: 'Powered by Lag System',
            buttonText: 'Seleccionar categoría',
            sections: [{
                title: 'Categorías disponibles',
                rows,
            }],
        }, { quoted: msg });
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el menú de lista:', error);
        return sendText(
            `${menuHeader}\\n© Locos y asociados\\nPowered by lag system\\n\\nEscribe .menu completo para ver todos los comandos.`
        );
    }
};

handler.command = ['menu', 'help', 'ayuda'];
handler.tags = ['main'];
handler.help = ['menu'];
handler.description = 'Muestra el menú de comandos con selector de categorías';

export default handler;
