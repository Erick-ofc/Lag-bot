import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const storage = fileURLToPath(
  new URL('../../storage/group-timers/', import.meta.url)
)

const activeTimers = new Map()

async function reply(context, message, text) {
  return context.conn.sendMessage(
    message.key.remoteJid,
    { text },
    { quoted: message }
  )
}

function getFile(sessionKey, groupId) {
  return path.join(
    storage,
    `${Buffer.from(`${sessionKey}:${groupId}`).toString('hex')}.json`
  )
}

function getDuration(args) {
  const amount = Number(args[0])
  const unit = String(args[1] || '').toUpperCase()

  const units = { S: 1000, M: 60000, H: 3600000 }

  if (!Number.isSafeInteger(amount) || amount < 1 || !units[unit])
    return null

  const duration = amount * units[unit]
  return Number.isSafeInteger(duration) ? duration : null
}

async function execute(conn, file, data, key) {
  try {
    const saved = JSON.parse(await fs.readFile(file, 'utf8'))

    if (saved.dueAt !== data.dueAt || saved.action !== data.action)
      return

    await conn.groupSettingUpdate(data.groupId, 'not_announcement')
    await fs.rm(file, { force: true })
    activeTimers.delete(key)

    console.log('[CLOSE2] Grupo abierto automáticamente:', data.groupId)
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('[CLOSE2 TIMER]', error)
    }
  }
}

function schedule(conn, file, data, key) {
  const previous = activeTimers.get(key)
  if (previous) clearTimeout(previous)

  const check = async () => {
    const remaining = data.dueAt - Date.now()

    if (remaining > 0) {
      activeTimers.set(
        key,
        setTimeout(check, Math.min(remaining, 2147483647))
      )
      return
    }

    await execute(conn, file, data, key)
  }

  activeTimers.set(
    key,
    setTimeout(check, Math.min(Math.max(0, data.dueAt - Date.now()), 2147483647))
  )
}

async function restore(conn, file, key) {
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'))

    if (data.action !== 'open') return

    if (data.dueAt <= Date.now()) {
      await execute(conn, file, data, key)
    } else {
      schedule(conn, file, data, key)
    }
  } catch (error) {
    if (error.code !== 'ENOENT')
      console.error('[CLOSE2 RESTORE]', error)
  }
}

export default async function handler(message, context) {
  const {
    conn,
    args = [],
    senderJid,
    senderOriginalJid,
    promptSenderAliases = [],
    sessionKey
  } = context

  const groupId = message.key?.remoteJid

  if (!groupId?.endsWith('@g.us')) {
    return reply(context, message, '《✿》 Este comando solo funciona en grupos.')
  }

  let metadata

  try {
    metadata = await conn.groupMetadata(groupId)
  } catch (error) {
    console.error('[CLOSE2 METADATA]', error)
    return reply(context, message, '《✿》No pude consultar los datos del grupo.')
  }

  const normalize = jid => String(jid || '').split(':')[0].toLowerCase()

  const ids = [
    senderJid,
    senderOriginalJid,
    message.key?.participant,
    message.key?.participantAlt,
    ...promptSenderAliases
  ].filter(Boolean).map(normalize)

  const admin = metadata.participants?.find(p =>
    [p.id, p.jid, p.lid, p.phoneNumber, p.pn]
      .filter(Boolean)
      .some(id => ids.includes(normalize(id)))
  )

  if (admin?.admin !== 'admin' && admin?.admin !== 'superadmin') {
    return reply(context, message,
      '《✿》 Este comando es solo para administradores.')
  }

  const file = getFile(sessionKey, groupId)
  const key = `${sessionKey}:${groupId}`

  await restore(conn, file, key)

  const duration = getDuration(args)

  if (!duration) {
    return reply(context, message,
      '《✿》 Uso correcto: .close2 cantidad unidad\n\n' +
      'Ejemplos:\n' +
      '.close2 30 S  (30 segundos)\n' +
      '.close2 10 M  (10 minutos)\n' +
      '.close2 2 H   (2 horas)\n\n' +
      'Ξ✿ Cierra el grupo ahora y lo abre automáticamente al terminar el tiempo.\n' +
      'S = segundos | M = minutos | H = horas.')
  }

  try {
    await conn.groupSettingUpdate(groupId, 'announcement')
  } catch (error) {
    console.error('[CLOSE2 PERMISSIONS]', error)
    return reply(context, message,
      '《✿》Para ejecutar este comando necesito ser admin del grupo.')
  }

  try {
    await fs.mkdir(storage, { recursive: true })

    const data = {
      sessionKey,
      groupId,
      action: 'open',
      createdAt: Date.now(),
      dueAt: Date.now() + duration
    }

    const temp = `${file}.tmp`
    await fs.writeFile(temp, JSON.stringify(data, null, 2))
    await fs.rename(temp, file)

    schedule(conn, file, data, key)

    return reply(context, message,
      `Ξ✿ Grupo cerrado correctamente.\nSe abrirá automáticamente en ${args[0]} ${String(args[1]).toUpperCase()}.`)

  } catch (error) {
    console.error('[CLOSE2 STORAGE]', error)
    return reply(context, message, '《✿》No pude guardar el temporizador.')
  }
}

handler.command = ['close2']
handler.tags = ['group']
handler.help = ['close2 cantidad S|M|H']
handler.description = 'Cierra el grupo y lo abre automáticamente.'
