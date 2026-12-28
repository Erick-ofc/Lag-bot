import { getEconomy, economyDisabled } from "./storage.js";
import { tag } from "../../lib/lidResolver.js";

const handler = async (message, ctx) => {
  try {
    const eco = await getEconomy(message, ctx);

    if (await economyDisabled(eco)) return;

    const targetJid = eco.targetJid || eco.senderJid;
    const target = eco.ensureUser(targetJid);

    const coins = Number(target.coins || 0);
    const bank = Number(target.bank || 0);
    const total = coins + bank;

    const profile = eco.ensureProfile(targetJid);
    const name = profile.name || tag(targetJid);

    await eco.save();

    return await eco.reply(
      `╭━━〔 ✿ BALANCE 〕━━╮
┃ Usuario: ${name}
┃
┃ ⛀ Cartera: ¥${coins.toLocaleString()} ${eco.currency}
┃ ⚿ Banco: ¥${bank.toLocaleString()} ${eco.currency}
┃ ⛁ Total: ¥${total.toLocaleString()} ${eco.currency}
╰━━━━━━━━━━━━━━╯

> Deposita tu dinero con ${eco.prefix}deposit para protegerlo.`,
      { mentions: [targetJid] }
    );
  } catch (error) {
    console.error("[LAG BOT] Error en balance:", error);
    return;
  }
};

handler.command = ["balance", "bal", "coins", "bank"];
handler.help = ["balance"];
handler.tags = ["economy"];
handler.description = "Ver tu saldo de cartera y banco.";

export default handler;
