import { getEconomy, economyDisabled, formatDuration } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    p = e.ensureProfile(e.senderJid),
    now = Date.now(),
    gap = 7 * 86400000;
  if (now < u.lastweekly)
    return e.reply(
      `《✧》 Ya reclamaste tu recompensa semanal. Vuelve en *${formatDuration(u.lastweekly - now)}*.`,
    );
  let streak = Number(p.weeklyStreak) || 0;
  const lost =
    streak > 0 && now - (Number(p.lastWeeklyGlobal) || 0) > gap * 1.5;
  if (lost) streak = 0;
  streak = Math.min(streak + 1, 30);
  p.weeklyStreak = streak;
  p.lastWeeklyGlobal = now;
  const reward = Math.min(40000 + (streak - 1) * 5000, 185000);
  u.coins = (u.coins || 0) + reward;
  u.lastweekly = now + gap;
  await e.save();
  return e.reply(
    `「❁」 Reclamaste *¥${reward.toLocaleString()} ${e.currency}* (semana *${streak}*).${lost ? "\n☆ Has perdido tu racha anterior." : ""}\n> Próxima recompensa: *¥${Math.min(40000 + streak * 5000, 185000).toLocaleString()}*.`,
  );
};
handler.command = ["weekly", "semanal"];
handler.help = ["weekly"];
handler.tags = ["economy"];
handler.description = "Reclamar tu recompensa semanal.";
export default handler;
