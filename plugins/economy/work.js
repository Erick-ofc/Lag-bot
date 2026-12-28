import {
  getEconomy,
  economyDisabled,
  formatDuration,
  randomItem,
} from "./storage.js";
const jobs = [
  "Trabajas como recolector de fresas y ganas",
  "Eres asistente en un taller de cerámica y obtienes",
  "Diseñas páginas web y ganas",
  "Eres fotógrafo y recibes",
  "Trabajas en una tienda de mascotas y ganas",
  "Eres narrador de audiolibros y obtienes",
  "Trabajas en el departamento de arte y ganas",
  "Trabajas como jardinero en un parque y recibes",
  "Eres DJ en una fiesta y ganas",
  "Hiciste un mural en una cafetería y te dieron",
  "Trabajas como desarrollador de aplicaciones y ganas",
  "Eres creador de contenido y recibes",
];
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const now = Date.now();
  if (now < e.user.lastwork)
    return e.reply(
      `《✧》 Debes esperar *${formatDuration(e.user.lastwork - now)}* para volver a trabajar.`,
    );
  const reward = Math.floor(Math.random() * 2001) + 2000;
  e.user.lastwork = now + 3 * 60000;
  e.user.coins = (e.user.coins || 0) + reward;
  await e.save();
  return e.reply(
    `❀ ${randomItem(jobs)} *¥${reward.toLocaleString()} ${e.currency}*.`,
  );
};
handler.command = ["w", "work", "chambear", "trabajar"];
handler.help = ["work"];
handler.tags = ["economy"];
handler.description = "Ganar monedas trabajando.";
export default handler;
