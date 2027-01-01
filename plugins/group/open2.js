import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const storage = fileURLToPath(
  new URL('../../storage/group-timers/', import.meta.url)
)

const activeTimers = new Map()

function getFile(sessionKey, groupId) {
  return path.join(
    storage,
    `${Buffer.from(`${sessionKey}:${groupId}`).toString('hex')}.json`
  )
}

function getDuration(args) {
  const amount = Number(args[0])
  const unit = String(args[1] || '').toUpperCase()

  const units = {
    S: 1000,
    M: 60000,
    H: 3600000
  }

  if (!Number.isSafeInteger(amount) || amount < 1 || !units[unit])
    return null

  const duration = amount * units[unit]

  return Number.isSafeInteger(duration) ? duration : null
}

async function execute(conn, file, data, key) {
  try {
    const saved = JSON.parse(await fs.readFile(file, 'utf8'))

    if (
      saved.dueAt !== data.dueAt ||
      saved.action !== data.action
    ) return

    await conn.groupSettingUpdate(
      data.groupId,
      data.action === 'open' ? 'not_announcement' : 'announcement'
    )

    await fs.rm(file, { force: true })
    activeTimers.delete(key)

  } catch (error) {
    if (error.code !== 'ENOENT')
      console.error('[OPEN2 TIMER]', error)
  }
}

function schedule(conn, file, data, key) {
  const previous = activeTimers.get(key)

  if (previous) clearTimeout(previous)

  const check = async () => {
    const remaining = data.dueAt - Date.now()

    if (remaining > 0) {
      const timer = setTimeout(
        check,
        Math.min(remaining, 2147483647)
      )

      activeTimers.set(key, timer)
      return
    }

    await execute(conn, file, data, key)
  }

  const timer = setTimeout(
    check,
    Math.min(Math.max(0, data.dueAt - Date.now()), 2147483647)
  )

  activeTimers.set(key, timer)
}

async function restore(conn, file, key) {
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'))

    if (data.dueAt <= Date.now()) {
      await execute(conn, file, data, key)
    } else {
      schedule(conn, file, data, key)
    }
  } catch (error) {
    if (error.code !== 'ENOENT')
      console.error('[OPEN2 RESTORE]', error)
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

  if (!groupId?.endsWith('@g.us'))
    return message.reply('《✿》 Este comando solo funciona en grupos.')

  const metadata = await conn.groupMetadata(groupId)

  const normalize = jid =>
    String(jid || '').split(':')[0].toLowerCase()

  const ids = [
    senderJid,
    senderOriginalJid,
    ...promptSenderAliases
  ].filter(Boolean).map(normalize)

  const admin = metadata.participants?.find(p =>
    [p.id, p.jid, p.lid, p.phoneNumber]
      .filter(Boolean)
      .some(id => ids.includes(normalize(id)))
  )

  if (!admin?.admin && !admin?.isAdmin)
    return message.reply('《✿》 Este comando es solo para administradores.')

  const file = getFile(sessionKey, groupId)
  const key = `${sessionKey}:${groupId}`

  await restore(conn, file, key)

  const duration = getDuration(args)

  if (!duration) {
    return message.reply(
      '《✿》 Uso correcto: .open2 cantidad unidad\n\n' +
      'Ejemplos:\n' +
      '.open2 30 S  (30 segundos)\n' +
      '.open2 10 M  (10 minutos)\n' +
      '.open2 2 H   (2 horas)\n\n' +
      'Ξ✿ Abre el grupo ahora y lo cierra automáticamente al terminar el tiempo.\n' +
      'S = segundos | M = minutos | H = horas.'
    )
  }

  try {
    await conn.groupSettingUpdate(groupId, 'not_announcement')
  } catch (error) {
    console.error('[OPEN2]', error)
    return message.reply('《✿》Para ejecutar este comando necesito ser admin del grupo.')
  }

  try {
    await fs.mkdir(storage, { recursive: true })

    const data = {
      sessionKey,
      groupId,
      action: 'close',
      createdAt: Date.now(),
      dueAt: Date.now() + duration
    }

    const temp = `${file}.tmp`

    await fs.writeFile(temp, JSON.stringify(data, null, 2))
    await fs.rename(temp, file)

    schedule(conn, file, data, key)

    return message.reply(
      `Ξ✿ Grupo abierto correctamente.\nSe cerrará automáticamente en ${args[0]} ${String(args[1]).toUpperCase()}.`
    )

  } catch (error) {
    console.error('[OPEN2 STORAGE]', error)
    return message.reply('《✿》No pude guardar el temporizador.')
  }
}

handler.command = ['open2']
handler.tags = ['group']
handler.help = ['open2 cantidad S|M|H']
handler.description = 'Abre el grupo y lo cierra automáticamente.'
