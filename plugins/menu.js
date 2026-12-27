const CATEGORY_NAMES = {
    main: 'Generales',
    general: 'Generales',
    info: 'Información',
    herramientas: 'Herramientas',
    tools: 'Herramientas',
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
    nsfw: 'Contenido restringido',
};

const clean = value => String(value || '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');

const getAccessiblePlugins = (plugins, isOwner, isBotOwner) => {
    const unique = new Set();
    const result = [];

    for (const [name, plugin] of plugins.entries()) {
        if (unique.has(plugin)) continue;
        unique.add(plugin);

        const tags = Array.isArray(plugin.tags) ? plugin.tags.map(tag => String(tag).toLowerCase()) : [];
        if (tags.includes('owner') && !isOwner) continue;
        if (tags.includes('socket-owner') && !isBotOwner) continue;

        const commands = Array.isArray(plugin.command) ? plugin.command : [name];
        const canonical = String(plugin.help?.[0] || commands[0] || name).toLowerCase();
        const aliases = commands.map(String).filter(command => command.toLowerCase() !== canonical);

        result.push({
            plugin,
            tags,
            canonical,
            aliases,
            description: plugin.description || 'Comando disponible',
        });
    }

    return result;
};

const sendList = async (conn, chatId, quoted, content, footer, buttonText, rows) => {
    try {
        return await conn.sendMessage(chatId, {
            text: content,
            footer,
            buttonText,
            sections: [{ title: 'LAG BOT', rows }],
        }, { quoted });
    } catch (error) {
        console.error('[LAG BOT] No se pudo enviar el menú interactivo:', error.message);
        return null;
    }
};

const handler = async (msg, { conn, plugins, isOwner, isBotOwner, config, args = [], pushName = 'Usuario' }) => {
    const chatId = msg.key.remoteJid;
    const prefix = Array.isArray(config.prefix) && config.prefix.length ? config.prefix : ['.'];
    const botName = config.nombre || config.name || 'LAG BOT';
    const botType = config.tipo || config.type || 'Bot';
    const accessible = getAccessiblePlugins(plugins, isOwner, isBotOwner);
    const grouped = new Map();

    for (const item of accessible) {
        const permissionTag = item.tags.includes('owner')
            ? 'owner'
            : item.tags.includes('socket-owner')
                ? 'socket-owner'
                : null;
        const tags = item.tags.filter(tag => !['owner', 'socket-owner'].includes(tag));
        const category = permissionTag || tags[0] || 'general';
        if (!grouped.has(category)) grouped.set(category, []);
        grouped.get(category).push(item);
    }

    const subcommand = String(args[0] || '').toLowerCase();
    if (subcommand === 'categoria' && args[1]) {
        const category = clean(args[1]);
        const entries = grouped.get(category);
        if (!entries?.length) {
            return conn.sendMessage(chatId, {
                text: '《✧》 Esa categoría no está disponible para tu usuario. Escribe .menu para volver.',
            }, { quoted: msg });
        }

        const label = CATEGORY_NAMES[category] || category.replace(/[-_]/g, ' ').toUpperCase();
        const lines = [
            `『✿』 ${label.toUpperCase()}`,
            '',
            ...entries.map(item => {
                const aliasText = item.aliases.length ? ` | Alias: ${item.aliases.map(alias => prefix[0] + alias).join(', ')}` : '';
                return `『✧』 ${prefix[0]}${item.canonical}${aliasText}\\n${item.description}`;
            }),
            '',
            '『❀』 Usa el botón para volver a las categorías.',
        ];

        const back = await sendList(
            conn, chatId, msg, lines.join('\\n'), 'LAG System',
            'Volver',
            [{ title: 'Navegación', rows: [{ title: '『✧』 Volver a categorías', rowId: `${prefix[0]}menu categorias`, description: 'Ver todas las categorías disponibles' }] }]
        );
        if (back) return back;
        return conn.sendMessage(chatId, { text: lines.join('\\n') }, { quoted: msg });
    }

    if (subcommand === 'categorias') {
        const rows = [...grouped.entries()].map(([key, entries]) => ({
            title: `『✿』 ${CATEGORY_NAMES[key] || key.replace(/[-_]/g, ' ').toUpperCase()}`,
            rowId: `${prefix[0]}menu categoria ${clean(key)}`,
            description: `${entries.length} ${entries.length === 1 ? 'comando' : 'comandos'} disponibles`,
        }));
        const sent = await sendList(
            conn, chatId, msg,
            '『✧』 Selecciona la categoría que quieres consultar.',
            'Powered by Lag System',
            'Ver categorías',
            rows
        );
        if (sent) return sent;
        return conn.sendMessage(chatId, {
            text: ['『✧』 CATEGORÍAS', ...rows.map(row => `• ${row.title}: ${row.rowId}`)].join('\\n'),
        }, { quoted: msg });
    }

    const greeting = [
        `『✧』Hola @${String(msg.key.participant || chatId).split('@')[0]}, soy ${botName} ${botType}`,
        'Aquí tienes la lista de comandos a tu disposición.',
        '',
        `『✿』Comandos: ${accessible.length}`,
        `『❀』Prefijos: (${prefix.map(item => `'${item}'`).join(' · ')})`,
        '',
        'Powered by Lag System',
    ].join('\\n');

    const sent = await sendList(
        conn, chatId, msg, greeting, 'Powered by Lag System',
        'Seleccionar categoría',
        [{ title: 'Menú', rows: [{ title: '『✧』 Seleccionar categoría', rowId: `${prefix[0]}menu categorias`, description: 'Explora los comandos por categoría' }] }]
    );
    if (sent) return sent;

    return conn.sendMessage(chatId, {
        text: greeting + '\\n\\n' + [...grouped.keys()].map(key =>
            `• ${CATEGORY_NAMES[key] || key}: ${prefix[0]}menu categoria ${clean(key)}`
        ).join('\\n'),
        mentions: [msg.key.participant || chatId],
    }, { quoted: msg });
};

handler.command = ['menu', 'help', 'ayuda'];
handler.tags = ['main'];
handler.help = ['menu'];
handler.description = 'Muestra el menú interactivo de comandos según tus permisos';

export default handler;
