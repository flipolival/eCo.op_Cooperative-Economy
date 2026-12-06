import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminSessao'
import { erroServidor } from '@/lib/erroServidor'
import { lerCorpoJson } from '@/lib/corpoJson'
import { localizarFicheiro, removerFicheirosPorUrl } from '@/lib/storageFicheiros'

const MAX_FOTOS_NOVAS = 10
const ID_VALIDO = /^[0-9a-f-]{8,64}$/i

/**
 * Onde cada tipo de anúncio guarda as fotos:
 *  - lista: coluna com a lista de URLs; primeira: coluna que replica a 1.ª foto (se existir);
 *  - dono: coluna com o id do autor (as fotos novas passam para a pasta do autor, para que a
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
 *
 * As fotos novas são enviadas pelo browser diretamente para o Storage (bucket
 * "publicacoes-fotos", na pasta do administrador), como nos formulários normais —
 * assim não passam pelo servidor, que tem limite de tamanho. Esta rota recebe só
 * JSON: `tabela`, `id`, `manter` (URLs a manter, por ordem) e `novas` (URLs das
 * fotos já enviadas). Passa as novas para a pasta do autor e grava a lista.
 */
export async function POST(request: NextRequest) {
  const autorizacao = await exigirAdmin()
  if (autorizacao.erro) return autorizacao.erro
  const { supabase } = autorizacao

  const { tabela, id, manter: manterPedido, novas: novasPedido } = await lerCorpoJson(request)

  // Só aceita fotos do Storage da app, no bucket das publicações.
  const novas = [...new Set(lerUrls(novasPedido))].filter((url) => localizarFicheiro(url)?.bucket === 'publicacoes-fotos')

  // Qualquer recusa daqui para a frente apaga as fotos novas já enviadas, para não ficarem órfãs.
  async function recusar(mensagem: string, status: number) {
    await removerFicheirosPorUrl(supabase, novas)
    return NextResponse.json({ error: mensagem }, { status })
  }

  if (!eTabela(tabela) || typeof id !== 'string' || !ID_VALIDO.test(id)) return recusar('Anúncio em falta.', 400)
  if (novas.length > MAX_FOTOS_NOVAS) return recusar(`No máximo ${MAX_FOTOS_NOVAS} fotos novas de cada vez.`, 400)
  const config = TABELAS[tabela]

  const { data: linha, error: erroLer } = await supabase.from(tabela).select('*').eq('id', id).maybeSingle()
  if (erroLer) {
    await removerFicheirosPorUrl(supabase, novas)
    return erroServidor('admin/alterar-fotos-anuncio/ler', erroLer, 'Não foi possível ler o anúncio.')
  }
  if (!linha) return recusar('O anúncio não existe.', 404)
  const registo = linha as Record<string, unknown>

  // Fotos atuais (anúncios antigos só têm a primeira foto em foto_url).
  const lista = lerUrls(registo[config.lista])
  const primeira = config.primeira && typeof registo[config.primeira] === 'string' ? (registo[config.primeira] as string) : null
  const atuais = lista.length > 0 ? lista : primeira ? [primeira] : []

  // Só se mantêm URLs que o anúncio já tem (nunca se aceita um URL de fora).
  const manterLista = lerUrls(manterPedido)
  const manter = manterLista.filter((url, i) => atuais.includes(url) && manterLista.indexOf(url) === i)

  // Passa as fotos novas da pasta do administrador para a pasta do autor do anúncio.
  // Se a passagem falhar, a foto fica onde está (o URL continua a funcionar).
  const pasta = typeof registo[config.dono] === 'string' ? (registo[config.dono] as string) : null
  const novasFinais: string[] = []
  for (const url of novas) {
    const ficheiro = localizarFicheiro(url)
    if (!ficheiro || !pasta || ficheiro.caminho.split('/')[0] === pasta) {
      novasFinais.push(url)
      continue
    }
    const destino = `${pasta}/${ficheiro.caminho.split('/').pop()}`
    const { error: erroMover } = await supabase.storage.from('publicacoes-fotos').move(ficheiro.caminho, destino)
    if (erroMover) {
      console.warn('[admin/alterar-fotos-anuncio] não foi possível mover a foto para a pasta do autor:', erroMover.message)
      novasFinais.push(url)
    } else {
      novasFinais.push(supabase.storage.from('publicacoes-fotos').getPublicUrl(destino).data.publicUrl)
    }
  }

  const finais = [...manter, ...novasFinais]
  const alteracoes: Record<string, unknown> = { [config.lista]: finais }
  if (config.primeira) alteracoes[config.primeira] = finais[0] ?? null

  const { data: atualizadas, error: erroGuardar } = await supabase.from(tabela).update(alteracoes).eq('id', id).select('id')
  if (erroGuardar || !atualizadas || atualizadas.length === 0) {
    // Os ficheiros novos já foram enviados: não os deixar órfãos.
    await removerFicheirosPorUrl(supabase, novasFinais)
    return erroServidor('admin/alterar-fotos-anuncio/guardar', erroGuardar ?? 'nenhuma linha atualizada', 'Não foi possível guardar as fotos.')
  }

  // As fotos que deixaram de ser usadas saem do Storage.
  await removerFicheirosPorUrl(supabase, [...atuais, primeira], finais)

  return NextResponse.json({ ok: true, fotos: finais })
}
