const handler = async (message, ctx) => {
    const chatId = message.key?.remoteJid;
    const choice = String(ctx.args?.[0] || '').trim().toLowerCase();

    if (!chatId) return;

    if (!['red', 'black'].includes(choice)) {
        return ctx.conn.sendMessage(chatId, {
            text: '《✧》 Elige un color: *red* o *black*.\nUso: .rt red  |  .rt black',
        }, { quoted: message });
    }

    // Una sola extracción binaria: cada color tiene exactamente 1 de 2 resultados.
    const result = Math.random() < 0.5 ? 'red' : 'black';
    const won = choice === result;

    return ctx.conn.sendMessage(chatId, {
        text: [
            '《✿》 *RULETA RED / BLACK*',
            '',
            `Elegiste: *${choice.toUpperCase()}*`,
            `Resultado: *${result.toUpperCase()}*`,
            '',
            won ? '《✓》 ¡Coincidió tu color!' : '《✧》 Esta vez salió el otro color.',
            '',
            '*Probabilidades:*',
            'RED: 50 %',
            'BLACK: 50 %',
            '',
            '_Minijuego aleatorio sin apuestas ni movimientos de monedas._',
        ].join('\n'),
    }, { quoted: message });
};

handler.command = ['roulette', 'rt'];
handler.help = ['rt red', 'rt black'];
handler.tags = ['economy'];
handler.description = 'Minijuego de colores con dos resultados equiprobables: red y black.';
export default handler;
