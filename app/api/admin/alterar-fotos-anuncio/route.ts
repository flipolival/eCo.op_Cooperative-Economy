import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminSessao'
import { erroServidor } from '@/lib/erroServidor'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'

const TIPOS_PERMITIDOS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const TAMANHO_MAXIMO = 10 * 1024 * 1024 // igual ao limite dos buckets de fotos de anúncios
const MAX_FOTOS_NOVAS = 10
const ID_VALIDO = /^[0-9a-f-]{8,64}$/i

/**
 * Onde cada tipo de anúncio guarda as fotos:
 *  - lista: coluna com a lista de URLs; primeira: coluna que replica a 1.ª foto (se existir);
 *  - dono: coluna com o id do autor (a pasta do Storage é o id do autor, para que a
 *    limpeza de uma conta eliminada apanhe também estas fotos).
 */
const TABELAS = {
  boletos_servicos: { lista: 'fotos_urls', primeira: 'foto_url', dono: 'user_id' },
  biblioteca_itens: { lista: 'fotos_urls', primeira: 'foto_url', dono: 'user_id' },
  materiais_circulares: { lista: 'fotos_urls', primeira: 'foto_url', dono: 'user_id' },
  jeira_projetos: { lista: 'fotos_urls', primeira: null, dono: 'criado_por' },
  produtos: { lista: 'fotos', primeira: null, dono: 'user_id' },
} as const
type Tabela = keyof typeof TABELAS

function eTabela(valor: unknown): valor is Tabela {
  return typeof valor === 'string' && Object.prototype.hasOwnProperty.call(TABELAS, valor)
}

function lerUrls(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((u): u is string => typeof u === 'string' && u !== '') : []
}

/**
 * Um administrador substitui as fotos de um anúncio de outro utilizador (remove
 * as que quiser e/ou acrescenta novas). Só administradores (perfis.eh_admin).
 * Corpo: multipart/form-data com `tabela`, `id`, `manter` (JSON com os URLs a
 * manter, por ordem) e `fotos` (ficheiros novos, a acrescentar no fim).
 */
export async function POST(request: NextRequest) {
  const autorizacao = await exigirAdmin()
  if (autorizacao.erro) return autorizacao.erro
  const { supabase } = autorizacao

  let formulario: FormData
  try {
    formulario = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  const tabela = formulario.get('tabela')
  const id = formulario.get('id')
  if (!eTabela(tabela) || typeof id !== 'string' || !ID_VALIDO.test(id)) {
    return NextResponse.json({ error: 'Anúncio em falta.' }, { status: 400 })
  }
  const config = TABELAS[tabela]

  let manterPedido: string[] = []
  try {
    manterPedido = lerUrls(JSON.parse(String(formulario.get('manter') ?? '[]')))
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  const novos = formulario.getAll('fotos').filter((f): f is File => f instanceof File && f.size > 0)
  if (novos.length > MAX_FOTOS_NOVAS) {
    return NextResponse.json({ error: `No máximo ${MAX_FOTOS_NOVAS} fotos novas de cada vez.` }, { status: 400 })
  }
  for (const ficheiro of novos) {
    if (!TIPOS_PERMITIDOS[ficheiro.type]) {
      return NextResponse.json({ error: 'Formato de imagem não suportado (JPG, PNG, WebP ou GIF).' }, { status: 400 })
    }
    if (ficheiro.size > TAMANHO_MAXIMO) {
      return NextResponse.json({ error: 'Uma das imagens tem mais de 10 MB.' }, { status: 400 })
    }
  }

  const { data: linha } = await supabase.from(tabela).select('*').eq('id', id).maybeSingle()
  if (!linha) return NextResponse.json({ error: 'O anúncio não existe.' }, { status: 404 })
  const registo = linha as Record<string, unknown>

  // Fotos atuais (anúncios antigos só têm a primeira foto em foto_url).
  const lista = lerUrls(registo[config.lista])
  const primeira = config.primeira && typeof registo[config.primeira] === 'string' ? (registo[config.primeira] as string) : null
  const atuais = lista.length > 0 ? lista : primeira ? [primeira] : []

  // Só se mantêm URLs que o anúncio já tem (nunca se aceita um URL de fora).
  const manter = manterPedido.filter((url, i) => atuais.includes(url) && manterPedido.indexOf(url) === i)

  // Pasta e bucket onde ficam as fotos novas. Os produtos de produtor usam
  // "produtos-fotos" com o id do produtor; tudo o resto, "publicacoes-fotos" com o id do autor.
  let bucket: 'publicacoes-fotos' | 'produtos-fotos' = 'publicacoes-fotos'
  let pasta = typeof registo[config.dono] === 'string' ? (registo[config.dono] as string) : null
  if (tabela === 'produtos' && !registo.segunda_mao && typeof registo.produtor_id === 'string') {
    bucket = 'produtos-fotos'
    pasta = registo.produtor_id
  }
  if (novos.length > 0 && !pasta) {
    return NextResponse.json({ error: 'Não foi possível identificar o autor do anúncio.' }, { status: 400 })
  }

  const novasUrls: string[] = []
  for (const ficheiro of novos) {
    const caminho = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${TIPOS_PERMITIDOS[ficheiro.type]}`
    const { error: erroUpload } = await supabase.storage.from(bucket).upload(caminho, ficheiro, { contentType: ficheiro.type })
    if (erroUpload) {
      await removerFicheirosPorUrl(supabase, novasUrls)
      return erroServidor('admin/alterar-fotos-anuncio/upload', erroUpload, 'Não foi possível enviar as fotos.')
    }
    novasUrls.push(supabase.storage.from(bucket).getPublicUrl(caminho).data.publicUrl)
  }

  const finais = [...manter, ...novasUrls]
  const alteracoes: Record<string, unknown> = { [config.lista]: finais }
  if (config.primeira) alteracoes[config.primeira] = finais[0] ?? null

  const { error: erroGuardar } = await supabase.from(tabela).update(alteracoes).eq('id', id)
  if (erroGuardar) {
    // Os ficheiros novos já foram enviados: não os deixar órfãos.
    await removerFicheirosPorUrl(supabase, novasUrls)
    return erroServidor('admin/alterar-fotos-anuncio/guardar', erroGuardar, 'Não foi possível guardar as fotos.')
  }

  // As fotos que deixaram de ser usadas saem do Storage.
  await removerFicheirosPorUrl(supabase, [...atuais, primeira], finais)

  return NextResponse.json({ ok: true, fotos: finais })
}
