import db from './runtime.js';
const definition = {
  command: ['mine', 'minar'],
  category: 'economy',
  description: 'Realizar trabajos de minería y ganar coins.',
  run: async ({ msg, sock, usedPrefix }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    const botId = sock?.user?.id.split(':')[0] + '@s.whatsapp.net';
    const monedas = db.getSettings(botId).currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastmine', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const stamina = Math.floor(Math.random() * 5) + 1;
    if (user.stamina < stamina) return msg.reply(`ꕥ No tienes suficiente energía para ir a minar. Usa *${usedPrefix}heal* para recuperarte.`);
    const remaining = user.lastmine - Date.now();
    if (remaining > 0) return msg.reply(`ꕥ Debes esperar *${msToTime(remaining)}* para minar de nuevo.`);
    user.stamina -= stamina;
    db.setChatUser(msg.chat, msg.sender, 'stamina', user.stamina);
    db.setChatUser(msg.chat, msg.sender, 'lastmine', Date.now() + 10 * 60 * 1000);
    const legendary = Math.random() < 0.02;
    let reward = legendary ? Math.floor(Math.random() * 2001) + 11000 : Math.floor(Math.random() * 2501) + 7000;
    let narration = legendary ? '¡DESCUBRISTE UN TESORO LEGENDARIO!' : `En ${pickRandom(escenarios)}, ${pickRandom(mineria)}`;
    if (!legendary && Math.random() < 0.1) reward += Math.floor(Math.random() * 2001) + 2500;
    db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
    await sock.reply(msg.chat, `「✿」 ${narration} *${reward.toLocaleString()} ${monedas}*.`, msg);
  }
};
function msToTime(duration) {
  const seconds = Math.floor((duration / 1000) % 60);
  const minutes = Math.floor((duration / (1000 * 60)) % 60);
  return minutes === 0 ? `${seconds} segundo${seconds !== 1 ? 's' : ''}` : `${minutes} minuto${minutes !== 1 ? 's' : ''}, ${seconds} segundo${seconds !== 1 ? 's' : ''}`;
}
function pickRandom(list) { return list[Math.floor(Math.random() * list.length)]; }
const escenarios = ['una cueva antigua', 'la cima de una montaña', 'un valle escondido', 'una mina abandonada', 'las ruinas de un castillo', 'una playa desierta'];
const mineria = ['encontraste un cofre con', 'hallaste una bolsa llena de', 'descubriste un saco de', 'encontraste monedas antiguas por', 'bajo unas piedras, descubriste'];
import { runLegacyEconomyPlugin } from './runtime.js';
const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
