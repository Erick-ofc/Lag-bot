import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const handler = async (msg, { conn, isOwner }) => {
    const chatId = msg.key.remoteJid;

    // Se valida al usuario que envía el comando, incluso si llegó desde un botón.
    if (!isOwner) {
        return conn.sendMessage(chatId, {
            text: '《✧》 Este comando es solo para owners.\\n> Usa *.menu* si quieres ver los comandos que sí puedes usar'
        }, { quoted: msg });
    }

    await conn.sendMessage(chatId, {
        text: '《❀》Reiniciando socket porfavor espera un poco en lo que revivo xd ദ്ദി（• ˕ •マ.ᐟ'
    }, { quoted: msg });

    const storageDir = path.join(process.cwd(), 'storage');
    await mkdir(storageDir, { recursive: true });
    await writeFile(
        path.join(storageDir, '.lagbot-restart-notice.json'),
        JSON.stringify({ chatId, createdAt: new Date().toISOString() }),
        'utf8'
    );

    // El supervisor de index.js interpreta el código 75 como reinicio solicitado.
    setTimeout(() => process.exit(75), 1000);
};

handler.command = ['restart', 'reiniciar'];
handler.tags = ['owner'];
handler.help = ['restart'];
handler.description = 'Reinicia LAG BOT y avisa cuando vuelva a estar operativo';

export default handler;
