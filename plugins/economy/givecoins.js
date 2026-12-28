import db from './runtime.js';
const definition = {
  command: ['givecoins', 'pay', 'coinsgive'],
  category: 'economy',
  description: 'Transferir coins a otro usuario.',
  run: async ({ msg, sock, args, usedPrefix, command }) => {
    const chatId = msg.chat;
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const monedas = db.getSettings(botId).currency || 'coins';
    const chatData = db.getChat(chatId);
    if (chatData.adminonly || !chatData.economy) {
      return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    }
    const who = msg.quoted?.sender || msg.mentionedJid?.[0] || (args[1] ? args[1].replace(/[@ .+-]/g, '') + '@s.whatsapp.net' : null);
    if (!who || who === msg.sender) return msg.reply(`❀ Menciona a otro usuario para transferir *${monedas}*.\n> Ejemplo » *${usedPrefix + command} 25000 @mencion*`);
    const senderData = db.getChatUser(chatId, msg.sender);
    const targetData = db.getChatUser(chatId, who);
    const rawAmount = String(args[0] || '').toLowerCase();
    const amount = rawAmount === 'all' ? (senderData.coins || 0) : Number.parseInt(rawAmount, 10);
    if (!Number.isSafeInteger(amount) || amount <= 0) return msg.reply(`ꕥ Ingresa una cantidad válida de *${monedas}*.`);
    if ((senderData.coins || 0) < amount) return msg.reply(`ꕥ No tienes suficientes *${monedas}* en tu cartera. Saldo: *¥${(senderData.coins || 0).toLocaleString()}*.`);
    db.setChatUser(chatId, msg.sender, 'coins', senderData.coins - amount);
    db.setChatUser(chatId, who, 'coins', (targetData.coins || 0) + amount);
    const name = db.getUser(who)?.name || who.split('@')[0];
    await sock.sendMessage(chatId, { text: `❀ Transferiste *¥${amount.toLocaleString()} ${monedas}* a *${name}*.\n> Tu cartera ahora tiene *¥${(senderData.coins - amount).toLocaleString()} ${monedas}*.`, mentions: [who] }, { quoted: msg });
  }
};
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
