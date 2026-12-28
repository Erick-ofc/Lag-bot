import { getEconomy, economyDisabled, formatDuration } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const u = e.user,
    now = Date.now();
  if (now < u.laststeal)
    return e.reply(
      `《✧》 Debes esperar *${formatDuration(u.laststeal - now)}* para usar el comando otra vez.`,
    );
  const jid = e.targetJid;
  if (!jid || jid === e.senderJid)
    return e.reply("《✧》 Menciona a otro usuario para jugar.");
  const target = e.ensureUser(jid),
    name = e.ensureProfile(jid).name || jid.split("@")[0],
    amount = Math.min(
      Math.floor(Math.random() * 6001) + 3000,
      target.coins || 0,
    );
  if (!amount)
    return e.reply(
      `《✧》 *${name}* no tiene monedas disponibles para este minijuego.`,
    );
  let result;
  if (Math.random() >= 0.3) {
    u.coins = (u.coins || 0) + amount;
    target.coins -= amount;
    result = `Conseguiste *¥${amount.toLocaleString()} ${e.currency}* de *${name}*.`;
  } else {
    const fee = Math.min(Math.floor(amount / 2), u.coins || 0);
    u.coins = (u.coins || 0) - fee;
    result = `El intento falló; el costo ficticio fue *¥${fee.toLocaleString()} ${e.currency}*.`;
  }
  u.laststeal = now + 3600000;
  await e.save();
  return e.reply(
    `《✿》 ${result}\nTu cartera: *¥${(u.coins || 0).toLocaleString()} ${e.currency}*.`,
    { mentions: [jid] },
  );
};
handler.command = ["robar", "steal", "rob"];
handler.help = ["steal @usuario"];
handler.tags = ["economy"];
handler.description = "Minijuego ficticio de transferencia de monedas.";
export default handler;
