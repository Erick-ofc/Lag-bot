import db from './runtime.js';
const definition = {
  command: ['w', 'work', 'chambear', 'trabajar'],
  category: 'economy',
  description: 'Ganar coins trabajando.',
  run: async ({ msg, sock, usedPrefix, command }) => {
    const chat = db.getChat(msg.chat);
    if (chat.adminonly || !chat.economy) {
      return msg.reply(`ꕥ Los comandos de *Economía* están desactivados en este grupo.\n\nUn *administrador* puede activarlos con el comando:\n» *${usedPrefix}economy on*`);
    }
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const settings = db.getSettings(botId);
    const monedas = settings.currency || 'coins';
    db.setCreate('chat_users', [msg.chat, msg.sender], 'lastwork', 0);
    const user = db.getChatUser(msg.chat, msg.sender);
    const cooldown = 3 * 60 * 1000;
    if (Date.now() < user.lastwork) {
      const tiempoRestante = formatTime(user.lastwork - Date.now());
      return sock.reply(msg.chat, `ꕥ Debes esperar *${tiempoRestante}* para usar *${usedPrefix + command}* de nuevo.`, msg);
    }
    const reward = Math.floor(Math.random() * 2001) + 2000;
    db.setChatUser(msg.chat, msg.sender, 'lastwork', Date.now() + cooldown);
    db.setChatUser(msg.chat, msg.sender, 'coins', (user.coins || 0) + reward);
    await sock.sendMessage(msg.chat, { text: `❀ ${pickRandom(trabajo)} *¥${reward.toLocaleString()} ${monedas}*.` }, { quoted: msg });
  }
};

function formatTime(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const parts = [];
  if (minutes > 0) parts.push(`${minutes} minuto${minutes !== 1 ? 's' : ''}`);
  parts.push(`${seconds} segundo${seconds !== 1 ? 's' : ''}`);
  return parts.join(' ');
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const trabajo = [
  'Trabajas como recolector de fresas y ganas',
  'Eres asistente en un taller de cerámica y obtienes',
  'Diseñas páginas web y ganas',
  'Eres fotógrafo y recibes',
  'Trabajas en una tienda de mascotas y ganas',
  'Eres narrador de audiolibros y obtienes',
  'Trabajas en el departamento de arte y ganas',
  'Trabajas como jardinero en un parque y recibes',
  'Eres DJ en una fiesta y ganas',
  'Hiciste un mural en una cafetería y te dieron',
  'Trabajas como diseñador de interiores y ganas',
  'Eres conductor de autobús turístico y obtienes',
  'Preparas sushi en un restaurante y ganas',
  'Trabajas como asistente de investigación y recibes',
  'Eres especialista en marketing de contenidos y ganas',
  'Trabajas en una granja orgánica y obtienes',
  'Eres bailarín en un espectáculo y ganas',
  'Organizas ferias de arte y recibes',
  'Eres escritor freelance y ganas',
  'Hiciste un diseño gráfico para una campaña y te pagaron',
  'Trabajas como mecánico y ganas',
  'Eres técnico de sonido en conciertos y obtienes',
  'Trabajas como desarrollador de aplicaciones y ganas',
  'Trabajas como estilista y recibes',
  'Trabajas en una librería y ganas',
  'Llevas un blog de viajes y ganas',
  'Trabajas como barista en una cafetería y recibes',
  'Eres entrenador de mascotas y ganas',
  'Trabajas en una productora de cine y obtienes',
  'Eres investigador de mercados y ganas',
  'Trabajas como repartidor de comida y recibes',
  'Eres especialista en atención al cliente y ganas',
  'Trabajas como ilustrador y recibes',
  'Eres chef y ganas',
  'Organizas un festival de música y obtienes',
  'Eres creador de contenido y ganas'
];

import { runLegacyEconomyPlugin } from './runtime.js';

const handler = async (message, context) => runLegacyEconomyPlugin(definition, message, context);
handler.command = definition.command || [];
handler.help = definition.command || [];
handler.tags = [definition.category || 'economy'];
handler.description = definition.description || 'Comando de economía.';
export default handler;
