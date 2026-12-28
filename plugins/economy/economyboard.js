
import { getEconomy, economyDisabled } from "./storage.js";
import { resolveLid, tag } from "../../lib/lidResolver.js";

const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;

  const prefix = e.chatId + ":";

  const rows = Object.entries(e.data.chat_users)
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, value]) => {
      const jid = key.slice(prefix.length);
      const profile = e.ensureProfile(jid);

      return {
        jid,
        name: profile.name || jid.split("@")[0],
        total: Number(value.coins || 0) + Number(value.bank || 0),
      };
    })
    .filter((x) => x.total >= 1000)
    .sort((a, b) => b.total - a.total);

  if (!rows.length)
    return e.reply(`《✧》 No hay usuarios con más de 1.000 ${e.currency}.`);

  const page = Math.max(1, Number.parseInt(e.args[0], 10) || 1);
  const size = 10;
  const totalPages = Math.ceil(rows.length / size);

  if (page > totalPages)
    return e.reply(
      `《✧》 La página *${page}* no existe. Hay *${totalPages}* páginas.`,
    );

  const selected = rows.slice((page - 1) * size, page * size);

  const mentions = [];
  const lines = [];

  for (let i = 0; i < selected.length; i++) {
    const x = selected[i];

    const identity = await resolveLid(ctx.conn, x.jid, {
      chat: e.chatId,
    });

    const mentionJid = identity.phoneJid || identity.jid || x.jid;

    mentions.push(mentionJid);

    lines.push(
      `✩ ${(page - 1) * size + i + 1} › ${tag(mentionJid)} *${x.name}*\n     Total → *¥${x.total.toLocaleString()} ${e.currency}*`,
    );
  }

  await e.save();

  const next =
    page < totalPages
      ? "\n> Siguiente: " + e.prefix + e.command + " " + (page + 1)
      : "";

  return e.reply(
    `*✩ EconomyBoard (✿◡‿◡)*\n\n${lines.join("\n")}\n\n> Página *${page}* de *${totalPages}*${next}`,
    {
      mentions: [...new Set(mentions)],
    },
  );
};

handler.command = ["economyboard", "eboard", "baltop"];
handler.help = ["economyboard [página]"];
handler.tags = ["economy"];
handler.description = "Ver el ranking de usuarios con más monedas.";

export default handler;
