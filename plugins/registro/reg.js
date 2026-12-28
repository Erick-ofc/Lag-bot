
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

async function enviarBotones(conn, msg, body, buttons, config, headerImage = null) {
    const chatId = msg.key.remoteJid;
    const interactive = {
        body: body + PIE,
        footer: 'Powered by Lag System',
        nativeFlow: { buttons },
    };
    if (headerImage) {
        interactive.header = { title: config?.nombre || config?.name || 'LAG BOT', image: headerImage };
    } else if (config?.banner) {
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
        throw e; // JSON dañado: no pisar, avisar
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
        '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
        '/usr/local/share/fonts/DejaVuSans-Bold.ttf',
    ];
    return candidatas.find(f => existsSync(f)) || null;
}

const FUENTE_B64 = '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';
async function fuenteParaTarjeta(dir) {
    const sistema = buscarFuente();
    if (sistema) return sistema;
    const ruta = join(dir, 'fuente.ttf');
    await writeFile(ruta, Buffer.from(FUENTE_B64, 'base64'));
    return ruta;
}
async function candidatosFfmpeg() {
    const lista = [];
    try {
        const estatico = (await import('ffmpeg-static')).default;
        if (estatico && existsSync(estatico)) lista.push(estatico);
        else if (estatico) console.error('[LAG BOT] ffmpeg-static sin binario en:', estatico);
    } catch (e) { console.error('[LAG BOT] ffmpeg-static no disponible:', e.message); }
    lista.push('ffmpeg');
    return [...new Set(lista)];
}

async function generarTarjeta(conn, registro, jid, banner) {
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

        const fuente = await fuenteParaTarjeta(dir);
        const fuenteArg = fuente ? `:fontfile='${fuente}'` : '';
        const ultimos4 = registro.numero ? registro.numero.slice(-4) : '';
        const iniciales = registro.nombre.split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || '?';

        const texto = (t, y, size, color = 'white') =>
            `drawtext=text='${escTexto(t)}'${fuenteArg}:fontsize=${size}:fontcolor=${color}:borderw=4:bordercolor=black:x=(w-text_w)/2:y=${y}`;
        const lineaViajero = `VIAJERO: ${registro.nombre.toUpperCase()}${ultimos4 ? ` ${ultimos4}` : ''}`;
        const tamViajero = lineaViajero.length > 26 ? 40 : lineaViajero.length > 20 ? 48 : 56;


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

        let ultimoError = null;
        for (const ffmpeg of await candidatosFfmpeg()) {
            try {
                await execFileAsync(ffmpeg, ['-y', '-i', fondo, ...entradaFoto,
                    '-filter_complex', filtro, '-map', '[out]', '-frames:v', '1', '-q:v', '3', salida],
                    { timeout: 30000 });
                return await readFile(salida);
            } catch (e) {
                ultimoError = e;
                console.error(`[LAG BOT] Tarjeta: falló ${ffmpeg}:`, String(e.stderr || e.message).slice(-400));
            }
        }
        throw ultimoError || new Error('sin ffmpeg');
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
            try {
                return await enviarBotones(conn, msg, datos, botones, config, imagen);
            } catch (e) {
                console.error('[LAG BOT] Header con tarjeta rechazado, va como imagen:', e.message);
                await conn.sendMessage(msg.key.remoteJid, { image: imagen, caption: datos + PIE }, { quoted: msg });
                return enviarBotones(conn, msg, caja('TARJETA DE VIAJERO', [['🎴','Tu tarjeta quedó lista'],['🏮',`user: ${r.nombre}`]]) + '\n© Locos y asociados\nSelecciona una opción:', botones, config);
            }
        } catch (e) {
            console.error('[LAG BOT] No se generó la tarjeta, respaldo con banner:', e.message);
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
