import { NextRequest, NextResponse } from 'next/server'
import { gerarConteudoICS, linkGoogleCalendar } from '@/lib/calendario'
import { escaparHtml } from '@/lib/enviarEmail'
import { exigirUtilizador } from '@/lib/sessao'
import { dentroDoLimite } from '@/lib/limiteTaxa'
import { UUID_REGEX, limparTexto } from '@/lib/notificacoesServidor'
import { assinarConviteIcs } from '@/lib/assinaturaIcs'
import { lerCorpoJson } from '@/lib/corpoJson'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/
const HORA_REGEX = /^\d{2}:\d{2}/

const resposta = (motivo: string, status: number) => NextResponse.json({ enviado: false, motivo }, { status })

/**
 * Envia por email um convite de calendário para uma Ajudada — com um link
 * direto para o Google Calendar, um botão para o .ics e o ficheiro .ics em
 * anexo. Usa o Resend, a partir do domínio da eCo.op.
 *
 * Exige sessão e só aceita o id da Ajudada e o email de destino: o título, a
 * descrição, as datas e o link são lidos da base de dados (com as permissões
 * de quem pede), por isso a rota não serve para enviar texto à escolha.
 *
 * Só o criador da Ajudada pode enviar convites dela: caso contrário qualquer
 * conta (mesmo recém-criada) podia pôr texto seu numa Ajudada e mandá-lo, a
 * partir do nosso domínio, para qualquer endereço.
 *
 * Limitada por pessoa (10 por hora, 40 por dia) e por um teto GLOBAL (por
 * hora e por dia), que protege o domínio de envio e a quota do Resend mesmo
 * que se criem muitas contas.
 */
const LIMITE_GLOBAL_HORA = 60
const LIMITE_GLOBAL_DIA = 250

export async function POST(request: NextRequest) {
  const sessao = await exigirUtilizador()
  if (sessao.erro) return resposta('Inicia sessão para enviar o convite.', 401)
  const { user, sessao: clienteSessao, servico } = sessao

  const corpo = await lerCorpoJson(request)
  const email = (typeof corpo.email === 'string' ? corpo.email : '').trim().toLowerCase()
  const projetoId = typeof corpo.projetoId === 'string' ? corpo.projetoId : ''

  if (!email || email.length > 254 || !EMAIL_REGEX.test(email) || !UUID_REGEX.test(projetoId)) {
    return resposta('Dados em falta.', 400)
  }

  if (!(await dentroDoLimite(servico, `convite:${user.id}`, 10, 3600, { falharFechado: true }))) {
    return resposta('Demasiados convites enviados. Tenta outra vez mais tarde.', 429)
  }
  if (!(await dentroDoLimite(servico, `convite-dia:${user.id}`, 40, 86400, { falharFechado: true }))) {
    return resposta('Demasiados convites enviados hoje. Tenta outra vez amanhã.', 429)
  }

  // Lido com a sessão de quem pede, para respeitar a RLS (ex.: Ajudadas partilhadas só com certas comunidades).
  const { data: projeto } = await clienteSessao
    .from('jeira_projetos')
    .select('id, criado_por, titulo, descricao, prazo, data_fim, hora_inicio, hora_fim')
    .eq('id', projetoId)
    .maybeSingle()

  // 404 (e não 403) para quem não vê a Ajudada; 403 para quem a vê mas não a criou.
  if (projeto && projeto.criado_por !== user.id) {
    return resposta('Só quem criou a ajudada pode enviar convites.', 403)
  }

  const titulo = limparTexto(projeto?.titulo, 200)
  const dataInicio = projeto?.prazo as string | undefined
  if (!projeto || !titulo || !dataInicio || !DATA_REGEX.test(dataInicio)) {
    return resposta('Esta ajudada não tem data definida.', 404)
  }
  const descricao = limparTexto(projeto.descricao, 2000) || ''
  const dataFim = projeto.data_fim && DATA_REGEX.test(projeto.data_fim) ? (projeto.data_fim as string) : null
  const horaInicio = projeto.hora_inicio && HORA_REGEX.test(projeto.hora_inicio) ? (projeto.hora_inicio as string).slice(0, 5) : null
  const horaFim = projeto.hora_fim && HORA_REGEX.test(projeto.hora_fim) ? (projeto.hora_fim as string).slice(0, 5) : null

  // Teto global, consumido só quando o envio vai mesmo acontecer (depois de
  // todas as validações), para pedidos recusados não gastarem a quota de todos.
  if (!(await dentroDoLimite(servico, 'convite-global:hora', LIMITE_GLOBAL_HORA, 3600, { falharFechado: true }))) {
    return resposta('O envio de convites está temporariamente indisponível. Tenta outra vez mais tarde.', 429)
  }
  if (!(await dentroDoLimite(servico, 'convite-global:dia', LIMITE_GLOBAL_DIA, 86400, { falharFechado: true }))) {
    return resposta('O envio de convites está temporariamente indisponível. Tenta outra vez amanhã.', 429)
  }

  const resendApiKey = process.env.RESEND_API_KEY
  const remetente = process.env.RESEND_FROM_EMAIL || 'eCo.op <naoresponda@ecoop-app.com>'
  if (!resendApiKey) {
    console.warn('[email de convite] RESEND_API_KEY não configurado: convite não enviado')
    return NextResponse.json({ enviado: false, motivo: 'RESEND_API_KEY não configurado.' })
  }

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://ecoop-app.com'
  const link = `${baseUrl}/ajudadas/${projeto.id}`
  const uid = `ajudada-${projeto.id}`

  const linkGoogle = linkGoogleCalendar(titulo, descricao, dataInicio, link, dataFim, horaInicio, horaFim)
  const conteudoIcs = gerarConteudoICS(titulo, descricao, dataInicio, uid, link, dataFim, horaInicio, horaFim)
  const icsBase64 = Buffer.from(conteudoIcs, 'utf-8').toString('base64')

  // O link do .ics leva uma assinatura sobre todos os campos (ver lib/assinaturaIcs.ts).
  // Sem chave configurada não há link: o .ics em anexo e o Google Calendar continuam a funcionar.
  const assinatura = assinarConviteIcs({ titulo, dataInicio, descricao, dataFim, horaInicio, horaFim, link, uid })
  const paramsIcs = new URLSearchParams({
    titulo,
    dataInicio,
    ...(descricao ? { descricao } : {}),
    ...(dataFim ? { dataFim } : {}),
    ...(horaInicio ? { horaInicio } : {}),
    ...(horaFim ? { horaFim } : {}),
    link,
    uid,
    ...(assinatura ? { sig: assinatura } : {}),
  })
  const linkNextcloud = assinatura ? `${baseUrl}/api/convite-ics?${paramsIcs.toString()}` : null

  const html = `
    <div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; color: #2b2620;">
      <h2 style="color: #2b3018;">${escaparHtml(titulo)}</h2>
      ${descricao ? `<p>${escaparHtml(descricao)}</p>` : ''}
      <p>
        <a href="${escaparHtml(linkGoogle)}" style="background: #4d5f4f; color: white; padding: 0.6rem 1.2rem; border-radius: 6px; text-decoration: none; display: inline-block; margin-right: 0.5rem;">Adicionar ao Google Calendar</a>
        ${linkNextcloud ? `<a href="${escaparHtml(linkNextcloud)}" style="background: #684868; color: white; padding: 0.6rem 1.2rem; border-radius: 6px; text-decoration: none; display: inline-block; margin-top: 0.5rem;">Adicionar a outro calendário</a>` : ''}
      </p>
      <p style="font-size: 0.85rem; color: #5a5346;">
        Abre o ficheiro .ics com o teu calendário preferido para adicionares o evento.
      </p>
      <p><a href="${escaparHtml(link)}" style="color: #684868;">Ver na eCo.op</a></p>
    </div>
  `

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: remetente,
        to: email,
        subject: `Convite: ${titulo}`,
        html,
        attachments: [{ filename: 'convite.ics', content: icsBase64 }],
      }),
    })

    if (!resp.ok) {
      console.error('[Resend] falha ao enviar email de convite:', await resp.text())
      return NextResponse.json({ enviado: false, motivo: 'O Resend recusou o envio.' })
    }

    return NextResponse.json({ enviado: true })
  } catch (e) {
    console.error('[Resend] erro de rede ao enviar email de convite:', e)
    return NextResponse.json({ enviado: false, motivo: 'Erro de rede ao contactar o Resend.' })
  }
}
