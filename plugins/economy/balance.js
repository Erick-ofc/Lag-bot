import db from './runtime.js';
const definition = {
  command: ['balance', 'bal', 'coins', 'bank'],
  category: 'economy',
  description: 'Ver cuantos coins tienes.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chatId = msg.chat;
    const chatData = db.getChat(chatId);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const monedas = db.getSettings(botId).currency || 'coins';
    if (chatData.adminonly || !chatData.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const who = msg.mentionedJid?.[0] || msg.quoted?.sender || msg.sender;
    const user = db.getChatUser(chatId, who);
    const users = db.getUser(who);
    const total = (user.coins || 0) + (user.bank || 0);
    const text = `✿ Usuario: *${users?.name || who.split('@')[0]}*\n\n⛀ Cartera › *¥${(user.coins || 0).toLocaleString()} ${monedas}*\n⚿ Banco › *¥${(user.bank || 0).toLocaleString()} ${monedas}*\n⛁ Total › *¥${total.toLocaleString()} ${monedas}*\n\n> Para proteger tu dinero, deposítalo con ${usedPrefix}deposit.`;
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
