import { getCatalog, getUserProgress, countUnlocked } from '../../lib/achievementSystem.js';

const handler = async (msg, { conn, args }) => {
    const chatId = msg.key.remoteJid;
    const jid = msg.key.participant || chatId;
    const progress = await getUserProgress(jid);
    const catalog = await getCatalog();
    const earned = Object.entries(progress.logros || {})
        .map(([id, date]) => ({ achievement: catalog.find(item => item.id === id), date }))
        .filter(item => item.achievement)
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    const page = Math.max(1, Number(args[0]) || 1);
    const perPage = 10;
    const pages = Math.max(1, Math.ceil(earned.length / perPage));
    const current = Math.min(page, pages);
    const slice = earned.slice((current - 1) * perPage, current * perPage);
    const body = slice.length
        ? slice.map(({ achievement }, index) => `《✿》 *${(current - 1) * perPage + index + 1}. ${achievement.nombre}*\n   ${achievement.descripcion}`).join('\n\n')
        : 'Todavía no conseguiste logros. ¡Empieza participando!';

    return conn.sendMessage(chatId, {
        text: `《✿》 TUS LOGROS\nConseguidos: ${countUnlocked(progress)}/${catalog.length}\nNivel: ${progress.nivel} · XP: ${progress.xp}\n\n${body}\n\nPágina ${current}/${pages}. Usa .mislogros ${Math.min(current + 1, pages)} para avanzar.`
    }, { quoted: msg });
};

handler.command = ['mislogros'];
handler.tags = ['logros'];
handler.help = ['mislogros', 'mis logros', 'mislogros <página>'];
handler.description = 'Consulta tus logros conseguidos';

export default handler;
