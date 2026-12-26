import { getLeaderboard, countUnlocked, getCatalog } from '../../lib/achievementSystem.js';

const handler = async (msg, { conn }) => {
    const chatId = msg.key.remoteJid;
    const [ranking, catalog] = await Promise.all([getLeaderboard(10), getCatalog()]);
    if (!ranking.length) {
        return conn.sendMessage(chatId, {
            text: '🏆 Todavía no hay usuarios en el ranking de logros.'
        }, { quoted: msg });
    }

    const body = ranking.map((user, index) =>
        `${index + 1}. *${user.nombre || user.jid.split('@')[0]}*\\n   🏅 ${countUnlocked(user)}/${catalog.length} logros · Nivel ${user.nivel || 1}`
    ).join('\\n\\n');

    return conn.sendMessage(chatId, {
        text: `🏆 *TOP LOGROS — LAG BOT*\\n\\n${body}\\n\\nEl ranking se ordena por logros obtenidos; el nivel desempata.`
    }, { quoted: msg });
};

handler.command = ['toplogros'];
handler.tags = ['logros'];
handler.help = ['toplogros'];
handler.description = 'Muestra el ranking de usuarios con más logros';

export default handler;
