import {
  getEconomy,
  economyDisabled,
  formatDuration,
  randomItem,
} from "./storage.js";
const scenes = [
  "una cueva antigua",
  "la cima de una montaña",
  "un valle escondido",
  "una mina abandonada",
  "las ruinas de un castillo",
  "una playa desierta",
];
const finds = [
  "encontraste un cofre con",
  "hallaste una bolsa llena de",
  "descubriste un saco de",
  "encontraste monedas antiguas por",
  "bajo unas piedras, descubriste",
];
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now();
  if (now < u.lastmine)
    return e.reply(
      `《✧》 Espera *${formatDuration(u.lastmine - now)}* para minar de nuevo.`,
    );
  const stamina = Math.floor(Math.random() * 5) + 1;
  if (u.stamina < stamina)
    return e.reply(
      `《✧》 No tienes suficiente energía. Usa *${e.prefix}heal*.`,
    );
  u.stamina -= stamina;
  u.lastmine = now + 10 * 60000;
  const legendary = Math.random() < 0.02;
  let reward = legendary
    ? Math.floor(Math.random() * 2001) + 11000
    : Math.floor(Math.random() * 2501) + 7000;
  if (!legendary && Math.random() < 0.1)
    reward += Math.floor(Math.random() * 2001) + 2500;
  u.coins = (u.coins || 0) + reward;
  const story = legendary
    ? "¡DESCUBRISTE UN TESORO LEGENDARIO!"
    : `En ${randomItem(scenes)}, ${randomItem(finds)}`;
  await e.save();
  return e.reply(`「✿」 ${story} *¥${reward.toLocaleString()} ${e.currency}*.`);
};
handler.command = ["mine", "minar"];
handler.help = ["mine"];
handler.tags = ["economy"];
handler.description = "Realizar trabajos de minería y ganar monedas.";
export default handler;
