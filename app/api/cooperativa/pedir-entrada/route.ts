import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { createClient as createClientServer } from '@/lib/supabase-server'
import { EMAIL_ADMIN, enviarEmail, escaparHtml } from '@/lib/enviarEmail'
import { listarAdministradores } from '@/lib/pedidosCooperativa'
import { criarNotificacao } from '@/lib/notificacoesServidor'
import { erroServidor } from '@/lib/erroServidor'
import { chaveCliente, dentroDoLimite, respostaLimite } from '@/lib/limiteTaxa'
import { criarClienteServico } from '@/lib/sessao'

/**
 * Pedido de entrada numa cooperativa já existente, de quem declara estar
 * oficialmente registado nela (com capital social). Fica a aguardar a
 * confirmação da própria cooperativa: os administradores da cooperativa são
 * avisados na app (e confirmam em /perfil/cooperativa/pedidos) e, se houver
 * email da cooperativa, este recebe também um link seguro (token) para
 * confirmar ou rejeitar. Só quando a cooperativa ainda não tem administradores
 * é que o pedido vai para a administração geral da eCo.op.
 */
export async function POST(request: NextRequest) {
  const { cooperativaId } = await request.json()
  if (!cooperativaId) return NextResponse.json({ error: 'Dados em falta.' }, { status: 400 })

  // A pessoa vem da sessão, não do corpo do pedido.
  const sessao = await createClientServer()
  const { data: userData } = await sessao.auth.getUser()
  const user = userData.user
  if (!user) return NextResponse.json({ error: 'Inicia sessão para continuar.' }, { status: 401 })

  const supabase = criarClienteServico()
  if (!(await dentroDoLimite(supabase, `pedir-entrada:user:${user.id}`, 10, 3600, { falharFechado: true }))) return respostaLimite()
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin

  const { data: perfil } = await supabase
    .from('perfis')
    .select('nome_exibicao')
    .eq('user_id', user.id)
    .maybeSingle()

  const { data: cooperativa } = await supabase
    .from('cooperativas')
    .select('id, nome, email_publico')
    .eq('id', cooperativaId)
    .maybeSingle()
  if (!cooperativa) return NextResponse.json({ error: 'Cooperativa não encontrada.' }, { status: 404 })

  // Já é membro desta cooperativa? (pode ser membro de outras)
  const { data: jaMembro } = await supabase
    .from('cooperativa_membros')
    .select('cooperativa_id')
    .eq('user_id', user.id)
    .eq('cooperativa_id', cooperativa.id)
    .maybeSingle()
  if (jaMembro) return NextResponse.json({ error: `Já és membro confirmado de ${cooperativa.nome}.` }, { status: 400 })

  const administradores = await listarAdministradores(supabase, cooperativa.id)
  const temAdministradores = administradores.length > 0
  // Só um pedido pendente por cooperativa: o novo substitui o anterior.
  await supabase.from('cooperativa_pedidos').delete().eq('user_id', user.id).eq('cooperativa_id', cooperativa.id).eq('estado', 'pendente')

  const token = randomBytes(24).toString('hex')
  const paraAdmin = !temAdministradores
  const destinatario = paraAdmin ? EMAIL_ADMIN : cooperativa.email_publico || 'administradores da cooperativa'

  const { error: erroPedido } = await supabase.from('cooperativa_pedidos').insert({
    user_id: user.id,
    cooperativa_id: cooperativa.id,
    token,
    enviado_para: destinatario,
  })
  if (erroPedido) return erroServidor('cooperativa/pedir-entrada', erroPedido, 'Não foi possível enviar o pedido de entrada.', 500)

  // Quem ainda não tem nenhuma cooperativa fica também com o pedido pendente no
  // perfil (compatível com o resto da app e com /admin/cooperativas).
  const { count: pertencas } = await supabase
    .from('cooperativa_membros')
    .select('cooperativa_id', { count: 'exact', head: true })
    .eq('user_id', user.id)
  if ((pertencas || 0) === 0) {
    const { error: erroPerfil } = await supabase
      .from('perfis')
      .update({ cooperativa_nome: cooperativa.nome, cooperativa_confirmada: false, cooperativa_id: null })
      .eq('user_id', user.id)
    if (erroPerfil) return erroServidor('cooperativa/pedir-entrada', erroPerfil, 'Não foi possível atualizar o perfil.', 500)
  }

  // Avisa os administradores da cooperativa dentro da app.
  if (temAdministradores) {
    await Promise.all(
      administradores.map((adminId) =>
        criarNotificacao(supabase, {
          userId: adminId,
          tipo: 'cooperativa_pedido_entrada',
          titulo: `Novo pedido de entrada em ${cooperativa.nome}`,
          mensagem: `${perfil?.nome_exibicao || 'Alguém'} pediu para entrar na cooperativa. Confirma ou rejeita o pedido.`,
          link: '/perfil/cooperativa/pedidos',
        }).catch(() => null)
      )
    )
  }

  // Sem email da cooperativa mas com administradores: o aviso na app é suficiente.
  if (!cooperativa.email_publico && temAdministradores) {
    return NextResponse.json({ ok: true, enviado: true, paraAdmin: false })
  }

  const pessoa = escaparHtml(perfil?.nome_exibicao || 'Alguém')
  const nomeCoop = escaparHtml(cooperativa.nome)
  const botao = (href: string, texto: string) =>
    `<p><a href="${href}" style="background: #470047; color: white; padding: 0.6rem 1.2rem; border-radius: 6px; text-decoration: none; display: inline-block;">${texto}</a></p>`

  const html = paraAdmin
    ? `<div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; color: #2b2620;">
        <h2 style="color: #2b3018;">Pedido de entrada numa cooperativa sem administradores</h2>
        <p><strong>${pessoa}</strong> pediu para entrar na cooperativa <strong>${nomeCoop}</strong>, que ainda não tem administradores na eCo.op.</p>
        ${botao(`${siteUrl}/admin/cooperativas`, 'Rever pedidos')}
      </div>`
    : `<div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; color: #2b2620;">
        <h2 style="color: #2b3018;">Pedido de entrada na vossa cooperativa</h2>
        <p><strong>${pessoa}</strong> pediu para ser registado(a) na eCo.op como membro da cooperativa <strong>${nomeCoop}</strong>, declarando já estar oficialmente registado(a) e ter adquirido capital social.</p>
        <p>Podem confirmar ou rejeitar o pedido no link abaixo. Se não reconhecem esta pessoa como membro, rejeitem.</p>
        ${botao(`${siteUrl}/cooperativas/confirmar-membro?token=${token}`, 'Responder ao pedido')}
      </div>`

  const enviado = await enviarEmail({
    para: destinatario,
    assunto: paraAdmin
      ? `Pedido de entrada (cooperativa sem administradores): ${cooperativa.nome}`
      : `Pedido de entrada na cooperativa ${cooperativa.nome}`,
    html,
  })

  return NextResponse.json({ ok: true, enviado, paraAdmin })
}
