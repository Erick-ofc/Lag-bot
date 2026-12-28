import db from './runtime.js';
const definition = {
  command: ['pescar', 'fish'],
  category: 'economy',
  description: 'Ganar coins pescando.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) {
      return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    }
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastfish', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const stamina = Math.floor(Math.random() * 5) + 1;
    if (user.stamina < stamina) return msg.reply(`ꕥ No tienes suficiente energía para salir a pescar. Usa *${usedPrefix}heal* para recuperarte.`);
    const remaining = user.lastfish - Date.now();
    if (remaining > 0) return msg.reply(`ꕥ Debes esperar *${msToTime(remaining)}* antes de volver a pescar.`);
    user.stamina -= stamina;
    db.setChatUser(msg.chat, msg.sender, 'stamina', user.stamina);
    const roll = Math.random();
    let text;
    if (roll < 0.55) {
      const reward = Math.floor(Math.random() * 2001) + 4000;
      db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
      text = `¡Buena pesca! Encontraste una captura especial y ganaste *¥${reward.toLocaleString()} ${currency}*.`;
    } else if (roll < 0.85) {
      const reward = Math.floor(Math.random() * 1501) + 2000;
      db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
      text = `La jornada salió bien: ganaste *¥${reward.toLocaleString()} ${currency}*.`;
    } else {
      text = pickRandom(['El agua estuvo tranquila, pero hoy no hubo capturas.', 'Los peces no se acercaron; puedes volver a intentarlo más tarde.', 'Disfrutaste de una tarde junto al río, aunque no encontraste nada.']);
    }
    db.setChatUser(msg.chat, msg.sender, 'lastfish', Date.now() + 8 * 60 * 1000);
    await sock.sendMessage(msg.chat, { text: `「✿」 ${text}` }, { quoted: msg });
  }
};
function msToTime(duration) {
  const seconds = Math.floor((duration / 1000) % 60);
  const minutes = Math.floor((duration / (1000 * 60)) % 60);
  return minutes === 0 ? `${seconds} segundo${seconds !== 1 ? 's' : ''}` : `${minutes} minuto${minutes !== 1 ? 's' : ''}, ${seconds} segundo${seconds !== 1 ? 's' : ''}`;
}
function pickRandom(list) { return list[Math.floor(Math.random() * list.length)]; }
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
