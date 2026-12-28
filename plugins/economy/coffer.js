import { getEconomy, economyDisabled } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const now = Date.now();
  if (now < e.user.lastcoffer)
    return e.reply(
      `《✧》 Espera ${Math.ceil((e.user.lastcoffer - now) / 60000)} min para abrir otro cofre.`,
    );
  const reward = Math.random() < 0.5 ? 25000 : 40000;
  e.user.coins = (e.user.coins || 0) + reward;
  e.user.lastcoffer = now + 86400000;
  await e.save();
  return e.reply(
    `「✿」 ¡Abriste un cofre y encontraste *¥${reward.toLocaleString()} ${e.currency}*!`,
  );
};
handler.command = ["cofre", "coffer"];
handler.help = ["cofre"];
handler.tags = ["economy"];
handler.description = "Reclamar tu cofre diario.";
export default handler;
