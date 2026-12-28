import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const PIE = '\n\n> Locking system🌩️';
const EDAD_RAPIDA = 20;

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
    } catch (e) {
        if (headerImage) throw e;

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
    await rename(tmp, ARCHIVO);
}

async function descargar(url, destino) {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(destino, Buffer.from(await res.arrayBuffer()));
}

async function obtenerAvatarSeguro(conn, candidatos, destino) {
    const ids = [...new Set(candidatos.filter(id => id && !String(id).endsWith('@g.us')))];
    for (const id of ids) {
        try {
            const url = await conn.profilePictureUrl(id, 'image');
            if (url?.startsWith('http')) { await descargar(url, destino); return true; }
        } catch {  }
    }
    return false;
}
const limpiarTexto = (str) => String(str || '')
    .replace(/[^a-zA-Z0-9 áéíóúÁÉÍÓÚñÑ._-]/g, '')
    .toUpperCase().substring(0, 22).trim() || 'DESCONOCIDO';

async function generarTarjeta(conn, registro, candidatosAvatar, banner) {
    const dir = join(tmpdir(), `lag-reg-${process.pid}-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    const fondo = join(dir, 'fondo.jpg'), foto = join(dir, 'foto.jpg'), salida = join(dir, 'tarjeta.jpg');
    try {
        await descargar(banner, fondo);
        const tieneFoto = await obtenerAvatarSeguro(conn, candidatosAvatar, foto);
        const txtViajero = limpiarTexto(`${registro.nombre} (${String(registro.numero || '').slice(-4)})`);
        const txtEdad = limpiarTexto(`EDAD ${registro.edad} ANOS`);
        const iniciales = limpiarTexto(registro.nombre).split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('') || '?';
        const avatarFiltro = tieneFoto
            ? `[1:v]scale=200:200:force_original_aspect_ratio=increase,crop=200:200,`
            : `[1:v]drawtext=text='${iniciales}':x=(w-text_w)/2:y=(h-text_h)/2:fontsize=84:fontcolor=white,`;

        const filtro =
            `[0:v]scale=800:500:force_original_aspect_ratio=increase,crop=800:500[bg];` +
            avatarFiltro + `format=yuva420p,` +
            `geq=lum='p(X,Y)':cb='p(X,Y)':cr='p(X,Y)':a='if(lte((X-100)*(X-100)+(Y-100)*(Y-100),100*100),255,0)'[avt];` +
            `[bg][avt]overlay=(W-w)/2:45,` +
            `drawtext=text='VIAJERO\\: ${txtViajero}':x=(w-text_w)/2:y=275:fontsize=34:fontcolor=white:borderw=3:bordercolor=black,` +
            `drawtext=text='${txtEdad}':x=(w-text_w)/2:y=330:fontsize=32:fontcolor=white:borderw=3:bordercolor=black,` +
            `drawtext=text='DIMENSION\\: LAG BOT OFICIAL':x=(w-text_w)/2:y=385:fontsize=32:fontcolor=lime:borderw=3:bordercolor=black,` +
            `drawtext=text='> Locking system':x=(w-text_w)/2:y=440:fontsize=24:fontcolor=lime:borderw=2:bordercolor=black[out]`;

        const candidatos = ['ffmpeg'];
        try {
            const estatico = (await import('ffmpeg-static')).default;
            if (estatico && existsSync(estatico)) candidatos.push(estatico);
        } catch {  }
        let ultimoError = null;
        for (const ffmpeg of candidatos) {
            try {
                const entradaFoto = tieneFoto ? ['-i', foto] : ['-f', 'lavfi', '-i', 'color=c=0x1f2937:s=200x200'];
                await execFileAsync(ffmpeg, ['-y', '-i', fondo, ...entradaFoto,
                    '-filter_complex', filtro, '-map', '[out]', '-frames:v', '1', salida],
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
    const { conn, args = [], prefix = '.', senderJid, senderOriginalJid, senderNumber, pushName, config } = ctx;
    const jid = senderJid || msg.key.participant || msg.key.remoteJid;
    const numero = String(senderNumber || '').replace(/\D/g, '') || null;
    const lid = [senderOriginalJid, senderJid, msg.key.participant, jid].find(id => String(id || '').endsWith('@lid')) || null;
    const candidatosAvatar = [numero ? `${numero}@s.whatsapp.net` : null, senderJid || jid, lid];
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
            const imagen = await generarTarjeta(conn, r, candidatosAvatar, config?.banner);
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
