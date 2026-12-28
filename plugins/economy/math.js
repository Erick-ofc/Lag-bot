import { getEconomy, economyDisabled } from "./storage.js";
const active = new Map();
const limits = { facil: 10, medio: 50, dificil: 90 };
const rewards = {
  facil: [500, 1000],
  medio: [1000, 2000],
  dificil: [2000, 3500],
};
const handler = async (message, ctx) => {
  const chatId = message.key?.remoteJid || "",
    sender = ctx.senderJid || ctx.senderOriginalJid || "";
  if (!chatId || !sender) return;
  const key = [
    ctx.sessionKey || ctx.sessionId || "principal",
    chatId,
    sender,
  ].join(":");
  const args = Array.isArray(ctx.args) ? ctx.args : [],
    action = String(args[0] || "").toLowerCase();
  if (action === "check" || action === "respuesta") {
    const game = active.get(key);
    if (!game)
      return ctx.conn.sendMessage(
        chatId,
        {
          text: "《✧》 No tienes un reto activo. Usa .math facil, medio o dificil.",
        },
        { quoted: message },
      );
    const answer = Number(args[1]);
    if (!Number.isFinite(answer))
      return ctx.conn.sendMessage(
        chatId,
        { text: "《✧》 Escribe la respuesta: .math check número" },
        { quoted: message },
      );
    if (answer !== game.answer) {
      game.attempts++;
      if (game.attempts >= 3) {
        active.delete(key);
        return ctx.conn.sendMessage(
          chatId,
          { text: "《✧》 Se acabaron los intentos. Puedes iniciar otro reto." },
          { quoted: message },
        );
      }
      return ctx.conn.sendMessage(
        chatId,
        {
          text: `《✧》 No es correcto. Te quedan ${3 - game.attempts} intentos.`,
        },
        { quoted: message },
      );
    }
    active.delete(key);
    const e = await getEconomy(message, ctx);
    if (await economyDisabled(e)) return;
    const [min, max] = rewards[game.level],
      reward = Math.floor(Math.random() * (max - min + 1)) + min;
    e.user.coins = (e.user.coins || 0) + reward;
    await e.save();
    return e.reply(
      `《✓》 ¡Respuesta correcta! Ganaste *+¥${reward.toLocaleString()} ${e.currency}*.`,
    );
  }
  if (!limits[action])
    return ctx.conn.sendMessage(
      chatId,
      {
        text: "《✧》 Dificultades: .math facil, medio o dificil. Responde con .math check número.",
      },
      { quoted: message },
    );
  const max = limits[action],
    a = Math.floor(Math.random() * max) + 1,
    b = Math.floor(Math.random() * max) + 1,
    op = ["+", "-", "×"][Math.floor(Math.random() * 3)],
    answer = op === "+" ? a + b : op === "-" ? a - b : a * b;
  active.set(key, { answer, level: action, attempts: 0 });
  return ctx.conn.sendMessage(
    chatId,
    {
      text: `《✩》 Reto de matemáticas (${action})\n\n* ${a} ${op} ${b} = ?*\n\nTienes 3 intentos. Responde con: .math check número\n_Sin apuestas ni pérdidas de monedas._`,
    },
    { quoted: message },
  );
};
handler.command = ["math", "mates"];
handler.help = [
  "math facil",
  "math medio",
  "math dificil",
  "math check número",
];
handler.tags = ["economy"];
handler.description = "Resolver retos de matemáticas sin apuestas.";
export default handler;
