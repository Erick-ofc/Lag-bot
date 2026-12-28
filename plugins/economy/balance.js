
import { getEconomy, economyDisabled } from "./storage.js";
import {
  resolveLid,
  getMessageSenderJid,
  tag,
} from "../../lib/lidResolver.js";

const handler = async (message, ctx) => {
  try {
    const eco = await getEconomy(message, ctx);

    if (await economyDisabled(eco)) return;

    const rawSender =
      getMessageSenderJid(message) ||
      eco.senderJid ||
      ctx.senderJid;

    const senderIdentity = await resolveLid(ctx.conn, rawSender, {
      alternate:
        message.key?.participantAlt ||
        message.key?.remoteJidAlt,
      chat: eco.chatId,
      attempts: 3,
    });

    const senderJid =
      senderIdentity.phoneJid ||
      senderIdentity.jid ||
      rawSender;

    const rawTarget = eco.targetJid || senderJid;

    const targetIdentity = await resolveLid(ctx.conn, rawTarget, {
      alternate: message.key?.participantAlt,
      chat: eco.chatId,
      attempts: 3,
    });

    const targetJid =
      targetIdentity.phoneJid ||
      targetIdentity.jid ||
      rawTarget;

    const target = eco.ensureUser(targetJid);
    const profile = eco.ensureProfile(targetJid);

    const coins = Number(target.coins || 0);
    const bank = Number(target.bank || 0);
    const total = coins + bank;

    const name = profile.name || tag(targetJid);

    await eco.save();

    return await eco.reply(
      `╭━━〔 ✿ BALANCE 〕━━╮
┃ Usuario: ${name}
┃
┃ ⛀ Cartera › *¥${coins.toLocaleString()} ${eco.currency}*
┃ ⚿ Banco › *¥${bank.toLocaleString()} ${eco.currency}*
┃ ⛁ Total › *¥${total.toLocaleString()} ${eco.currency}*
╰━━━━━━━━━━━━━━╯

> Para proteger tu dinero, deposítalo con ${eco.prefix}deposit.`,
      {
        mentions: [targetJid],
      }
    );
  } catch (error) {
    console.error("[LAG BOT] Error en balance:", error);

    return await ctx.conn.sendMessage(
      message.key.remoteJid,
      {
        text: "《✧》 No pude consultar tu saldo. Revisa los registros del bot.",
      },
      { quoted: message }
    );
  }
};

handler.command = ["balance", "bal", "coins", "bank"];
handler.help = ["balance"];
handler.tags = ["economy"];
handler.description = "Ver tu saldo de cartera y banco.";

export default handler;
