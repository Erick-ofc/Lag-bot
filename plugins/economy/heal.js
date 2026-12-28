import db from './runtime.js';
const definition = {
  command: ['heal', 'curar', 'pocion', 'potion'],
  category: 'economy',
  description: 'Curar salud y recuperar energía.',
  run: async ({ msg, sock, usedPrefix, command }) => {
    const chatData = db.getChat(msg.chat);
    if (chatData.adminonly || !chatData.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    const who = msg.mentionedJid?.[0] || msg.quoted?.sender || null;
    const healer = db.getChatUser(msg.chat, msg.sender);
    const target = db.getChatUser(msg.chat, who || msg.sender);
    const targetUser = who ? db.getUser(who) : null;
    const cmd = String(command || '').toLowerCase();
    if (cmd === 'pocion' || cmd === 'potion') {
      if ((target.magic || 0) >= 100) return msg.reply(`ꕥ La magia ya está al máximo: ${target.magic}/100.`);
      db.setChatUser(msg.chat, who || msg.sender, 'magic', 100);
      return msg.reply('《✧》 Magia restaurada: *100/100*.');
    }
    const healthMissing = Math.max(0, 100 - (target.health || 0));
    const staminaMissing = Math.max(0, 100 - (target.stamina || 0));
    if (!healthMissing && !staminaMissing) return msg.reply(`ꕥ La salud y stamina ya están al máximo: 100/100.`);
    const healthCost = Math.ceil(healthMissing / 10) * 500;
    const staminaCost = Math.ceil(staminaMissing / 10) * 300;
    const totalCost = healthCost + staminaCost;
    const funds = (healer.coins || 0) + (healer.bank || 0);
    if (funds < totalCost) return msg.reply(`ꕥ No tienes suficientes ${currency}. Necesitas *¥${totalCost.toLocaleString()} ${currency}*.`);
    if ((healer.coins || 0) >= totalCost) db.setChatUser(msg.chat, msg.sender, 'coins', healer.coins - totalCost);
    else {
      const rest = totalCost - (healer.coins || 0);
      db.setChatUser(msg.chat, msg.sender, 'coins', 0);
      db.setChatUser(msg.chat, msg.sender, 'bank', Math.max(0, (healer.bank || 0) - rest));
    }
    if (healthMissing) db.setChatUser(msg.chat, who || msg.sender, 'health', 100);
    if (staminaMissing) db.setChatUser(msg.chat, who || msg.sender, 'stamina', 100);
    const name = targetUser?.name || (who ? who.split('@')[0] : 'ti');
    await msg.reply(`《✿》 Recuperación completada para *${name}*.\nSalud: 100/100 · Stamina: 100/100\nCosto: *¥${totalCost.toLocaleString()} ${currency}*.`);
  }
};
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
