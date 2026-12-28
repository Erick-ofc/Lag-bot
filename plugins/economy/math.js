import { runLegacyEconomyPlugin } from './runtime.js';
const active = new Map();
const limits = { facil: 10, medio: 50, dificil: 90 };
const rewardRanges = { facil: [500, 1000], medio: [1000, 2000], dificil: [2000, 3500] };
const handler = async (message, ctx) => {
  const chatId = message.key?.remoteJid || '';
  const args = Array.isArray(ctx.args) ? ctx.args : [];
  const action = String(args[0] || '').toLowerCase();
  if (action === 'check' || action === 'respuesta') {
    const game = active.get(chatId);
    if (!game) return ctx.conn.sendMessage(chatId, { text: '《✧》 No hay un reto activo. Usa .math facil, medio o dificil.' }, { quoted: message });
    const answer = Number(args[1]);
    if (!Number.isFinite(answer)) return ctx.conn.sendMessage(chatId, { text: '《✧》 Escribe la respuesta: .math check número' }, { quoted: message });
    if (answer !== game.answer) {
      game.attempts++;
      if (game.attempts >= 3) {
        active.delete(chatId);
        return ctx.conn.sendMessage(chatId, { text: '《✧》 Se acabaron los intentos. Puedes iniciar otro reto con .math.' }, { quoted: message });
      }
      return ctx.conn.sendMessage(chatId, { text: `《✧》 No es correcto. Te quedan ${3 - game.attempts} intentos.` }, { quoted: message });
    }
    active.delete(chatId);
    const [min, max] = rewardRanges[game.level];
    const reward = Math.floor(Math.random() * (max - min + 1)) + min;
    return runLegacyEconomyPlugin({
      command: ['math'], category: 'economy', description: 'Resolver retos de matemáticas.',
      run: async ({ msg, sock }) => {
        const db = (await import('./runtime.js')).default;
        const user = db.getChatUser(msg.chat, msg.sender);
        db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
        await sock.reply(msg.chat, `《✓》 ¡Respuesta correcta! Ganaste *+${reward.toLocaleString()}*.`, msg);
      }
    }, message, ctx);
  }
  if (!limits[action]) {
    return ctx.conn.sendMessage(chatId, { text: '《✧》 Dificultades: .math facil, .math medio o .math dificil. Para responder: .math check número.' }, { quoted: message });
  }
  const max = limits[action], a = Math.floor(Math.random() * max) + 1, b = Math.floor(Math.random() * max) + 1;
  const op = ['+', '-', '×'][Math.floor(Math.random() * 3)];
  const answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
  active.set(chatId, { answer, level: action, attempts: 0 });
  return ctx.conn.sendMessage(chatId, { text: `《✩》 Reto de matemáticas (${action})\n\n* ${a} ${op} ${b} = ?*\n\nTienes 3 intentos. Responde con: .math check número\n_Sin apuestas ni pérdidas de monedas._` }, { quoted: message });
};
handler.command = ['math', 'mates'];
handler.help = ['math facil', 'math medio', 'math dificil', 'math check número'];
handler.tags = ['economy'];
handler.description = 'Resolver retos de matemáticas sin apuestas.';
export default handler;
