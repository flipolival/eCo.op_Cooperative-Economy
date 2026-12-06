import { NextRequest, NextResponse } from 'next/server'
import { createClient as createClientServer } from '@/lib/supabase-server'
import { EMAIL_ADMIN, enviarEmail, escaparHtml } from '@/lib/enviarEmail'
import { normalizarRamos } from '@/lib/ramosCooperativa'
import { encontrarCooperativaPorNome } from '@/lib/nomeCooperativa'
import { erroServidor } from '@/lib/erroServidor'
import { chaveCliente, dentroDoLimite, respostaLimite } from '@/lib/limiteTaxa'
import { criarClienteServico } from '@/lib/sessao'

/**
 * Pedido para registar uma cooperativa nova na eCo.op. Fica pendente até um
 * administrador confirmar em /admin/cooperativas; só então a cooperativa é
 * criada (com os dados indicados aqui) e passa a aparecer na lista de
 * "Entrar numa cooperativa".
 */
const MAX_NOME = 100
const MAX_EMAIL = 254
const MAX_LOCALIDADE = 100
const MAX_DESCRICAO = 2000

export async function POST(request: NextRequest) {
  // Corpo ausente, JSON inválido ou que não seja um objeto → 400 em vez de erro 500.
  const corpo = (await request.json().catch(() => null)) as {
    nome?: unknown
    email?: unknown
    localidade?: unknown
    descricao?: unknown
    ramos?: unknown
    fotoUrl?: unknown
    ponto?: { lat?: number; lng?: number } | null
  } | null
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }
  const nome = String(corpo.nome || '').trim()
  const email = String(corpo.email || '').trim()
  const localidade = String(corpo.localidade || '').trim()
  const descricao = String(corpo.descricao || '').trim() || null
  const ramos = normalizarRamos(corpo.ramos)
  const fotoUrl = typeof corpo.fotoUrl === 'string' && /^https:\/\//.test(corpo.fotoUrl) ? corpo.fotoUrl : null
  const lat = corpo.ponto?.lat
  const lng = corpo.ponto?.lng
  const ponto =
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      ? { lat, lng }
      : null

  if (nome.length > MAX_NOME) {
    return NextResponse.json({ error: `O nome da cooperativa não pode ter mais de ${MAX_NOME} caracteres.` }, { status: 400 })
  }
  if (email.length > MAX_EMAIL) {
    return NextResponse.json({ error: 'O email da cooperativa é demasiado longo.' }, { status: 400 })
  }
  if (localidade.length > MAX_LOCALIDADE) {
    return NextResponse.json({ error: `A localidade não pode ter mais de ${MAX_LOCALIDADE} caracteres.` }, { status: 400 })
  }
  if (descricao && descricao.length > MAX_DESCRICAO) {
    return NextResponse.json({ error: `A descrição não pode ter mais de ${MAX_DESCRICAO} caracteres.` }, { status: 400 })
  }
  if (!nome || !email) return NextResponse.json({ error: 'Indica o nome e o email da cooperativa.' }, { status: 400 })
  if (!localidade) return NextResponse.json({ error: 'Indica a localidade da cooperativa.' }, { status: 400 })
  if (ramos.length === 0) return NextResponse.json({ error: 'Escolhe pelo menos um ramo da cooperativa.' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'O email da cooperativa não parece válido.' }, { status: 400 })
  }

  const sessao = await createClientServer()
  const { data: userData } = await sessao.auth.getUser()
  const user = userData.user
  if (!user) return NextResponse.json({ error: 'Inicia sessão para continuar.' }, { status: 401 })

  const supabase = criarClienteServico()
  if (!(await dentroDoLimite(supabase, `registar-coop:user:${user.id}`, 5, 86400, { falharFechado: true }))) return respostaLimite()
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin

  const { data: perfil } = await supabase
    .from('perfis')
    .select('nome_exibicao')
    .eq('user_id', user.id)
    .maybeSingle()

  // Compara sem maiúsculas, acentos nem tipo de apóstrofo (T'inspirar = T’Inspirar).
  const existente = await encontrarCooperativaPorNome(supabase, nome)
  if (existente) {
    return NextResponse.json({ error: 'Já existe uma cooperativa com este nome. Usa "Entrar numa cooperativa".', existe: true }, { status: 409 })
  }

  // Só um registo pendente por nome: o novo substitui o anterior.
  await supabase.from('cooperativa_registos').delete().eq('user_id', user.id).eq('estado', 'pendente').ilike('nome', nome)
  const { error: erroRegisto } = await supabase
    .from('cooperativa_registos')
    .insert({ user_id: user.id, nome, email, localidade, descricao, ponto, ramos, foto_url: fotoUrl })
  if (erroRegisto) return erroServidor('cooperativa/registar', erroRegisto, 'Não foi possível registar a cooperativa.', 500)

  // Quem ainda não tem nenhuma cooperativa fica também com o pedido pendente no perfil.
  const { count: pertencas } = await supabase
    .from('cooperativa_membros')
    .select('cooperativa_id', { count: 'exact', head: true })
    .eq('user_id', user.id)
  if ((pertencas || 0) === 0) {
    const { error: erroPerfil } = await supabase
      .from('perfis')
      .update({ cooperativa_nome: nome, cooperativa_confirmada: false, cooperativa_id: null })
      .eq('user_id', user.id)
    if (erroPerfil) return erroServidor('cooperativa/registar', erroPerfil, 'Não foi possível atualizar o perfil.', 500)
  }

  const enviado = await enviarEmail({
    para: EMAIL_ADMIN,
    assunto: `Novo registo de cooperativa: ${nome}`,
    html: `<div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; color: #2b2620;">
      <h2 style="color: #2b3018;">Novo registo de cooperativa</h2>
      <p><strong>${escaparHtml(perfil?.nome_exibicao || 'Alguém')}</strong> pediu para registar a cooperativa <strong>${escaparHtml(nome)}</strong>.</p>
      <p>Email da cooperativa: ${escaparHtml(email)}<br>Ramos: ${escaparHtml(ramos.join(', '))}<br>Localidade: ${escaparHtml(localidade)}${ponto ? ` (${ponto.lat.toFixed(4)}, ${ponto.lng.toFixed(4)})` : ''}</p>
      <p><a href="${siteUrl}/admin/cooperativas" style="background: #470047; color: white; padding: 0.6rem 1.2rem; border-radius: 6px; text-decoration: none; display: inline-block;">Rever pedidos</a></p>
    </div>`,
  })

  return NextResponse.json({ ok: true, enviado })
}
