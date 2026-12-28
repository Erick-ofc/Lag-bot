import { getEconomy, economyDisabled, formatDuration } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now(),
    fields = {
      Work: u.lastwork,
      Fish: u.lastfish,
      Mine: u.lastmine,
      Adventure: u.lastadventure,
      Dungeon: u.lastdungeon,
      Ritual: u.lastinvoke,
      Steal: u.laststeal,
      Daily: u.lastdaily,
      Weekly: u.lastweekly,
      Monthly: u.lastmonthly,
      Coffer: u.lastcoffer,
    };
  const lines = Object.entries(fields).map(
    ([name, until]) =>
      `ⴵ ${name} » *${formatDuration(Math.max(0, (until || 0) - now))}*`,
  );
  return e.reply(
    `✿ *INFORMACIÓN DE ECONOMÍA*\n\n${lines.join("\n")}\n\n⛁ Cartera » *¥${(u.coins || 0).toLocaleString()} ${e.currency}*\n⚿ Banco » *¥${(u.bank || 0).toLocaleString()} ${e.currency}*`,
  );
};
handler.command = ["infoeconomy", "cooldowns", "economyinfo", "einfo"];
handler.help = ["einfo"];
handler.tags = ["economy"];
handler.description = "Ver tu información de economía y cooldowns.";
export default handler;
