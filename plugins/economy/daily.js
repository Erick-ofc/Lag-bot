import { getEconomy, economyDisabled, formatDuration } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    p = e.ensureProfile(e.senderJid),
    now = Date.now(),
    day = 86400000;
  if (now < u.lastdaily)
    return e.reply(
      `《✧》 Ya reclamaste tu recompensa diaria. Vuelve en *${formatDuration(u.lastdaily - now)}*.`,
    );
  let streak = Number(p.streak) || 0;
  const lost = streak > 0 && now - (Number(p.lastDailyGlobal) || 0) > day * 1.5;
  if (lost) streak = 0;
  streak = Math.min(streak + 1, 200);
  p.streak = streak;
  p.lastDailyGlobal = now;
  const reward = Math.min(20000 + (streak - 1) * 5000, 1015000);
  u.coins = (u.coins || 0) + reward;
  u.lastdaily = now + day;
  await e.save();
  return e.reply(
    `「✿」 Reclamaste *¥${reward.toLocaleString()} ${e.currency}* (día *${streak}*).${lost ? "\n☆ Has perdido tu racha anterior." : ""}\n> Próxima recompensa: *¥${Math.min(20000 + streak * 5000, 1015000).toLocaleString()}*.`,
  );
};
handler.command = ["daily", "diario"];
handler.help = ["daily"];
handler.tags = ["economy"];
handler.description = "Reclamar tu recompensa diaria.";
export default handler;
