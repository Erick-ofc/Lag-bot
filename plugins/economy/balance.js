
import { getEconomy, economyDisabled } from "./storage.js";
import { resolveLid, tag } from "../../lib/lidResolver.js";

const handler = async (message, ctx) => {
  const eco = await getEconomy(message, ctx);

  if (await economyDisabled(eco)) return;

  // Mantener la identidad original para consultar el saldo correcto.
  const targetJid = eco.targetJid || eco.senderJid;
  const target = eco.ensureUser(targetJid);

  const coins = Number(target.coins || 0);
  const bank = Number(target.bank || 0);
  const total = coins + bank;

  // Resolver el JID real para que WhatsApp reconozca la mención.
  const identity = await resolveLid(ctx.conn, targetJid, {
    alternate:
      message.key?.participantAlt ||
      message.key?.remoteJidAlt ||
      "",
    chat: eco.chatId,
  });

  const mentionJid = identity.phoneJid || identity.jid || targetJid;

  await eco.save();

  return eco.reply(
    `✿ Usuario: ${tag(mentionJid)}

⛀ Cartera › *¥${coins.toLocaleString()} ${eco.currency}*
⚿ Banco › *¥${bank.toLocaleString()} ${eco.currency}*
⛁ Total › *¥${total.toLocaleString()} ${eco.currency}*

> Para proteger tu dinero, deposítalo con ${eco.prefix}deposit.`,
    {
      mentions: [mentionJid],
    }
  );
};

handler.command = ["balance", "bal", "coins", "bank"];
handler.help = ["balance"];
handler.tags = ["economy"];
handler.description = "Ver tu saldo de cartera y banco.";

export default handler;
