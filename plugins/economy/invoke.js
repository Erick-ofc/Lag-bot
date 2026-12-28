import {
  getEconomy,
  economyDisabled,
  formatDuration,
  randomItem,
} from "./storage.js";
const normal = [
  "Tu ritual abre un portal y aparecen riquezas.",
  "Las velas revelan un cofre lleno de monedas antiguas.",
  "El círculo brilla y aparecen gemas relucientes.",
  "Un guardián espiritual te recompensa.",
  "Los símbolos arcanos materializan riquezas.",
];
const rare = [
  "¡Un espíritu ancestral te entrega un tesoro legendario!",
  "Un dragón cósmico te concede riquezas.",
  "Los astros se alinean y aparece un tesoro.",
];
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now();
  if (now < u.lastinvoke)
    return e.reply(
      `《✧》 Debes esperar *${formatDuration(u.lastinvoke - now)}* para otro ritual.`,
    );
  if (u.stamina < 10 || u.magic < 10 || u.health < 10)
    return e.reply(
      `《✧》 Necesitas al menos 10 de stamina, magia y salud. Usa *${e.prefix}heal* o *${e.prefix}pocion*.`,
    );
  const s = Math.floor(Math.random() * 5) + 1,
    m = Math.floor(Math.random() * 12) + 1,
    h = Math.floor(Math.random() * 15) + 1;
  u.stamina -= s;
  u.magic -= m;
  u.health -= h;
  u.lastinvoke = now + 12 * 60000;
  const legendary = Math.random() < 0.05;
  let reward = legendary
    ? Math.floor(Math.random() * 2001) + 11000
    : Math.floor(Math.random() * 3001) + 8000;
  if (!legendary && Math.random() < 0.15)
    reward += Math.floor(Math.random() * 2001) + 2500;
  u.coins = (u.coins || 0) + reward;
  await e.save();
  return e.reply(
    `「✿」 ${randomItem(legendary ? rare : normal)}\nGanaste *¥${reward.toLocaleString()} ${e.currency}*.`,
  );
};
handler.command = ["ritual", "invoke", "invocar"];
handler.help = ["ritual"];
handler.tags = ["economy"];
handler.description = "Hacer rituales de invocación.";
export default handler;
