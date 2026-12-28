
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
const caja = (titulo, filas) => [
    `╭─◢ *${titulo}* ◣`,
    ...filas.map(([e, t]) => `║『${e}』${t}`),
    '╰────',
].join('\n');
const enmascarar = (n) => n ? `•••${String(n).slice(-4)}` : 'sin resolver';

async function enviarBotones(conn, msg, body, buttons, config) {
    const chatId = msg.key.remoteJid;
    const interactive = {
        body: body + PIE,
        footer: 'Powered by Lag System',
        nativeFlow: { buttons },
    };
    if (config?.banner) {
        interactive.header = { title: config.nombre || config.name || 'LAG BOT', image: { url: config.banner } };
    }
    try {
        return await conn.sendMessage(chatId, { interactive }, { quoted: msg });
    } catch {
        const opciones = buttons.filter(b => b.type === 'quick_reply').map(b => `║『↪』${b.text}: *${b.id}*`).join('\n');
        return conn.sendMessage(chatId, { text: body + (opciones ? `\n${opciones}` : '') + PIE }, { quoted: msg });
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
        } catch { /* foto privada: iniciales */ }

        const fuente = buscarFuente();
        const fuenteArg = fuente ? `:fontfile='${fuente}'` : '';
        const ultimos4 = registro.numero ? registro.numero.slice(-4) : '';
        const iniciales = registro.nombre.split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || '?';
        const texto = (t, y, size, color = 'white') =>
            `drawtext=text='${escTexto(t)}'${fuenteArg}:fontsize=${size}:fontcolor=${color}:borderw=4:bordercolor=black:x=(w-text_w)/2:y=${y}`;
        const lineaViajero = `VIAJERO: ${registro.nombre.toUpperCase()}${ultimos4 ? ` ${ultimos4}` : ''}`;
        const tamViajero = lineaViajero.length > 26 ? 40 : lineaViajero.length > 20 ? 48 : 56;

        // Círculo grande centrado arriba (360px)
        const entradaFoto = tieneFoto
            ? ['-i', foto]
            : ['-f', 'lavfi', '-i', 'color=c=0x2b6cb0:s=360x360'];
        const circulo = `geq=r='if(gt(pow(X-180,2)+pow(Y-180,2),pow(168,2)),20,r(X,Y))':g='if(gt(pow(X-180,2)+pow(Y-180,2),pow(168,2)),20,g(X,Y))':b='if(gt(pow(X-180,2)+pow(Y-180,2),pow(168,2)),20,b(X,Y))':a='if(lte(pow(X-180,2)+pow(Y-180,2),pow(178,2)),255,0)'`;
        const filtroFoto = tieneFoto
            ? `[1:v]scale=360:360:force_original_aspect_ratio=increase,crop=360:360,format=rgba,${circulo}[avatar]`
            : `[1:v]format=rgba,drawtext=text='${escTexto(iniciales)}'${fuenteArg}:fontsize=160:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2,${circulo}[avatar]`;
        const filtro = [
            '[0:v]scale=1000:625:force_original_aspect_ratio=increase,crop=1000:625[bg]',
            filtroFoto,
            '[bg][avatar]overlay=(W-w)/2:18[conFoto]',
            `[conFoto]${texto(lineaViajero, 392, tamViajero)},`
            + `${texto(`EDAD: ${registro.edad} AÑOS`, 458, 46)},`
            + `${texto('DIMENSION: LAG BOT OFICIAL', 518, 46, '0x00E600')},`
            + `${texto('> Locking system', 578, 30, '0x7CFC9A')}[out]`,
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
            return enviarBotones(conn, msg, caja('REGISTRO DEL BOT', [['✧','No pude guardar tu registro'],['🫟','El archivo anterior no se tocó']]), botonesAyuda, config);
        }
        const r = resultado.registro;
        const titulo = resultado.yaEstaba ? 'REGISTRO ACTUALIZADO' : '¡REGISTRADO!';
        const datos = caja(titulo, [
            ['✏️', `Bot: ${config?.nombre || config?.name || 'LAG BOT'}`],
            ['🏮', `user: ${r.nombre}`],
            ['🎂', `Edad: ${r.edad} años`],
            ['📱', `Número: ${enmascarar(r.numero)}`],
            ['🌱', 'Estado: Registrado'],
        ]) + '\n© Locos y asociados';
        const botones = [boton(`${prefix}reg ver`, '👤 Ver mi registro'), boton(`${prefix}menu`, '📋 Menú')];
    
        try {
            const imagen = await generarTarjeta(conn, r, jid, config?.banner);
            await conn.sendMessage(msg.key.remoteJid, { image: imagen, caption: datos + PIE }, { quoted: msg });
            return enviarBotones(conn, msg, caja('TARJETA DE VIAJERO', [['🎴','Tu tarjeta quedó lista'],['🏮',`user: ${r.nombre}`]]) + '\n© Locos y asociados\nSelecciona una opción:', botones, config);
        } catch {
            return enviarBotones(conn, msg, datos, botones, config);
        }
    }

    if (/^(rapido|rápido|quick)$/i.test(texto)) {
        const nombre = String(pushName || msg.pushName || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Viajero';
        return registrar(nombre, EDAD_RAPIDA, true);
    }

    if (!texto || /^(ayuda|help)$/i.test(texto)) {
        return enviarBotones(conn, msg,
            caja('REGISTRO DEL BOT', [
                ['✏️', `Bot: ${config?.nombre || config?.name || 'LAG BOT'}`],
                ['🏮', `user: ${pushName || msg.pushName || 'Usuario'}`],
                ['📝', 'Estado: Sin registrar'],
                ['🌾', `Manual: ${prefix}reg Nombre, edad`],
            ]) + `\n© Locos y asociados\nToca *Registro rápido ✏️* y quedas registrado con tu nombre de WhatsApp y ${EDAD_RAPIDA} años.\nEjemplo manual: *${prefix}reg Adriano, 25*`,
            botonesAyuda, config);
    }

    if (/^(ver|mi)$/i.test(texto)) {
        let data; try { data = await leerRegistros(); } catch { return enviarBotones(conn, msg, '⚠️ El archivo de registros está dañado, avisa a un owner. No se tocó nada.', botonesAyuda, config); }
        const encontrado = buscar(data);
        if (!encontrado) return enviarBotones(conn, msg, caja('REGISTRO DEL BOT', [['🏮',`user: ${pushName || msg.pushName || 'Usuario'}`],['📝','Estado: Sin registrar']]) + `\n© Locos y asociados\nToca *Registro rápido ✏️* o usa *${prefix}reg Nombre, edad*`, botonesAyuda, config);
        const r = encontrado[1];
        return enviarBotones(conn, msg,
            caja('TU REGISTRO', [
                ['✏️', `Bot: ${config?.nombre || config?.name || 'LAG BOT'}`],
                ['🏮', `user: ${r.nombre}`],
                ['🎂', `Edad: ${r.edad} años`],
                ['📱', `Número: ${enmascarar(r.numero)}`],
                ['🌱', 'Estado: Registrado'],
            ]) + '\n© Locos y asociados\nSelecciona una opción:',
            [boton(`${prefix}reg actualizar`, '🔄 Actualizar mis datos'), boton(`${prefix}reg borrar`, '🗑️ Borrar mi registro'), boton(`${prefix}menu`, '📋 Menú')], config);
    }

    if (/^actualizar$/i.test(texto)) {
        return enviarBotones(conn, msg,
            caja('ACTUALIZAR REGISTRO', [['🏮',`user: ${pushName || msg.pushName || 'Usuario'}`],['🌾',`Manual: ${prefix}reg Nombre, edad`]]) + '\n© Locos y asociados\nToca *Registro rápido ✏️* o escribe el comando manual.',
            botonesAyuda, config);
    }

    if (/^(borrar|salir|eliminar)$/i.test(texto)) {
        return enviarBotones(conn, msg,
            caja('BORRAR REGISTRO', [['🏮',`user: ${pushName || msg.pushName || 'Usuario'}`],['✧','Se borra solo tu registro']]) + '\n© Locos y asociados\n¿Seguro? Después el bot te pedirá registrarte otra vez.',
            [boton(`${prefix}reg borrar si`, '🗑️ Sí, borrar'), boton(`${prefix}reg ver`, '👤 Ver mi registro')], config);
    }
    if (/^(borrar|salir|eliminar)\s+si$/i.test(texto)) {
        try {
            const borrado = await conCandado(async () => {
                const data = await leerRegistros();
                const encontrado = buscar(data);
                if (!encontrado) return false;
                delete data[encontrado[0]];
                await guardarRegistros(data);
                return true;
            });
            return enviarBotones(conn, msg,
                caja('REGISTRO DEL BOT', [['🏮',`user: ${pushName || msg.pushName || 'Usuario'}`],['📝', borrado ? 'Estado: Registro borrado' : 'Estado: Sin registrar']]) + '\n© Locos y asociados\nPrueba cualquier comando y verás el bloqueo.',
                botonesAyuda, config);
        } catch {
            return enviarBotones(conn, msg, caja('REGISTRO DEL BOT', [['✧','No pude borrar tu registro']]), botonesAyuda, config);
        }
    }

    const m = texto.match(/^(.+?)[,\s]+(\d{1,3})\s*(?:años)?$/i);
    const nombre = m?.[1]?.replace(/\s+/g, ' ').trim();
    const edad = Number(m?.[2]);
    if (!m || nombre.length < 2 || nombre.length > 40 || !/^[\p{L} .'-]+$/u.test(nombre) || edad < 5 || edad > 120) {
        return enviarBotones(conn, msg,
            caja('REGISTRO DEL BOT', [['✧','Formato no válido'],['🌾',`Manual: ${prefix}reg Nombre, edad`]]) + `\n© Locos y asociados\nToca *Registro rápido ✏️* o usa el manual. Ejemplo: *${prefix}reg Adriano, 25*`,
            botonesAyuda, config);
    }
    return registrar(nombre, edad, false);
};

handler.command = ['reg', 'registro'];
handler.tags = ['registro'];
handler.help = ['reg'];
handler.description = 'Regístrate rápido con un botón o manual: .reg Nombre, edad';

export default handler;
