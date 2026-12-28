import db from './runtime.js';
const definition = {
  command: ['dep', 'deposit', 'd', 'depositar'],
  category: 'economy',
  description: 'Depositar tus coins en el banco.',
  run: async ({ msg, sock, args, usedPrefix }) => {
    const chatData = db.getChat(msg.chat);
    if (chatData.adminonly || !chatData.economy) {
      return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    }
    const idBot = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const settings = db.getSettings(idBot);
    const monedas = settings.currency || 'coins';
    const user = db.getChatUser(msg.chat, msg.sender);
    if (!args[0]) {
      return msg.reply(`《✧》 Ingresa la cantidad de *${monedas}* que quieras *depositar*.`);
    }
    if (args[0].toLowerCase() === 'all') {
      if ((user.coins || 0) <= 0) return msg.reply(`✎ No tienes *${monedas}* para depositar en tu *banco*.`);
      const count = user.coins;
      db.setChatUser(msg.chat, msg.sender, 'coins', 0);
      db.setChatUser(msg.chat, msg.sender, 'bank', (user.bank || 0) + count);
      await msg.reply(`ꕥ Has depositado *¥${count.toLocaleString()} ${monedas}* en tu banco.`);
      return true;
    }
    const count = Number.parseInt(args[0], 10);
    if (!Number.isSafeInteger(count) || count < 1) {
      return msg.reply('《✧》 Ingresa una cantidad válida para depositar.');
    }
    if ((user.coins || 0) < count) {
      return msg.reply(`❀ No tienes suficientes *${monedas}* para depositar.`);
    }
    db.setChatUser(msg.chat, msg.sender, 'coins', user.coins - count);
    db.setChatUser(msg.chat, msg.sender, 'bank', (user.bank || 0) + count);
    await msg.reply(`ꕥ Has depositado *¥${count.toLocaleString()} ${monedas}* en tu banco.`);
  }
};

import { runLegacyEconomyPlugin } from './runtime.js';

const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
