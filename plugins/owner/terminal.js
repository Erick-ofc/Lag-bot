import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const PLUGINS_ROOT = path.join(ROOT, 'plugins');
const MAX_OUTPUT = 12000;

function resolvePluginPath(input = '') {
    const clean = String(input).replace(/\\/g, '/').trim();
    if (!clean || clean.startsWith('/') || clean.split('/').some(part => !part || part === '..' || part === '.')) {
        throw new Error('Ruta no permitida. Usa rutas dentro de plugins/.');
    }

    const relative = clean.replace(/^plugins\//, '');
    const target = path.resolve(PLUGINS_ROOT, relative);
    if (target !== PLUGINS_ROOT && !target.startsWith(PLUGINS_ROOT + path.sep)) {
        throw new Error('Ruta fuera de plugins/.');
    }
    return target;
}

async function listDirectory(input) {
    const target = resolvePluginPath(input);
    const info = await stat(target);
    if (!info.isDirectory()) throw new Error('La ruta indicada no es una carpeta.');

    const entries = await readdir(target, { withFileTypes: true });
    return entries
        .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))
        .map(entry => \`\${entry.isDirectory() ? '[DIR] ' : '[FILE]'} \${entry.name}\`)
        .join('\n') || '(carpeta vacía)';
}

async function readPluginFile(input) {
    const target = resolvePluginPath(input);
    const info = await stat(target);
    if (!info.isFile()) throw new Error('La ruta indicada no es un archivo.');
    if (!/\.(js|json|md|txt)$/i.test(target)) {
        throw new Error('Solo se permite leer archivos de código y documentación dentro de plugins/.');
    }
    if (info.size > MAX_OUTPUT) {
        throw new Error('El archivo supera el límite de 12 KB para mostrarlo por WhatsApp.');
    }
    return readFile(target, 'utf8');
}

const handler = async (msg, { conn, args, isBotOwner, config }) => {
    const chatId = msg.key.remoteJid;

    if (!isBotOwner || config.tipo !== 'Principal') {
        return conn.sendMessage(chatId, {
            text: '《✧》 El administrador de archivos está reservado al propietario principal.'
        }, { quoted: msg });
    }

    const operation = String(args[0] || '').toLowerCase();
    const target = args.slice(1).join(' ').trim();

    try {
        if (operation === 'help' || operation === 'ayuda') {
            return conn.sendMessage(chatId, {
                text: [
                    '《✿》 ADMINISTRADOR LAG BOT',
                    '',
                    '$ls plugins/owner',
                    '$cat plugins/owner/reload.js',
                    '$ls plugins/sockets',
                    '',
                    'Solo permite listar carpetas y leer archivos de plugins/.',
                    'No ejecuta instrucciones arbitrarias del sistema.'
                ].join('\n')
            }, { quoted: msg });
        }

        if (operation === 'ls') {
            const output = await listDirectory(target);
            const fence = String.fromCharCode(96).repeat(3);
            return conn.sendMessage(chatId, {
                text: \`《✿》 CONTENIDO: \${target}\n\n\${fence}text\n\${output.slice(0, MAX_OUTPUT)}\n\${fence}\`
            }, { quoted: msg });
        }

        if (operation === 'cat') {
            const output = await readPluginFile(target);
            const fence = String.fromCharCode(96).repeat(3);
            return conn.sendMessage(chatId, {
                text: \`《✿》 ARCHIVO: \${target}\n\n\${fence}js\n\${output}\n\${fence}\`
            }, { quoted: msg });
        }

        return conn.sendMessage(chatId, {
            text: '《✧》 Comando no permitido. Usa $help para ver las opciones.'
        }, { quoted: msg });
    } catch (error) {
        return conn.sendMessage(chatId, {
            text: \`《✧》 \${error.message}\`
        }, { quoted: msg });
    }
};

handler.command = ['$'];
handler.tags = ['owner'];
handler.help = ['$ls', '$cat'];
handler.description = 'Administrador seguro para listar y consultar archivos de plugins';

export default handler;
