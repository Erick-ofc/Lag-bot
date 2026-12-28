import {
  getEconomy,
  economyDisabled,
  formatDuration,
  randomItem,
} from "./storage.js";
const stories = [
  "Rescataste un antiguo libro mágico y recibiste una recompensa.",
  "Encontraste un relicario en las ruinas.",
  "Resolviste el acertijo de una cripta.",
  "Ayudaste a una aldea y te recompensaron.",
];
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now();
  if (now < u.lastadventure)
    return e.reply(
      `《✧》 Debes esperar *${formatDuration(u.lastadventure - now)}* para aventurarte de nuevo.`,
    );
  const stamina = Math.floor(Math.random() * 5) + 1,
    magic = Math.floor(Math.random() * 12) + 1;
  if (u.stamina < stamina)
    return e.reply(
      `《✧》 No tienes suficiente stamina. Usa *${e.prefix}heal*.`,
    );
  if (u.magic < magic)
    return e.reply(
      `《✧》 No tienes suficiente magia. Usa *${e.prefix}pocion*.`,
    );
  if (u.health < 5)
    return e.reply(`《✧》 No tienes suficiente salud. Usa *${e.prefix}heal*.`);
  u.stamina -= stamina;
  u.magic -= magic;
  u.lastadventure = now + 20 * 60000;
  let text;
  const roll = Math.random();
  if (roll < 0.4) {
    const reward = Math.floor(Math.random() * 4001) + 14000;
    u.coins = (u.coins || 0) + reward;
    u.health = Math.max(0, u.health - (Math.floor(Math.random() * 10) + 1));
    text = `${randomItem(stories)} Ganaste *¥${reward.toLocaleString()} ${e.currency}*.`;
  } else if (roll < 0.7)
    text = "La ruta fue complicada, pero regresaste sin perder monedas.";
  else text = "Exploraste ruinas antiguas y descubriste nuevas rutas.";
  await e.save();
  return e.reply(`「✿」 ${text}`);
};
handler.command = ["adventure", "aventura"];
handler.help = ["adventure"];
handler.tags = ["economy"];
handler.description = "Ir de aventuras para ganar monedas.";
export default handler;
