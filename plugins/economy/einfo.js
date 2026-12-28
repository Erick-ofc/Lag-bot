import db from './runtime.js';
const formatTime = ms => {
  const total = Math.floor(ms / 1000), days = Math.floor(total / 86400), hours = Math.floor((total % 86400) / 3600), minutes = Math.floor((total % 3600) / 60), seconds = total % 60;
  const parts = [];
  if (days) parts.push(`${days} d`);
  if (hours) parts.push(`${hours} h`);
  if (minutes) parts.push(`${minutes} m`);
  if (seconds) parts.push(`${seconds} s`);
  return parts.length ? parts.join(', ') : 'Ahora.';
};
const definition = {
  command: ['infoeconomy', 'cooldowns', 'economyinfo', 'einfo'],
  category: 'economy',
  description: 'Ver tu información de economía y cooldowns.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chatId = msg.chat;
    const chatData = db.getChat(chatId);
    if (chatData.adminonly || !chatData.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const settings = db.getSettings(botId);
    const user = db.getChatUser(chatId, msg.sender);
    const now = Date.now();
    const fields = {
      Work: user.lastwork, Fish: user.lastfish, Mine: user.lastmine,
      Adventure: user.lastadventure, Dungeon: user.lastdungeon,
      Ritual: user.lastinvoke, Steal: user.laststeal,
      Daily: user.lastdaily, Weekly: user.lastweekly,
      Monthly: user.lastmonthly, Coffer: user.lastcoffer
    };
    const lines = Object.entries(fields).map(([label, until]) => `ⴵ ${label} » *${formatTime(Math.max(0, (until || 0) - now))}*`);
    const text = `✿ *INFORMACIÓN DE ECONOMÍA*\n\n${lines.join('\n')}\n\n⛁ Cartera » *¥${(user.coins || 0).toLocaleString()} ${settings.currency || 'coins'}*\n⚿ Banco » *¥${(user.bank || 0).toLocaleString()} ${settings.currency || 'coins'}*`;
    await sock.sendMessage(chatId, { text }, { quoted: msg });
  }
};
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
