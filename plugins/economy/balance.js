import { getEconomy, economyDisabled } from "./storage.js";
import { tag } from "./lidResolver.js";

const handler = async (message, ctx) => {
  const eco = await getEconomy(message, ctx);
  if (await economyDisabled(eco)) return;

  const targetJid = eco.targetJid || eco.senderJid;
  const target = eco.ensureUser(targetJid);
  const profile = eco.ensureProfile(targetJid);
  const total = (target.coins || 0) + (target.bank || 0);

  await eco.save();

  return eco.reply(
    `✿ Usuario: ${tag(targetJid)}\n\n⛀ Cartera › *¥${(target.coins || 0).toLocaleString()} ${eco.currency}*\n⚿ Banco › *¥${(target.bank || 0).toLocaleString()} ${eco.currency}*\n⛁ Total › *¥${total.toLocaleString()} ${eco.currency}*\n\n> Para proteger tu dinero, deposítalo con ${eco.prefix}deposit.`,
    { mentions: [targetJid] }
  );
};

handler.command = ["balance", "bal", "coins", "bank"];
handler.help = ["balance"];
handler.tags = ["economy"];
handler.description = "Ver tu saldo de cartera y banco.";

export default handler;
