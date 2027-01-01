async function reply(context, message, text) {
  const chatId = message.key.remoteJid

  return context.conn.sendMessage(
    chatId,
    { text },
    { quoted: message }
  )
}

export default async function handler(message, context) {
  const {
    conn,
    args = [],
    senderJid,
    senderOriginalJid,
    promptSenderAliases = []
  } = context

  const groupId = message.key?.remoteJid

  if (!groupId?.endsWith('@g.us')) {
    return reply(context, message,
      '《✿》 Este comando solo funciona en grupos.')
  }

  try {
    const metadata = await conn.groupMetadata(groupId)

    const normalize = jid =>
      String(jid || '').split(':')[0].toLowerCase()

    const senderIds = [
      senderJid,
      senderOriginalJid,
      message.key?.participant,
      message.key?.participantAlt,
      ...promptSenderAliases
    ].filter(Boolean).map(normalize)

    const admin = metadata.participants?.find(p => {
      const identities = [
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber,
        p.phoneJid,
        p.pn
      ].filter(Boolean).map(normalize)

      return identities.some(id => senderIds.includes(id))
    })

    if (
      admin?.admin !== 'admin' &&
      admin?.admin !== 'superadmin'
    ) {
      return reply(context, message,
        '《✿》 Este comando es solo para administradores.')
    }

    const content = message.message?.extendedTextMessage?.contextInfo || {}

    const mentioned = content.mentionedJid || []
    const quoted = content.participant || content.participantAlt

    let target = mentioned[0] || quoted

    if (!target && args[0]) {
      const number = String(args[0]).replace(/\D/g, '')

      if (number) {
        const participant = metadata.participants.find(p =>
          String(p.id || '').replace(/\D/g, '').endsWith(number)
        )

        target = participant?.id || `${number}@s.whatsapp.net`
      }
    }

    if (!target) {
      return reply(context, message,
        'Ξ✿ Menciona a un usuario para expulsar\nEjemplo: .kick @mortadela-xd')
    }

    try {
      await conn.groupParticipantsUpdate(
        groupId,
        [target],
        'remove'
      )

      return reply(context, message,
        'Ξ✿ Usuario expulsado correctamente.')

    } catch (error) {
      console.error('[KICK] Error:', error)

      return reply(context, message,
        '《✿》Para ejecutar este comando necesito ser admin del grupo.')
    }

  } catch (error) {
    console.error('[KICK] Error general:', error)

    return reply(context, message,
      '《✿》Ocurrió un error al ejecutar el comando.')
  }
}

handler.command = ['kick']
handler.tags = ['group']
handler.help = ['kick @usuario']
handler.description = 'Expulsa a un participante del grupo.'
