import { getEconomy, economyDisabled, formatDuration } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    p = e.ensureProfile(e.senderJid),
    now = Date.now(),
    gap = 30 * 86400000;
  if (now < u.lastmonthly)
    return e.reply(
      `《✧》 Ya reclamaste tu recompensa mensual. Vuelve en *${formatDuration(u.lastmonthly - now)}*.`,
    );
  let streak = Number(p.monthlyStreak) || 0;
  const lost =
    streak > 0 && now - (Number(p.lastMonthlyGlobal) || 0) > gap * 1.5;
  if (lost) streak = 0;
  streak = Math.min(streak + 1, 8);
  p.monthlyStreak = streak;
  p.lastMonthlyGlobal = now;
  const reward = Math.min(60000 + (streak - 1) * 5000, 95000);
  u.coins = (u.coins || 0) + reward;
  u.lastmonthly = now + gap;
  await e.save();
  return e.reply(
    `「❁」 Reclamaste *¥${reward.toLocaleString()} ${e.currency}* (mes *${streak}*).${lost ? "\n☆ Has perdido tu racha anterior." : ""}\n> Próxima recompensa: *¥${Math.min(60000 + streak * 5000, 95000).toLocaleString()}*.`,
  );
};
handler.command = ["monthly", "mensual"];
handler.help = ["monthly"];
handler.tags = ["economy"];
handler.description = "Reclamar tu recompensa mensual.";
export default handler;
