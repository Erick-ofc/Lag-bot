import db from './runtime.js';
const definition = {
  command: ['cazar', 'hunt'],
  category: 'economy',
  description: 'Explorar la naturaleza y encontrar recompensas.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lasthunt', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const stamina = Math.floor(Math.random() * 5) + 1;
    if (user.stamina < stamina) return msg.reply(`ꕥ No tienes suficiente stamina para explorar. Usa *${usedPrefix}heal* para recuperarte.`);
    if (Date.now() < user.lasthunt) return msg.reply(`ꕥ Debes esperar *${msToTime(user.lasthunt - Date.now())}* antes de volver a explorar.`);
    user.stamina -= stamina;
    db.setChatUser(msg.chat, msg.sender, 'stamina', user.stamina);
    const roll = Math.random();
    let message;
    if (roll < 0.4) {
      const reward = Math.floor(Math.random() * 3001) + 7000;
      db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
      message = `Exploraste el bosque y encontraste un alijo de suministros: ganaste *¥${reward.toLocaleString()} ${currency}*.`;
    } else if (roll < 0.7) {
      message = 'Encontraste huellas y observaste animales a distancia, pero no hallaste ningún objeto de valor.';
    } else {
      message = 'El sendero estaba tranquilo; disfrutaste del paisaje y descubriste una ruta nueva.';
    }
    db.setChatUser(msg.chat, msg.sender, 'lasthunt', Date.now() + 15 * 60 * 1000);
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
