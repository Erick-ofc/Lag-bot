import { getEconomy, economyDisabled } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const targetJid = e.targetJid || e.senderJid,
    target = e.ensureUser(targetJid),
    healer = e.user,
    cmd = String(ctx.command || "").toLowerCase();
  if (["pocion", "potion"].includes(cmd)) {
    if ((target.magic || 0) >= 100)
      return e.reply(`《✧》 La magia ya está al máximo: ${target.magic}/100.`);
    target.magic = 100;
    await e.save();
    return e.reply("《✧》 Magia restaurada: *100/100*.");
  }
  const hm = Math.max(0, 100 - (target.health || 0)),
    sm = Math.max(0, 100 - (target.stamina || 0));
  if (!hm && !sm)
    return e.reply("《✧》 La salud y stamina ya están al máximo: 100/100.");
  const cost = Math.ceil(hm / 10) * 500 + Math.ceil(sm / 10) * 300,
    funds = (healer.coins || 0) + (healer.bank || 0);
  if (funds < cost)
    return e.reply(
      `《✧》 No tienes suficientes ${e.currency}. Necesitas *¥${cost.toLocaleString()}*.`,
    );
  const wallet = Math.min(healer.coins || 0, cost);
  healer.coins = (healer.coins || 0) - wallet;
  healer.bank = (healer.bank || 0) - (cost - wallet);
  target.health = 100;
  target.stamina = 100;
  await e.save();
  return e.reply(
    `《✿》 Recuperación completada para *${targetJid.split("@")[0]}*.\nSalud: 100/100 · Stamina: 100/100\nCosto: *¥${cost.toLocaleString()} ${e.currency}*.`,
  );
};
handler.command = ["heal", "curar", "pocion", "potion"];
handler.help = ["heal", "pocion @usuario"];
handler.tags = ["economy"];
handler.description = "Curar salud y recuperar energía.";
export default handler;
