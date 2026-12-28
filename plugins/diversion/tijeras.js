// Autor: Adriano · soy Adriano
const FIRMA = '\n\n> soyAdrianoMX';
// el handler ejecuta el id del botón como si fuera un comando escrito.
async function enviarBotones(conn, msg, body, buttons, mentions = []) {
    const chatId = msg.key.remoteJid;
    try {
        return await conn.sendMessage(chatId, {
            interactive: {
                body: body + FIRMA,
                footer: 'LAG BOT · Powered by Lag System • 🌩️',
                nativeFlow: { buttons },
            },
            ...(mentions.length ? { mentions } : {}),
        }, { quoted: msg });
    } catch {
        const opciones = buttons.filter(b => b.type === 'quick_reply')
            .map(b => `• ${b.text}: *${b.id}*`).join('\n');
        return conn.sendMessage(chatId, {
            text: body + (opciones ? `\n\n${opciones}` : '') + FIRMA,
            ...(mentions.length ? { mentions } : {}),
        }, { quoted: msg });
    }
}
const boton = (id, text) => ({ type: 'quick_reply', id, text });

const OPCIONES = [
    { nombre: 'piedra', emoji: '🪨', ganaA: 'tijera' },
    { nombre: 'papel', emoji: '📄', ganaA: 'piedra' },
    { nombre: 'tijera', emoji: '✂️', ganaA: 'papel' },
];

const handler = async (msg, { conn, args = [], prefix = '.' }) => {
    const botones = OPCIONES.map(o => boton(`${prefix}ppt ${o.nombre}`, `${o.emoji} ${o.nombre[0].toUpperCase() + o.nombre.slice(1)}`));
    const eleccion = String(args[0] || '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const jugador = OPCIONES.find(o => o.nombre === eleccion || o.nombre + 's' === eleccion);
    if (!jugador) return enviarBotones(conn, msg, '✊ *PIEDRA, PAPEL O TIJERA*\nElige tu jugada:', botones);

    const bot = OPCIONES[Math.floor(Math.random() * OPCIONES.length)];
    const resultado = jugador.nombre === bot.nombre
        ? '🤝 ¡Empate!'
        : jugador.ganaA === bot.nombre ? '🎉 ¡Ganaste!' : '🤖 Gané yo. ¡Otra vez!';
    return enviarBotones(conn, msg,
        `✊ *PIEDRA, PAPEL O TIJERA*\n\n${jugador.emoji} Tú: *${jugador.nombre}*\n${bot.emoji} Bot: *${bot.nombre}*\n\n${resultado}\n\n¿Otra ronda?`,
        botones);
};

handler.command = ['ppt', 'piedrapapeltijera'];
handler.tags = ['fun'];
handler.help = ['ppt'];
handler.description = 'Piedra, papel o tijera contra el bot, con botones';

export default handler;
