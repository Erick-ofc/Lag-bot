const handler = async (message, ctx) => {
  const chatId = message.key?.remoteJid;
  if (!chatId) return;
  const options = ["piedra", "papel", "tijera"];
  const choice = String(ctx.args?.[0] || "")
    .trim()
    .toLowerCase();
  if (!options.includes(choice)) {
    return ctx.conn.sendMessage(
      chatId,
      {
        text: `《✧》 Usa: ${ctx.prefix || "."}ppt piedra | papel | tijera\n_Minigame sin apuestas ni cambios de monedas._`,
      },
      { quoted: message },
    );
  }
  const bot = options[Math.floor(Math.random() * options.length)];
  const result =
    choice === bot
      ? "Empate."
      : (choice === "piedra" && bot === "tijera") ||
          (choice === "papel" && bot === "piedra") ||
          (choice === "tijera" && bot === "papel")
        ? "¡Ganaste la ronda!"
        : "Esta ronda la ganó el bot.";
  return ctx.conn.sendMessage(
    chatId,
    {
      text: `《✿》 *PIEDRA, PAPEL O TIJERA*\n\nTu elección: *${choice}*\nMi elección: *${bot}*\n\n${result}\n\n_Sin apuestas ni movimientos de monedas._`,
    },
    { quoted: message },
  );
};
handler.command = ["ppt"];
handler.help = ["ppt piedra", "ppt papel", "ppt tijera"];
handler.tags = ["economy"];
handler.description = "Piedra, papel o tijera sin apuestas.";
export default handler;
