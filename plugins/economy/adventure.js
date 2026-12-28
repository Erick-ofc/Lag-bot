import db from './runtime.js';
const definition = {
  command: ['adventure', 'aventura'],
  category: 'economy',
  description: 'Ir de aventuras para ganar coins.',
  run: async ({ msg, sock, usedPrefix, command }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) return sock.reply(msg.chat, `ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`, msg);
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const currency = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastadventure', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const stamina = Math.floor(Math.random() * 5) + 1;
    if (user.stamina < stamina) return msg.reply(`ꕥ No tienes suficiente stamina para salir de aventura. Usa *${usedPrefix}heal* para recuperarte.`);
    const magic = Math.floor(Math.random() * 12) + 1;
    if (user.magic < magic) return msg.reply(`ꕥ No tienes suficiente magia. Usa *${usedPrefix}heal* para recuperarla.`);
    if (user.health < 5) return msg.reply(`ꕥ No tienes suficiente salud para aventurarte. Usa *${usedPrefix}heal* para recuperarte.`);
    const remaining = user.lastadventure - Date.now();
    if (remaining > 0) return sock.reply(msg.chat, `ꕥ Debes esperar *${msToTime(remaining)}* para usar *${usedPrefix + command}* de nuevo.`, msg);
    user.magic -= magic;
    user.stamina -= stamina;
    db.setChatUser(msg.chat, msg.sender, 'magic', user.magic);
    db.setChatUser(msg.chat, msg.sender, 'stamina', user.stamina);
    const roll = Math.random();
    const healthLoss = Math.floor(Math.random() * 20) + 1;
    let message;
    if (roll < 0.4) {
      const reward = Math.floor(Math.random() * 4001) + 14000;
      user.coins += reward;
      user.health = Math.max(0, user.health - healthLoss);
      db.setChatUser(msg.chat, msg.sender, 'coins', user.coins);
      db.setChatUser(msg.chat, msg.sender, 'health', user.health);
      message = pickRandom([
        `Rescataste un antiguo libro mágico y recibiste *¥${reward.toLocaleString()} ${currency}*.`,
        `Encontraste un relicario en las ruinas y recibiste *¥${reward.toLocaleString()} ${currency}*.`,
        `Resolviste el acertijo de una cripta y recibiste *¥${reward.toLocaleString()} ${currency}*.`,
        `Ayudaste a una aldea y te recompensaron con *¥${reward.toLocaleString()} ${currency}*.`
      ]);
    } else if (roll < 0.7) {
      const loss = Math.min(Math.floor(Math.random() * 2001) + 9000, (user.coins || 0) + (user.bank || 0));
      if (user.coins >= loss) user.coins -= loss;
      else { const rest = loss - user.coins; user.coins = 0; user.bank = Math.max(0, user.bank - rest); db.setChatUser(msg.chat, msg.sender, 'bank', user.bank); }
      user.health = Math.max(0, user.health - healthLoss);
      db.setChatUser(msg.chat, msg.sender, 'coins', user.coins);
      db.setChatUser(msg.chat, msg.sender, 'health', user.health);
      message = `Una ruta complicada te hizo perder parte del botín: *¥${loss.toLocaleString()} ${currency}*.`;
    } else {
      message = pickRandom(['Exploraste ruinas antiguas y aprendiste secretos ocultos.', 'Recorriste un bosque encantado y descubriste nuevas rutas.', 'Visitaste una aldea remota y escuchaste relatos antiguos.']);
    }
    db.setChatUser(msg.chat, msg.sender, 'lastadventure', Date.now() + 20 * 60 * 1000);
    await sock.sendMessage(msg.chat, { text: `「✿」 ${message}` }, { quoted: msg });
  }
};
function msToTime(ms) {
  const seconds = Math.floor((ms / 1000) % 60), minutes = Math.floor((ms / 60000) % 60);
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
