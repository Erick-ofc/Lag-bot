import {
  getEconomy,
  economyDisabled,
  formatDuration,
  randomItem,
} from "./storage.js";
const stories = [
  "Superaste el desafío del guardián y reclamaste un tesoro.",
  "Descifraste los símbolos antiguos y encontraste una recompensa.",
  "Ayudaste a unos exploradores y recibiste un obsequio.",
  "Abriste una cámara secreta y encontraste un cofre.",
];
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now();
  if (now < u.lastdungeon)
    return e.reply(
      `《✧》 Debes esperar *${formatDuration(u.lastdungeon - now)}* para volver a la mazmorra.`,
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
  u.lastdungeon = now + 17 * 60000;
  const roll = Math.random();
  let text;
  if (roll < 0.4) {
    const reward = Math.floor(Math.random() * 3001) + 12000;
    u.coins = (u.coins || 0) + reward;
    u.health = Math.max(0, u.health - (Math.floor(Math.random() * 8) + 1));
    text = `${randomItem(stories)} Ganaste *¥${reward.toLocaleString()} ${e.currency}*.`;
  } else if (roll < 0.7)
    text = "Un desafío te hizo retroceder, pero conservaste todas tus monedas.";
  else
    text = randomItem([
      "Exploraste pasadizos ocultos y descubriste símbolos misteriosos.",
      "Encontraste un mural antiguo.",
      "Descubriste una sala secreta.",
    ]);
  await e.save();
  return e.reply(`「✿」 ${text}`);
};
handler.command = ["dungeon", "mazmorra"];
handler.help = ["dungeon"];
handler.tags = ["economy"];
handler.description = "Explorar mazmorras para ganar monedas.";
export default handler;
