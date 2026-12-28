import { readFile, unlink, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getEconomy, economyDisabled } from './storage.js';
import { getUserProgress, getCatalog, countUnlocked } from '../../lib/achievementSystem.js';

const PIE = '\n\n> Locking system🌩️';
const REGISTROS = new URL('../../storage/registros.json', import.meta.url);
const execFileAsync = promisify(execFile);
const boton = (id, text) => ({ type: 'quick_reply', id, text });
const caja = (titulo, filas) => [
    `╭─◢ *${titulo}* ◣`,
    ...filas.map(([e, t]) => `║『${e}』${t}`),
    '╰────',
].join('\n');
const enmascarar = (n) => n ? `•••${String(n).slice(-4)}` : 'sin resolver';
const fmt = (n) => Number(n || 0).toLocaleString('es-MX');

async function enviarBotones(conn, msg, body, buttons, config, headerImage = null) {
    const chatId = msg.key.remoteJid;
    const interactive = {
        body,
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
        return conn.sendMessage(chatId, { text: body + (opciones ? `\n${opciones}` : '') }, { quoted: msg });
    }
}

async function leerRegistro(ids, numero) {
    let data = {};
    try {
        data = JSON.parse(await readFile(REGISTROS, 'utf8'));
    } catch (e) {
        if (e.code !== 'ENOENT') console.error('[LAG BOT] Perfil: registros.json ilegible:', e.message);
        return null;
    }
    const set = new Set(ids.filter(Boolean));
    const digitos = String(numero || '').replace(/\D/g, '');
    for (const [clave, r] of Object.entries(data || {})) {
        if (!r || typeof r !== 'object') continue;
        if (set.has(clave) || set.has(r.jid) || set.has(r.lid)) return r;
        if (digitos && String(r.numero || '').replace(/\D/g, '') === digitos) return r;
    }
    return null;
}

async function descargar(url, destino) {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(destino, Buffer.from(await res.arrayBuffer()));
}

async function obtenerAvatarSeguro(conn, candidatos, destino) {
    const ids = [...new Set(candidatos.filter(id => id && !String(id).endsWith('@g.us')))];
    const motivos = [];
    for (const id of ids) {
        for (const tipo of ['image', 'preview']) {
            try {
                const url = await conn.profilePictureUrl(id, tipo);
                if (url?.startsWith('http')) { await descargar(url, destino); return true; }
                motivos.push(`${String(id).split('@')[1]}/${tipo}: sin url`);
            } catch (e) {
                motivos.push(`${String(id).split('@')[1]}/${tipo}: ${e.message}`);
            }
        }
    }
    console.error('[LAG BOT] Perfil: sin foto de perfil, va inicial:', motivos.join(' | ') || 'sin candidatos');
    return false;
}

async function candidatosFoto(conn, base) {
    const lista = [...base];
    const mapa = conn?.signalRepository?.lidMapping;
    for (const id of base.filter(Boolean)) {
        try {
            if (String(id).endsWith('@lid') && mapa?.getPNForLID) lista.push(await mapa.getPNForLID(id));
            if (String(id).endsWith('@s.whatsapp.net') && mapa?.getLIDForPN) lista.push(await mapa.getLIDForPN(id));
        } catch (e) {
            console.error('[LAG BOT] Perfil: lidMapping falló:', e.message);
        }
    }
    return lista;
}

const limpiarTexto = (str) => String(str || '')
    .replace(/[^a-zA-Z0-9 áéíóúÁÉÍÓÚñÑ._-]/g, '')
    .toUpperCase().substring(0, 26).trim() || 'DESCONOCIDO';

async function leerLogros(candidatos) {
    const ids = [...new Set(candidatos.filter(id => id && !String(id).endsWith('@g.us')))];
    let mejor = null;
    for (const id of ids) {
        try {
            const progreso = await getUserProgress(id);
            const puntos = countUnlocked(progreso) * 100000 + Number(progreso.xp || 0) + Number(progreso.mensajes || 0);
            if (!mejor || puntos > mejor.puntos) mejor = { progreso, puntos };
        } catch (e) {
            console.error('[LAG BOT] Perfil: logros ilegibles:', e.message);
        }
    }
    let totalCatalogo = 0;
    try {
        totalCatalogo = (await getCatalog()).length;
    } catch (e) {
        console.error('[LAG BOT] Perfil: catálogo de logros ilegible:', e.message);
    }
    const progreso = mejor?.progreso || { xp: 0, nivel: 1, logros: {} };
    return {
        desbloqueados: countUnlocked(progreso),
        totalCatalogo,
        nivel: Number(progreso.nivel || 1),
        xp: Number(progreso.xp || 0),
    };
}

async function generarTarjeta(conn, datos, candidatosAvatar, banner) {
    const dir = join(tmpdir(), `lag-perfil-${process.pid}-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    const fondo = join(dir, 'fondo.jpg'), foto = join(dir, 'foto.jpg'), salida = join(dir, 'tarjeta.jpg');
    try {
        await descargar(banner, fondo);
        const tieneFoto = await obtenerAvatarSeguro(conn, candidatosAvatar, foto);
        const nombre = limpiarTexto(datos.nombre);
        const edad = datos.edad == null ? 'SIN REGISTRAR' : `${datos.edad} ANOS`;
        const telefono = datos.numero ? `...${String(datos.numero).slice(-4)}` : 'SIN RESOLVER';
        const iniciales = nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('') || 'LG';
        const idUsuario = `#${String(datos.numero || '0000').slice(-4)}-${iniciales}`;
        const moneda = limpiarTexto(datos.currency);
        const total = fmt(datos.coins + datos.bank);
        const detalleSaldo = limpiarTexto(`Cartera ${fmt(datos.coins)} - Banco ${fmt(datos.bank)} ${moneda}`);
        const logros = datos.logros;
        const pct = logros.totalCatalogo ? Math.min(100, Math.round(logros.desbloqueados * 100 / logros.totalCatalogo)) : 0;
        const barra = Math.max(logros.desbloqueados ? 8 : 0, Math.round(600 * pct / 100));
        const txtLogros = logros.totalCatalogo
            ? `${logros.desbloqueados} / ${logros.totalCatalogo} (${pct}%)`
            : `${logros.desbloqueados} desbloqueados`;
        const txtNivel = limpiarTexto(`Nivel ${logros.nivel} - ${fmt(logros.xp)} XP`);
        const avatarFiltro = tieneFoto
            ? `[1:v]scale=340:340:force_original_aspect_ratio=increase,crop=340:340,`
            : `[1:v]drawtext=text='${iniciales}':x=(w-text_w)/2:y=(h-text_h)/2:fontsize=120:fontcolor=white,`;
        const fila = (y, etiqueta, valor) =>
            `drawtext=text='${etiqueta}':x=100:y=${y}:fontsize=30:fontcolor=0xc7d2d0,` +
            `drawtext=text='${valor}':x=700-text_w:y=${y}:fontsize=32:fontcolor=white,`;
        const filtro =
            `[0:v]scale=800:1250:force_original_aspect_ratio=increase,crop=800:1250,boxblur=18:2,eq=brightness=-0.28:saturation=0.65[bg];` +
            `[2:v]format=yuva420p,geq=lum='p(X,Y)':cb='p(X,Y)':cr='p(X,Y)':a='if(lte((X-178)*(X-178)+(Y-178)*(Y-178),178*178),255,0)'[aro];` +
            avatarFiltro + `format=yuva420p,` +
            `geq=lum='p(X,Y)':cb='p(X,Y)':cr='p(X,Y)':a='if(lte((X-170)*(X-170)+(Y-170)*(Y-170),170*170),255,0)'[avt];` +
            `[bg]drawbox=x=36:y=36:w=728:h=1178:color=0x12211f@0.80:t=fill,` +
            `drawbox=x=36:y=36:w=728:h=1178:color=white@0.28:t=2,` +
            `drawtext=text='PERFIL DE USUARIO':x=(w-text_w)/2:y=74:fontsize=42:fontcolor=white[panel];` +
            `[panel][aro]overlay=222:138[conaro];` +
            `[conaro][avt]overlay=230:146,` +
            `drawbox=x=486:y=438:w=168:h=48:color=0x0d2f22@0.95:t=fill,` +
            `drawbox=x=486:y=438:w=168:h=48:color=0x35d07f@0.9:t=2,` +
            `drawbox=x=504:y=455:w=14:h=14:color=0x35d07f:t=fill,` +
            `drawtext=text='En linea':x=528:y=448:fontsize=27:fontcolor=0x7dffb0,` +
            `drawtext=text='DATOS DE REGISTRO':x=70:y=524:fontsize=27:fontcolor=0xaebbb8,` +
            `drawbox=x=70:y=562:w=660:h=232:color=white@0.07:t=fill,` +
            `drawbox=x=70:y=562:w=660:h=232:color=white@0.20:t=2,` +
            fila(586, 'Nombre', nombre) +
            fila(642, 'Edad', edad) +
            fila(698, 'Telefono', telefono) +
            fila(754, 'ID de Usuario', idUsuario) +
            `drawtext=text='SALDO Y FINANZAS':x=70:y=824:fontsize=27:fontcolor=0xaebbb8,` +
            `drawbox=x=70:y=862:w=660:h=138:color=white@0.07:t=fill,` +
            `drawbox=x=70:y=862:w=660:h=138:color=0x7dffb0@0.45:t=2,` +
            `drawtext=text='DINERO':x=100:y=888:fontsize=38:fontcolor=white,` +
            `drawtext=text='${total} ${moneda}':x=700-text_w:y=884:fontsize=40:fontcolor=white,` +
            `drawtext=text='${detalleSaldo}':x=100:y=942:fontsize=26:fontcolor=0xc7d2d0,` +
            `drawtext=text='LOGROS GANADOS':x=70:y=1030:fontsize=27:fontcolor=0xaebbb8,` +
            `drawbox=x=70:y=1068:w=660:h=104:color=white@0.07:t=fill,` +
            `drawbox=x=70:y=1068:w=660:h=104:color=white@0.20:t=2,` +
            `drawtext=expansion=none:text='${txtLogros}':x=100:y=1086:fontsize=30:fontcolor=white,` +
            `drawtext=text='${txtNivel}':x=700-text_w:y=1086:fontsize=28:fontcolor=0xc7d2d0,` +
            `drawbox=x=100:y=1136:w=600:h=14:color=white@0.18:t=fill,` +
            (barra ? `drawbox=x=100:y=1136:w=${barra}:h=14:color=0x9fe8d8:t=fill,` : '') +
            `drawtext=text='> Locking system':x=(w-text_w)/2:y=1184:fontsize=22:fontcolor=0x7dffb0[out]`;
        const candidatos = ['ffmpeg'];
        try {
            const estatico = (await import('ffmpeg-static')).default;
            if (estatico && existsSync(estatico)) candidatos.push(estatico);
        } catch { }
        let ultimoError = null;
        for (const ffmpeg of candidatos) {
            try {
                const entradaFoto = tieneFoto ? ['-i', foto] : ['-f', 'lavfi', '-i', 'color=c=0x1f2937:s=340x340'];
                await execFileAsync(ffmpeg, ['-y', '-i', fondo, ...entradaFoto,
                    '-f', 'lavfi', '-i', 'color=c=0xbfeee2:s=356x356',
                    '-filter_complex', filtro, '-map', '[out]', '-frames:v', '1', salida],
                    { timeout: 30000 });
                return await readFile(salida);
            } catch (e) {
                ultimoError = e;
                console.error(`[LAG BOT] Perfil: falló ${ffmpeg}:`, String(e.stderr || e.message).slice(-400));
            }
        }
        throw ultimoError || new Error('sin ffmpeg');
    } finally {
        for (const f of [fondo, foto, salida]) unlink(f).catch(() => {});
    }
}

const handler = async (msg, ctx = {}) => {
    const { conn, prefix = '.', senderJid, senderOriginalJid, senderNumber, senderAliases = [], pushName, config, registro } = ctx;
    const eco = await getEconomy(msg, ctx);
    if (await economyDisabled(eco)) return;

    const esOtro = Boolean(eco.targetJid && eco.targetJid !== eco.senderJid);
    const targetJid = eco.targetJid || eco.senderJid;
    const usuario = eco.ensureUser(targetJid);
    const perfilEco = eco.ensureProfile(targetJid);
    await eco.save();

    const numeroTarget = String(targetJid).endsWith('@s.whatsapp.net')
        ? String(targetJid).split('@')[0].split(':')[0].replace(/\D/g, '')
        : (!esOtro ? String(senderNumber || '').replace(/\D/g, '') : '');
    const lid = [senderOriginalJid, senderJid, msg.key.participant, targetJid].find(id => String(id || '').endsWith('@lid')) || null;
    const reg = (!esOtro && registro) ? registro
        : await leerRegistro([targetJid, esOtro ? null : senderJid, esOtro ? null : lid], numeroTarget);

    const nombre = reg?.nombre || (!esOtro ? (pushName || msg.pushName) : null) || perfilEco?.name || 'Viajero';
    const numero = reg?.numero || numeroTarget || null;
    const coins = Number(usuario.coins || 0);
    const bank = Number(usuario.bank || 0);
    const total = coins + bank;
    const currency = eco.currency;

    const logros = await leerLogros([targetJid, esOtro ? null : senderJid, esOtro ? null : lid, numero ? `${numero}@s.whatsapp.net` : null]);
    const datos = caja('PERFIL DEL BOT', [
        ['✏️', `Bot: ${config?.nombre || config?.name || 'LAG BOT'}`],
        ['🏮', `user: ${nombre}`],
        ['🎂', reg ? `Edad: ${reg.edad} años` : 'Edad: Sin registrar'],
        ['📱', `Número: ${enmascarar(numero)}`],
        ['🪙', `Cartera: ¥${fmt(coins)} ${currency}`],
        ['🏦', `Banco: ¥${fmt(bank)} ${currency}`],
        ['💰', `Total: ¥${fmt(total)} ${currency}`],
        ['🏆', `Logros: ${logros.desbloqueados}${logros.totalCatalogo ? ` / ${logros.totalCatalogo}` : ''} · Nivel ${logros.nivel} · ${fmt(logros.xp)} XP`],
        ['🌱', reg ? 'Estado: Registrado' : 'Estado: Sin registrar'],
    ]) + '\n© Locos y asociados\nSelecciona una opción:';
    const botones = reg
        ? [boton(`${prefix}bal`, '🪙 Balance'), boton(`${prefix}reg ver`, '👤 Mi registro'), boton(`${prefix}menu`, '📋 Menú')]
        : [boton(`${prefix}reg rapido`, 'Registro rápido ✏️'), boton(`${prefix}menu`, '📋 Menú')];
    const baseAvatar = esOtro
        ? [numero ? `${numero}@s.whatsapp.net` : null, targetJid]
        : [numero ? `${numero}@s.whatsapp.net` : null, senderJid, lid, msg.key.participant, msg.key.participantAlt, msg.key.remoteJidAlt, ...senderAliases, targetJid];
    const candidatosAvatar = await candidatosFoto(conn, baseAvatar);

    try {
        const imagen = await generarTarjeta(conn, { nombre, edad: reg?.edad, numero, coins, bank, currency, logros }, candidatosAvatar, config?.banner);
        try {
            return await enviarBotones(conn, msg, '> Locking system🌩️', botones, config, imagen);
        } catch (e) {
            console.error('[LAG BOT] Perfil: header con tarjeta rechazado, va como imagen:', e.message);
            await conn.sendMessage(msg.key.remoteJid, { image: imagen, caption: '> Locking system🌩️' }, { quoted: msg });
            return enviarBotones(conn, msg, '> Locking system🌩️', botones, config);
        }
    } catch (e) {
        console.error('[LAG BOT] Perfil: no se generó la tarjeta, respaldo con banner:', e.message);
        return enviarBotones(conn, msg, datos + PIE, botones, config);
    }
};

handler.command = ['perfil', 'profile'];
handler.tags = ['economy'];
handler.help = ['perfil'];
handler.description = 'Tu perfil: registro, cartera, banco y tarjeta.';

export default handler;
