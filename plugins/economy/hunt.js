import { getEconomy, economyDisabled, formatDuration } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now();
  if (now < u.lasthunt)
    return e.reply(
      `《✧》 Espera *${formatDuration(u.lasthunt - now)}* antes de volver a explorar.`,
    );
  const stamina = Math.floor(Math.random() * 5) + 1;
  if (u.stamina < stamina)
    return e.reply(
      `《✧》 No tienes suficiente stamina. Usa *${e.prefix}heal*.`,
    );
  u.stamina -= stamina;
  u.lasthunt = now + 15 * 60000;
  let text;
  const roll = Math.random();
  if (roll < 0.4) {
    const reward = Math.floor(Math.random() * 3001) + 7000;
    u.coins = (u.coins || 0) + reward;
    text = `Exploraste el bosque y encontraste suministros: ganaste *¥${reward.toLocaleString()} ${e.currency}*.`;
  } else if (roll < 0.7)
    text =
      "Encontraste huellas y observaste animales a distancia, sin hallar objetos de valor.";
  else text = "Disfrutaste del paisaje y descubriste una ruta nueva.";
  await e.save();
  return e.reply(`「✿」 ${text}`);
};
handler.command = ["cazar", "hunt"];
handler.help = ["hunt"];
handler.tags = ["economy"];
handler.description = "Explorar la naturaleza y encontrar recompensas.";
export default handler;
