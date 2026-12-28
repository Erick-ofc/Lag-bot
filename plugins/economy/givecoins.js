import { getEconomy, economyDisabled } from "./storage.js";

const handler = async (message, ctx) => {
  const eco = await getEconomy(message, ctx);
  if (await economyDisabled(eco)) return;
  const targetJid =
    eco.targetJid ||
    (eco.args[1]
      ? `${String(eco.args[1]).replace(/[^0-9]/g, "")}@s.whatsapp.net`
      : null);
  if (!targetJid || targetJid === eco.senderJid)
    return eco.reply(
      `《✧》 Menciona a otro usuario. Ejemplo: ${eco.prefix}givecoins 250 @mención`,
    );
  const raw = String(eco.args[0] || "").toLowerCase();
  const amount = raw === "all" ? eco.user.coins || 0 : Number.parseInt(raw, 10);
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > (eco.user.coins || 0)
  )
    return eco.reply(
      `《✧》 No tienes esa cantidad en tu cartera. Saldo: *¥${(eco.user.coins || 0).toLocaleString()} ${eco.currency}*.`,
    );
  const target = eco.ensureUser(targetJid);
  eco.user.coins -= amount;
  target.coins = (target.coins || 0) + amount;
  const profile = eco.ensureProfile(targetJid);
  await eco.save();
  return eco.reply(
    `❀ Transferiste *¥${amount.toLocaleString()} ${eco.currency}* a *${profile.name || targetJid.split("@")[0]}*.\n> Tu cartera ahora tiene *¥${eco.user.coins.toLocaleString()} ${eco.currency}*.`,
    { mentions: [targetJid] },
  );
};
handler.command = ["givecoins", "pay", "coinsgive"];
handler.help = ["givecoins cantidad @usuario"];
handler.tags = ["economy"];
handler.description = "Transferir monedas a otro usuario.";
export default handler;
