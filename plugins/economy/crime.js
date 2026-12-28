import db from './runtime.js';
const definition = {
  command: ['crime', 'crimen'],
  category: 'economy',
  description: 'Completar una misión ficticia de riesgo.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastcrime', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const remaining = user.lastcrime - Date.now();
    if (remaining > 0) return msg.reply(`ꕥ Debes esperar *${msToTime(remaining)}* antes de otra misión.`);
    const success = Math.random() < 0.55;
    let message;
    if (success) {
      const reward = Math.floor(Math.random() * 2001) + 5000;
      db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
      message = `Completaste una misión ficticia de sigilo y recibiste *¥${reward.toLocaleString()} ${currency}*.`;
    } else {
      message = 'La misión no salió como esperabas. No perdiste monedas; puedes volver a intentarlo después del tiempo de espera.';
    }
    db.setChatUser(msg.chat, msg.sender, 'lastcrime', Date.now() + 7 * 60 * 1000);
    await sock.sendMessage(msg.chat, { text: `「✿」 ${message}` }, { quoted: msg });
  }
};
function msToTime(ms) {
  const seconds = Math.floor((ms / 1000) % 60), minutes = Math.floor((ms / 60000) % 60);
  return minutes === 0 ? `${seconds} segundo${seconds !== 1 ? 's' : ''}` : `${minutes} minuto${minutes !== 1 ? 's' : ''}, ${seconds} segundo${seconds !== 1 ? 's' : ''}`;
}
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
