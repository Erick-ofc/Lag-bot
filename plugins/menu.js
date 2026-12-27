const handler = async (msg, { conn, plugins, isOwner, isBotOwner, config }) => {
    const chatId = msg.key.remoteJid;
    const unique = new Set();
    const sections = new Map();

    for (const [name, plugin] of plugins.entries()) {
        if (unique.has(plugin)) continue;
        unique.add(plugin);

        const tags = Array.isArray(plugin.tags) ? plugin.tags : [];
        const ownerOnly = tags.includes('owner');
        const socketOnly = tags.includes('socket-owner');

        if (ownerOnly && !isOwner) continue;
        if (socketOnly && !isBotOwner) continue;

        const title = tags.includes('owner')
            ? '《✧》 ADMINISTRACIÓN'
            : tags.includes('socket-owner')
                ? '《✧》 MI SOCKET'
                : '《✧》 COMANDOS';

        if (!sections.has(title)) sections.set(title, []);
        const commands = Array.isArray(plugin.help) && plugin.help.length
            ? plugin.help
            : [name];
        const description = plugin.description || 'Comando disponible';
        sections.get(title).push(...commands.map(command => `• ${config.prefix?.[0] || '.'}${command} — ${description}`));
    }

    const lines = [
        `《✿》 ${config.nombre || 'LAG BOT'} · MENÚ`,
        '',
        `《✧》 Sesión: ${config.tipo || 'Bot'}`,
        isOwner ? '《✓》 Acceso de owner' : isBotOwner ? '《✓》 Dueño de este socket' : '《✧》 Usuario',
        ''
    ];

    for (const [title, commands] of sections) {
        lines.push(title, ...commands, '');
    }

    lines.push('《✿》 Usa el prefijo de tu bot para ejecutar un comando.');
    return conn.sendMessage(chatId, { text: lines.join('\n').trim() }, { quoted: msg });
};

handler.command = ['menu', 'help', 'ayuda'];
handler.tags = ['main'];
handler.help = ['menu'];
handler.description = 'Muestra los comandos disponibles según tus permisos';

export default handler;
