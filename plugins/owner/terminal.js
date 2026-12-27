import cp, { exec as _exec } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(_exec).bind(cp);

const MAX_OUTPUT = 6000;
const MAX_BUFFER = 1024 * 1024;
const TIMEOUT = 30_000;
const FENCE = String.fromCharCode(96).repeat(3);

function formatOutput(value) {
    const output = String(value || '').trim();
    if (!output) return '';
    const clipped = output.length > MAX_OUTPUT
        ? output.slice(0, MAX_OUTPUT) + '\n… salida recortada por el límite de LAG BOT.'
        : output;
    return FENCE + '\n' + clipped + '\n' + FENCE;
}

async function sendReply(conn, msg, text) {
    return conn.sendMessage(msg.key.remoteJid, { text }, { quoted: msg });
}

const handler = async (msg, { conn, args, isOwner }) => {
    if (!isOwner) return;

    const command = args.join(' ').trim();
    if (!command) {
        return sendReply(conn, msg, '《✿》 Ejecuta un comando.\nEjemplo: *.r pm2 list*');
    }

    try {
        await conn.sendMessage(msg.key.remoteJid, {
            react: { text: '🕒', key: msg.key },
        });

        const { stdout, stderr } = await exec(command, {
            cwd: process.cwd(),
            timeout: TIMEOUT,
            maxBuffer: MAX_BUFFER,
            encoding: 'utf8',
        });

        await conn.sendMessage(msg.key.remoteJid, {
            react: { text: '✔️', key: msg.key },
        });

        const sections = [];
        if (stdout?.trim()) sections.push('Salida:\n' + formatOutput(stdout));
        if (stderr?.trim()) sections.push('Errores:\n' + formatOutput(stderr));

        return sendReply(
            conn,
            msg,
            sections.join('\n\n') || '《✿》 Comando ejecutado sin salida.'
        );
    } catch (error) {
        await conn.sendMessage(msg.key.remoteJid, {
            react: { text: '✖️', key: msg.key },
        });

        const details = [
            error?.message || String(error),
            error?.stdout?.trim() ? '\nSalida:\n' + formatOutput(error.stdout) : '',
            error?.stderr?.trim() ? '\nErrores:\n' + formatOutput(error.stderr) : '',
        ].join('');

        return sendReply(conn, msg, '《✧》 No se pudo ejecutar el comando:\n' + details);
    }
};

handler.command = ['r', 'exec', 'ejecutar', '$'];
handler.tags = ['owner'];
handler.help = ['r <comando>', 'exec <comando>'];
handler.description = 'Ejecuta comandos del sistema (solo Owner)';
export default handler;
