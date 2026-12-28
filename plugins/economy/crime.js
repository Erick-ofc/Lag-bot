import { getEconomy, economyDisabled } from "./storage.js";
const handler = async (message, ctx) => {
  const e = await getEconomy(message, ctx);
  if (await economyDisabled(e)) return;
  const now = Date.now();
  if (now < e.user.lastcrime)
    return e.reply(
      `《✧》 Debes esperar ${Math.ceil((e.user.lastcrime - now) / 60000)} min antes de otra misión.`,
    );
  let text;
  if (Math.random() < 0.55) {
    const reward = Math.floor(Math.random() * 2001) + 5000;
    e.user.coins = (e.user.coins || 0) + reward;
    text = `Completaste una misión ficticia y recibiste *¥${reward.toLocaleString()} ${e.currency}*.`;
  } else {
    text = "La misión ficticia no salió como esperabas. No perdiste monedas.";
  }
  e.user.lastcrime = now + 7 * 60000;
  await e.save();
  return e.reply(`「✿」 ${text}`);
};
handler.command = ["crime", "crimen"];
handler.help = ["crime"];
handler.tags = ["economy"];
handler.description = "Completar una misión ficticia.";
export default handler;
