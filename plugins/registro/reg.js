
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const PIE = '\n\n> Locking system🌩️';
const EDAD_RAPIDA = 20;
// plugins/registro/reg.js → raíz del bot → storage/registros.json
const ARCHIVO = fileURLToPath(new URL('../../storage/registros.json', import.meta.url));
const execFileAsync = promisify(execFile);
const boton = (id, text) => ({ type: 'quick_reply', id, text });

async function enviarBotones(conn, msg, body, buttons) {
    const chatId = msg.key.remoteJid;
    try {
        return await conn.sendMessage(chatId, {
            interactive: { body: body + PIE, footer: 'LAG BOT · Powered by Lag System', nativeFlow: { buttons } },
        }, { quoted: msg });
    } catch {
        const opciones = buttons.filter(b => b.type === 'quick_reply').map(b => `• ${b.text}: *${b.id}*`).join('\n');
        return conn.sendMessage(chatId, { text: body + (opciones ? `\n\n${opciones}` : '') + PIE }, { quoted: msg });
    }
}

let cola = Promise.resolve();
function conCandado(fn) { const r = cola.then(fn, fn); cola = r.catch(() => {}); return r; }

async function leerRegistros() {
    try {
        const data = JSON.parse(await readFile(ARCHIVO, 'utf8'));
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('formato');
        return data;
    } catch (e) {
        if (e.code === 'ENOENT') return {};
        throw e; 
    }
}
async function guardarRegistros(data) {
    await mkdir(dirname(ARCHIVO), { recursive: true });
    const tmp = `${ARCHIVO}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    await rename(tmp, ARCHIVO); // atómico
}

// ---------- Tarjeta imagen (ffmpeg-static ya viene en el repo; sin librerías nuevas) ----------
async function descargar(url, destino) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(destino, Buffer.from(await res.arrayBuffer()));
}
const escTexto = (s) => String(s).replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%');
function buscarFuente() {
    const candidatas = [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    ];
    return candidatas.find(f => existsSync(f)) || null;
}

async function generarTarjeta(conn, registro, jid, banner) {
    let ffmpeg = 'ffmpeg';
    try { ffmpeg = (await import('ffmpeg-static')).default || ffmpeg; } catch { /* usa el del sistema */ }
    const dir = join(tmpdir(), `lag-reg-${process.pid}-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    const fondo = join(dir, 'fondo.jpg'), foto = join(dir, 'foto.jpg'), salida = join(dir, 'tarjeta.jpg');
    try {
        await descargar(banner, fondo);
        let tieneFoto = false;
        try {
            const urlFoto = await conn.profilePictureUrl(jid, 'image');
            if (urlFoto) { await descargar(urlFoto, foto); tieneFoto = true; }
        } catch { }

        const fuente = buscarFuente();
        const fuenteArg = fuente ? `:fontfile='${fuente}'` : '';
        const corto = registro.numero ? `•••${registro.numero.slice(-4)}` : 'sin número';
        const iniciales = registro.nombre.split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || '?';
        const texto = (t, y, size, color = 'white') =>
            `drawtext=text='${escTexto(t)}'${fuenteArg}:fontsize=${size}:fontcolor=${color}:borderw=3:bordercolor=black:x=(w-text_w)/2:y=${y}`;

        const entradaFoto = tieneFoto
            ? ['-i', foto]
            : ['-f', 'lavfi', '-i', 'color=c=0x2b6cb0:s=340x340'];
        const filtroFoto = tieneFoto
            ? '[1:v]scale=340:340:force_original_aspect_ratio=increase,crop=340:340,format=rgba,geq=r=\'r(X,Y)\':g=\'g(X,Y)\':b=\'b(X,Y)\':a=\'if(lte(pow(X-170,2)+pow(Y-170,2),pow(168,2)),255,0)\'[avatar]'
            : `[1:v]format=rgba,drawtext=text='${escTexto(iniciales)}'${fuenteArg}:fontsize=150:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow(X-170,2)+pow(Y-170,2),pow(168,2)),255,0)'[avatar]`;

        const filtro = [
            '[0:v]scale=800:800:force_original_aspect_ratio=increase,crop=800:800,eq=brightness=-0.08[bg]',
            filtroFoto,
            '[bg][avatar]overlay=(W-w)/2:70[conFoto]',
            `[conFoto]drawbox=x=0:y=470:w=800:h=330:color=black@0.45:t=fill,`
            + `${texto(`VIAJERO: ${registro.nombre.toUpperCase()}`, 500, 44)},`
            + `${texto(`EDAD: ${registro.edad} AÑOS`, 565, 38)},`
            + `${texto(`NÚMERO: ${corto}`, 620, 38)},`
            + `${texto('> Locking system', 700, 34, '0x7CFC9A')}[out]`,
        ].join(';');

        await execFileAsync(ffmpeg, ['-y', '-i', fondo, ...entradaFoto,
            '-filter_complex', filtro, '-map', '[out]', '-frames:v', '1', '-q:v', '3', salida],
            { timeout: 30000 });
        return await readFile(salida);
    } finally {
        for (const f of [fondo, foto, salida]) unlink(f).catch(() => {});
    }
}

const handler = async (msg, ctx = {}) => {
    const { conn, args = [], prefix = '.', senderJid, senderNumber, pushName, config } = ctx;
    const jid = senderJid || msg.key.participant || msg.key.remoteJid;
    const numero = String(senderNumber || '').replace(/\D/g, '') || null;
    const lid = String(jid).endsWith('@lid') ? jid : null;
    const texto = args.join(' ').trim();
    const botonRapido = boton(`${prefix}reg rapido`, 'Registro rápido ✏️');
    const botonesAyuda = [botonRapido, boton(`${prefix}reg ver`, '👤 Ver mi registro')];

    const buscar = (data) => Object.entries(data).find(([k, v]) =>
        k === jid || (lid && v.lid === lid) || (numero && v.numero === numero));

    async function registrar(nombre, edad, rapido) {
        let resultado;
        try {
            resultado = await conCandado(async () => {
                const data = await leerRegistros();
                const encontrado = buscar(data);
                const ahora = new Date().toISOString();
                const clave = encontrado?.[0] || jid;
                data[clave] = {
                    nombre, edad, numero, jid, lid, rapido: Boolean(rapido),
                    registradoEn: encontrado?.[1]?.registradoEn || ahora,
                    actualizadoEn: ahora,
                };
                await guardarRegistros(data);
                return { registro: data[clave], yaEstaba: Boolean(encontrado) };
            });
        } catch {
            return enviarBotones(conn, msg, '⚠️ No pude guardar tu registro. El archivo anterior no se tocó.', botonesAyuda);
        }
        const r = resultado.registro;
        const titulo = resultado.yaEstaba ? '🔄 *REGISTRO ACTUALIZADO*' : '✅ *¡REGISTRADO!*';
        const datos = `${titulo}\n\n• Nombre: *${r.nombre}*\n• Edad: *${r.edad}*\n• Número: *${r.numero || 'sin resolver'}*`;
        const botones = [boton(`${prefix}reg ver`, '👤 Ver mi registro'), boton(`${prefix}menu`, '📋 Menú')];
        // Tarjeta con foto sobre el banner del bot; si falla, el registro ya quedó guardado.
        try {
            const imagen = await generarTarjeta(conn, r, jid, config?.banner);
            await conn.sendMessage(msg.key.remoteJid, { image: imagen, caption: datos + PIE }, { quoted: msg });
            return enviarBotones(conn, msg, '🎴 Tu tarjeta de viajero quedó lista.', botones);
        } catch {
            return enviarBotones(conn, msg, datos, botones);
        }
    }

    if (/^(rapido|rápido|quick)$/i.test(texto)) {
        const nombre = String(pushName || msg.pushName || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Viajero';
        return registrar(nombre, EDAD_RAPIDA, true);
    }

    if (!texto || /^(ayuda|help)$/i.test(texto)) {
        return enviarBotones(conn, msg,
            `📝 *REGISTRO LAG BOT*\n\nToca *Registro rápido ✏️* y quedas registrado con tu nombre de WhatsApp y ${EDAD_RAPIDA} años.\n\nO manual:\n*${prefix}reg Nombre, edad*\nEjemplo: *${prefix}reg Adriano, 25*`,
            botonesAyuda);
    }

    if (/^(ver|mi)$/i.test(texto)) {
        let data; try { data = await leerRegistros(); } catch { return enviarBotones(conn, msg, '⚠️ El archivo de registros está dañado, avisa a un owner. No se tocó nada.', botonesAyuda); }
        const encontrado = buscar(data);
        if (!encontrado) return enviarBotones(conn, msg, `👤 Aún no estás registrado.\n\nToca *Registro rápido ✏️* o usa *${prefix}reg Nombre, edad*`, botonesAyuda);
        const r = encontrado[1];
        return enviarBotones(conn, msg,
            `👤 *TU REGISTRO*\n\n• Nombre: *${r.nombre}*\n• Edad: *${r.edad}*\n• Número: *${r.numero || 'sin resolver'}*`,
            [boton(`${prefix}reg actualizar`, '🔄 Actualizar mis datos'), boton(`${prefix}menu`, '📋 Menú')]);
    }

    if (/^actualizar$/i.test(texto)) {
        return enviarBotones(conn, msg,
            `🔄 *ACTUALIZAR REGISTRO*\n\nToca *Registro rápido ✏️* o escribe:\n*${prefix}reg Nombre, edad*`,
            botonesAyuda);
    }

    const m = texto.match(/^(.+?)[,\s]+(\d{1,3})\s*(?:años)?$/i);
    const nombre = m?.[1]?.replace(/\s+/g, ' ').trim();
    const edad = Number(m?.[2]);
    if (!m || nombre.length < 2 || nombre.length > 40 || !/^[\p{L} .'-]+$/u.test(nombre) || edad < 5 || edad > 120) {
        return enviarBotones(conn, msg,
            `⚠️ Formato no válido.\n\nToca *Registro rápido ✏️* o usa *${prefix}reg Nombre, edad*\nEjemplo: *${prefix}reg Adriano, 25*`,
            botonesAyuda);
    }
    return registrar(nombre, edad, false);
};

handler.command = ['reg', 'registro'];
handler.tags = ['registro'];
handler.help = ['reg'];
handler.description = 'Regístrate rápido con un botón o manual: .reg Nombre, edad';

export default handler;
