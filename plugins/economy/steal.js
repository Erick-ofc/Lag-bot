import db from './runtime.js';
const definition = {
  command: ['robar', 'steal', 'rob'],
  category: 'economy',
  description: 'Minijuego de transferencia de coins entre usuarios.',
  run: async ({ msg, sock, usedPrefix, command }) => {
    const chatData = db.getChat(msg.chat);
    if (chatData.adminonly || !chatData.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'laststeal', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    if (Date.now() < user.laststeal) return sock.reply(msg.chat, `ꕥ Debes esperar *${formatTime(user.laststeal - Date.now())}* para usar *${usedPrefix + command}* de nuevo.`, msg);
    const who = msg.mentionedJid?.[0] || msg.quoted?.sender || null;
    if (!who || who === msg.sender) return sock.reply(msg.chat, '❀ Menciona a otro usuario para jugar.', msg);
    const target = db.getChatUser(msg.chat, who);
    const name = db.getUser(who)?.name || who.split('@')[0];
    const amount = Math.min(Math.floor(Math.random() * 6001) + 3000, target.coins || 0);
    if (!amount) return sock.reply(msg.chat, `ꕥ *${name}* no tiene coins disponibles para este minijuego.`, msg);
    const success = Math.random() >= 0.3;
    if (success) {
      db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + amount);
      db.setChatUser(msg.chat, who, 'coins', (target.coins || 0) - amount);
      await sock.reply(msg.chat, `❀ En el minijuego conseguiste *¥${amount.toLocaleString()} ${currency}* de *${name}*.`, msg);
    } else {
      const fee = Math.min(Math.floor(amount / 2), (user.coins || 0));
      db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) - fee);
      await sock.reply(msg.chat, `ꕥ El intento falló; perdiste *¥${fee.toLocaleString()} ${currency}*.`, msg);
    }
    db.setChatUser(msg.chat, msg.sender, 'laststeal', Date.now() + 60 * 60 * 1000);
  }
};
function formatTime(ms) {
  const total = Math.ceil(ms / 1000), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return [h && `${h} hora${h !== 1 ? 's' : ''}`, m && `${m} minuto${m !== 1 ? 's' : ''}`, `${s} segundo${s !== 1 ? 's' : ''}`].filter(Boolean).join(' ');
}
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
