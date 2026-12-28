import { getEconomy, economyDisabled } from "./storage.js";

const handler = async (message, ctx) => {
  const eco = await getEconomy(message, ctx);
  if (await economyDisabled(eco)) return;
  const amountArg = String(eco.args[0] || "").toLowerCase();
  const user = eco.user;
  const amount =
    amountArg === "all" ? user.coins || 0 : Number.parseInt(amountArg, 10);
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > (user.coins || 0)
  ) {
    return eco.reply(
      `《✧》 Cantidad inválida. Tienes *¥${(user.coins || 0).toLocaleString()} ${eco.currency}* en tu cartera.\nUso: ${eco.prefix}deposit cantidad | all`,
    );
  }
  user.coins = (user.coins || 0) - amount;
  user.bank = (user.bank || 0) + amount;
  await eco.save();
  return eco.reply(
    `ꕥ Has depositado *¥${amount.toLocaleString()} ${eco.currency}* en tu banco.`,
  );
};
handler.command = ["dep", "deposit", "d", "depositar"];
handler.help = ["deposit cantidad", "deposit all"];
handler.tags = ["economy"];
handler.description = "Depositar tus monedas en el banco.";
export default handler;
