import { format } from 'node:util';

const MAXIMO = 200;
const estado = globalThis.__lagConsola || (globalThis.__lagConsola = { lineas: [], instalado: false });

function enmascarar(texto) {
    return String(texto)
        .replace(/\x1b\[[0-9;]*m/g, '')
        .replace(/(ghp_|gho_|github_pat_|sk-|xox[baprs]-)[A-Za-z0-9_\-]{8,}/g, '$1•••')
        .replace(/(Bearer|token|api[_-]?key|password|secret|clave)\s*[:=]?\s*\S+/gi, '$1 •••')
        .replace(/\b\d{7,}\b/g, (n) => `•••${n.slice(-4)}`)
        .slice(0, 400);
}

function guardar(nivel, args) {
    try {
        const hora = new Date().toLocaleTimeString('es-MX', { hour12: false });
        const texto = enmascarar(format(...args));
        for (const linea of texto.split('\n')) {
            if (linea.trim()) estado.lineas.push(`${hora} [${nivel}] ${linea}`);
        }
        if (estado.lineas.length > MAXIMO) estado.lineas.splice(0, estado.lineas.length - MAXIMO);
    } catch {}
}

if (!estado.instalado) {
    estado.instalado = true;
    for (const nivel of ['log', 'info', 'warn', 'error']) {
        const original = console[nivel].bind(console);
        console[nivel] = (...args) => {
            guardar(nivel, args);
            original(...args);
        };
    }
    guardar('info', ['[LAG BOT] Captura de consola activada por .consola']);
}

const boton = (id, text) => ({ type: 'quick_reply', id, text });

async function enviar(conn, msg, body, buttons, config) {
    const chatId = msg.key.remoteJid;
    const interactive = {
        body,
        footer: 'Powered by Lag System',
        nativeFlow: { buttons },
    };
    if (config?.banner) {
        interactive.header = { title: config.nombre || config.name || 'LAG BOT', image: { url: config.banner } };
    }
    try {
        return await conn.sendMessage(chatId, { interactive }, { quoted: msg });
    } catch {
        const opciones = buttons.map(b => `║『↪』${b.text}: *${b.id}*`).join('\n');
        return conn.sendMessage(chatId, { text: body + '\n' + opciones }, { quoted: msg });
    }
}

const handler = async (msg, { conn, args = [], isOwner, prefix = '.', config }) => {
    const chatId = msg.key.remoteJid;
    if (!isOwner) {
        return conn.sendMessage(chatId, { text: '《✧》 Este comando es solo para owners.' }, { quoted: msg });
    }
    const botones = [
        boton(`${prefix}consola`, '🔄 Actualizar'),
        boton(`${prefix}consola limpiar`, '🧹 Limpiar'),
    ];
    if (String(args[0] || '').toLowerCase() === 'limpiar') {
        estado.lineas.length = 0;
        guardar('info', ['[LAG BOT] Consola limpiada por owner']);
        return enviar(conn, msg, '╭─◢ *CONSOLA DEL BOT* ◣\n║『🧹』Buffer limpio.\n╰────\n© Locos y asociados\n\n> Locking system🌩️', botones, config);
    }
    const cantidad = Math.min(Math.max(parseInt(args[0], 10) || 30, 1), 80);
    const ultimas = estado.lineas.slice(-cantidad);
    let cuerpo = ultimas.length ? ultimas.join('\n') : 'Sin líneas capturadas todavía.';
    if (cuerpo.length > 3200) cuerpo = '…' + cuerpo.slice(-3200);
    const texto = [
        '╭─◢ *CONSOLA DEL BOT* ◣',
        `║『🖥️』Últimas ${ultimas.length} de ${estado.lineas.length} líneas`,
        '╰────',
        '```',
        cuerpo,
        '```',
        '© Locos y asociados',
        '',
        '> Locking system🌩️',
    ].join('\n');
    return enviar(conn, msg, texto, botones, config);
};

handler.command = ['consola'];
handler.tags = ['owner'];
handler.help = ['consola', 'consola 50', 'consola limpiar'];
handler.description = 'Muestra las últimas líneas de la consola del proceso';

export default handler;
