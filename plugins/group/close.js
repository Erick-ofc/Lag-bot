import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const storage = fileURLToPath(
  new URL('../../storage/group-timers/', import.meta.url)
)

export default async function handler(message, context) {
  const {
    conn,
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

  try {
    await conn.groupSettingUpdate(groupId, 'announcement')
  } catch (error) {
    console.error('[CLOSE]', error)
    return message.reply('《✿》Para ejecutar este comando necesito ser admin del grupo.')
  }

  const file = path.join(
    storage,
    `${Buffer.from(`${sessionKey}:${groupId}`).toString('hex')}.json`
  )

  await fs.rm(file, { force: true }).catch(() => {})

  return message.reply('Ξ✿ Grupo cerrado. Solo los administradores pueden escribir.')
}

handler.command = ['close']
handler.tags = ['group']
handler.help = ['close']
handler.description = 'Cierra el grupo para los participantes.'
