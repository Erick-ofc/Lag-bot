import db from './runtime.js';
const definition = {
  command: ['cofre', 'coffer'],
  category: 'economy',
  description: 'Reclamar tu cofre diario.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastcoffer', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const now = Date.now(), gap = 24 * 60 * 60 * 1000;
    if (now < user.lastcoffer) return msg.reply(`ꕥ Debes esperar *${msToTime(user.lastcoffer - now)}* para volver a abrir un cofre.`);
    const reward = Math.random() < 0.5 ? 25000 : 40000;
    db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
    db.setChatUser(msg.chat, msg.sender, 'lastcoffer', now + gap);
    await msg.reply(`「✿」 ¡Abriste un cofre y encontraste *¥${reward.toLocaleString()} ${currency}*!`);
  }
};
function msToTime(ms) {
  const total = Math.floor(ms / 1000), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return [h && `${h} hora${h !== 1 ? 's' : ''}`, m && `${m} minuto${m !== 1 ? 's' : ''}`, `${s} segundo${s !== 1 ? 's' : ''}`].filter(Boolean).join(' ');
}
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
