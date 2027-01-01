export default async function handler(message, context) {
  const {
    conn,
    args = [],
    senderJid,
    senderOriginalJid,
    promptSenderAliases = []
  } = context

  const groupId = message.key?.remoteJid

  if (!groupId?.endsWith('@g.us'))
    return message.reply('《✿》 Este comando solo funciona en grupos.')

  const metadata = await conn.groupMetadata(groupId)

  const normalize = jid =>
    String(jid || '').split(':')[0].toLowerCase()

  const senderIds = [
    senderJid,
    senderOriginalJid,
    ...promptSenderAliases
  ].filter(Boolean).map(normalize)

  const admin = metadata.participants?.find(p =>
    [p.id, p.jid, p.lid, p.phoneNumber]
      .filter(Boolean)
      .some(id => senderIds.includes(normalize(id)))
  )

  if (!admin?.admin && !admin?.isAdmin)
    return message.reply('《✿》 Este comando es solo para administradores.')

  const contextInfo =
    message.message?.extendedTextMessage?.contextInfo || {}

  const mentioned = contextInfo.mentionedJid || []
  const quoted = contextInfo.participant

  let target = mentioned[0] || quoted

  if (!target && args[0]) {
    const number = String(args[0]).replace(/\D/g, '')

    if (number) {
      const found = metadata.participants.find(p =>
        String(p.id || '').replace(/\D/g, '').endsWith(number)
      )

      target = found?.id || `${number}@s.whatsapp.net`
    }
  }

  if (!target) {
    return message.reply(
      'Ξ✿ Menciona a un usuario para expulsar\nEjemplo: .kick @mortadela-xd'
    )
  }

  try {
    await conn.groupParticipantsUpdate(groupId, [target], 'remove')
    return message.reply('Ξ✿ Usuario expulsado correctamente.')
  } catch (error) {
    console.error('[KICK]', error)
    return message.reply('《✿》Para ejecutar este comando necesito ser admin del grupo.')
  }
}

handler.command = ['kick']
handler.tags = ['group']
handler.help = ['kick @usuario']
handler.description = 'Expulsa a un participante del grupo.'
