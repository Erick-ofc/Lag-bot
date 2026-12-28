import {
  getEconomy,
  economyDisabled,
  formatDuration,
  randomItem,
} from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user;
  const now = Date.now();
  if (now < u.lastfish)
    return e.reply(
      `《✧》 Espera *${formatDuration(u.lastfish - now)}* para volver a pescar.`,
    );
  const stamina = Math.floor(Math.random() * 5) + 1;
  if (u.stamina < stamina)
    return e.reply(
      `《✧》 No tienes suficiente energía. Usa *${e.prefix}heal*.`,
    );
  u.stamina -= stamina;
  u.lastfish = now + 8 * 60000;
  let text;
  const roll = Math.random();
  if (roll < 0.55) {
    const reward = Math.floor(Math.random() * 2001) + 4000;
    u.coins = (u.coins || 0) + reward;
    text = `¡Buena pesca! Ganaste *¥${reward.toLocaleString()} ${e.currency}*.`;
  } else if (roll < 0.85) {
    const reward = Math.floor(Math.random() * 1501) + 2000;
    u.coins = (u.coins || 0) + reward;
    text = `La jornada salió bien: ganaste *¥${reward.toLocaleString()} ${e.currency}*.`;
  } else
    text = randomItem([
      "El agua estuvo tranquila, pero hoy no hubo capturas.",
      "Los peces no se acercaron; puedes volver a intentarlo más tarde.",
      "Disfrutaste de una tarde junto al río.",
    ]);
  await e.save();
  return e.reply(`「✿」 ${text}`);
};
handler.command = ["pescar", "fish"];
handler.help = ["fish"];
handler.tags = ["economy"];
handler.description = "Ganar monedas pescando.";
export default handler;
