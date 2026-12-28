import db from './runtime.js';
const definition = {
  command: ['dungeon', 'mazmorra'],
  category: 'economy',
  description: 'Explorar mazmorras para ganar coins.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) {
      return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    }
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const settings = db.getSettings(botId);
    const currency = settings.currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastdungeon', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const staminaConsumed = Math.floor(Math.random() * 5) + 1;
    if (user.stamina < staminaConsumed) {
      return msg.reply(`ꕥ No tienes suficiente stamina para explorar.\n> Usa *${usedPrefix}heal* para recuperarte.`);
    }
    const magicConsumed = Math.floor(Math.random() * 12) + 1;
    if (user.magic < magicConsumed) {
      return msg.reply(`ꕥ No tienes suficiente magia. Usa *${usedPrefix}heal* para recuperarla.`);
    }
    if (user.health < 5) {
      return msg.reply(`ꕥ No tienes suficiente salud para volver a la mazmorra.\n> Usa *${usedPrefix}heal* para recuperarte.`);
    }
    if (Date.now() < user.lastdungeon) {
      return msg.reply(`ꕥ Debes esperar *${msToTime(user.lastdungeon - Date.now())}* antes de volver a la mazmorra.`);
    }
    user.magic -= magicConsumed;
    user.stamina -= staminaConsumed;
    db.setChatUser(msg.chat, msg.sender, 'magic', user.magic);
    db.setChatUser(msg.chat, msg.sender, 'stamina', user.stamina);
    const roll = Math.random();
    const healthLoss = Math.floor(Math.random() * 15) + 1;
    let amount = 0;
    let message;
    if (roll < 0.4) {
      amount = Math.floor(Math.random() * 3001) + 12000;
      user.coins += amount;
      user.health = Math.max(0, user.health - healthLoss);
      db.setChatUser(msg.chat, msg.sender, 'coins', user.coins);
      db.setChatUser(msg.chat, msg.sender, 'health', user.health);
      message = pickRandom([
        `Superaste el desafío del guardián y reclamaste el tesoro: *¥${amount.toLocaleString()} ${currency}*.`,
        `Descifraste los símbolos antiguos y encontraste una recompensa: *¥${amount.toLocaleString()} ${currency}*.`,
        `Ayudaste a unos exploradores y te dieron *¥${amount.toLocaleString()} ${currency}*.`,
        `Abriste una cámara secreta y encontraste *¥${amount.toLocaleString()} ${currency}*.`
      ]);
    } else if (roll < 0.7) {
      amount = Math.min(Math.floor(Math.random() * 1501) + 7500, (user.coins || 0) + (user.bank || 0));
      if (user.coins >= amount) {
        user.coins -= amount;
      } else {
        const remainder = amount - user.coins;
        user.coins = 0;
        user.bank = Math.max(0, user.bank - remainder);
        db.setChatUser(msg.chat, msg.sender, 'bank', user.bank);
      }
      user.health = Math.max(0, user.health - healthLoss);
      db.setChatUser(msg.chat, msg.sender, 'coins', user.coins);
      db.setChatUser(msg.chat, msg.sender, 'health', user.health);
      message = pickRandom([
        `Un desafío te hizo perder parte del botín: *¥${amount.toLocaleString()} ${currency}*.`,
        `Una sala ilusoria te confundió y perdiste *¥${amount.toLocaleString()} ${currency}*.`,
        `Tuviste que abandonar parte del tesoro y perdiste *¥${amount.toLocaleString()} ${currency}*.`
      ]);
    } else {
      message = pickRandom([
        'Exploraste pasadizos ocultos y descubriste símbolos misteriosos.',
        'Encontraste un mural antiguo que revela secretos de la mazmorra.',
        'La sala cambió de forma y perdiste tiempo explorando en círculos.'
      ]);
    }
    db.setChatUser(msg.chat, msg.sender, 'lastdungeon', Date.now() + 17 * 60 * 1000);
    await sock.sendMessage(msg.chat, { text: `「✿」 ${message}` }, { quoted: msg });
  }
};

function msToTime(duration) {
  const seconds = Math.floor((duration / 1000) % 60);
  const minutes = Math.floor((duration / (1000 * 60)) % 60);
  const min = minutes < 10 ? '0' + minutes : minutes;
  const sec = seconds < 10 ? '0' + seconds : seconds;
  return min === '00' ? `${sec} segundo${sec > 1 ? 's' : ''}` : `${min} minuto${min > 1 ? 's' : ''}, ${sec} segundo${sec > 1 ? 's' : ''}`;
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

import { runLegacyEconomyPlugin } from './runtime.js';

const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
