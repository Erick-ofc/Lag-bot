import { getEconomy, economyDisabled } from "./storage.js";

const handler = async (message, ctx) => {
  const eco = await getEconomy(message, ctx);
  if (await economyDisabled(eco)) return;
  const raw = String(eco.args[0] || "").toLowerCase();
  const user = eco.user;
  const amount = raw === "all" ? user.bank || 0 : Number.parseInt(raw, 10);
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > (user.bank || 0)
  ) {
    return eco.reply(
      `《✧》 Cantidad inválida. Tienes *¥${(user.bank || 0).toLocaleString()} ${eco.currency}* en el banco.\nUso: ${eco.prefix}withdraw cantidad | all`,
    );
  }
  user.bank = (user.bank || 0) - amount;
  user.coins = (user.coins || 0) + amount;
  await eco.save();
  return eco.reply(
    `✎ Has retirado *¥${amount.toLocaleString()} ${eco.currency}* del banco.`,
  );
};
handler.command = ["withdraw", "with", "retirar"];
handler.help = ["withdraw cantidad", "withdraw all"];
handler.tags = ["economy"];
handler.description = "Retirar tus monedas del banco.";
export default handler;
