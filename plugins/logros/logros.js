import { categorias, getCatalog } from '../../lib/achievementSystem.js';

const handler = async (msg, { conn, args }) => {
    const chatId = msg.key.remoteJid;
    const catalog = await getCatalog();
    const categoryArg = args[0]?.toLowerCase();
    const pageArg = Number(args[1] || (Number.isInteger(Number(args[0])) ? args[0] : 1));
    const page = Math.max(1, Number.isFinite(pageArg) ? pageArg : 1);

    if (!categoryArg) {
        const rows = categorias.map(category => ({
            title: category.nombre,
            description: `${catalog.filter(item => item.categoria === category.id).length} logros`,
            rowId: `.logros ${category.id}`
        }));
        const text = '🏆 *CENTRO DE LOGROS LAG BOT*\\nExplora los 300 logros disponibles. Elige una categoría:';
        if (chatId.endsWith('@s.whatsapp.net')) {
            return conn.sendMessage(chatId, {
                text,
                footer: 'LAG BOT · Sistema de logros',
                title: 'Categorías',
                buttonText: 'Ver categorías',
                sections: [{ title: 'Todas las categorías', rows }]
            }, { quoted: msg });
        }
        return conn.sendMessage(chatId, {
            text: text + '\\n\\n' + categorias.map(c => `• ${c.nombre} — .logros ${c.id}`).join('\\n')
        }, { quoted: msg });
    }

    const category = categorias.find(item => item.id === categoryArg);
    if (!category) {
        return conn.sendMessage(chatId, {
            text: 'Categoría no encontrada. Usa .logros para ver las categorías.'
        }, { quoted: msg });
    }

    const list = catalog.filter(item => item.categoria === category.id);
    const perPage = 8;
    const pages = Math.max(1, Math.ceil(list.length / perPage));
    const current = Math.min(page, pages);
    const slice = list.slice((current - 1) * perPage, current * perPage);
    const body = slice.map((item, index) =>
        `${(current - 1) * perPage + index + 1}. *${item.nombre}*\\n   ${item.descripcion}`
    ).join('\\n\\n');

    return conn.sendMessage(chatId, {
        text: `🏆 *${category.nombre}*\\nPágina ${current}/${pages} · ${list.length} logros\\n\\n${body}\\n\\nSiguiente: .logros ${category.id} ${Math.min(current + 1, pages)}`
    }, { quoted: msg });
};

handler.command = ['logros'];
handler.tags = ['logros'];
handler.help = ['logros', 'logros <categoría> <página>'];
handler.description = 'Explora el catálogo de logros';

export default handler;
