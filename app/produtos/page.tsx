import { createClient } from '@/lib/supabase-server'
import type { Produto, Perfil, ForumCategoria, MaterialCircular, ItemBiblioteca, ServicoBoleto, ProjetoJeira } from '@/lib/supabase'
import BotaoAdicionarProduto from '@/components/BotaoAdicionarProduto'
import BotaoMeuPainel from '@/components/BotaoMeuPainel'
import FiltroMercado from '@/components/FiltroMercado'
import AbasMercado from '@/components/AbasMercado'
import T from '@/components/T'
import AvisoFiltroComunidade from '@/components/AvisoFiltroComunidade'
import FiltroExclusivo from '@/components/FiltroExclusivo'
import { soDaComunidade, membrosDaCooperativa } from '@/lib/comunidadeFiltro'
import FiltroRegiaoProdutos from '@/components/FiltroRegiaoProdutos'
import GrelhaMateriaisRoteiro from '@/components/GrelhaMateriaisRoteiro'
import GrelhaItensBiblioteca from '@/components/GrelhaItensBiblioteca'
import GrelhaServicosBanco from '@/components/GrelhaServicosBanco'
import GrelhaProjetosJeira from '@/components/GrelhaProjetosJeira'
import CestoBoletos from '@/components/CestoBoletos'
import { obterSaldoAtual, obterDiasSemUso } from '@/lib/boletos'
import { pesquisaCorresponde } from '@/lib/pesquisa'
import { ordenarCategorias, obterTipoProduto, type TipoProduto } from '@/lib/categorias'
import Link from 'next/link'
import { achatarCategorias, indexarPorUserId } from '@/lib/relacoes'

// Garante que esta página vai sempre buscar dados atuais ao Supabase,
// em vez de mostrar uma versão em cache/desatualizada.
export const dynamic = 'force-dynamic'

// Esta página corre no servidor. Em produção, troca para o cliente
// com service role ou usa Server Components com @supabase/ssr no servidor.
async function getProdutos(categoriaId?: string, localidade?: string, pesquisa?: string, precoMax?: string, tipo?: TipoProduto, comunidadeId?: string, cooperativaId?: string): Promise<Produto[]> {
  const supabase = await createClient()

  // Quando há filtro de categoria, vai primeiro buscar os ids dos produtos
  // associados a essa categoria na tabela de relação produto_categorias
  // (um produto pode ter várias categorias).
  let idsComCategoria: string[] | null = null
  if (categoriaId) {
    const { data: relacoes } = await supabase
      .from('produto_categorias')
      .select('produto_id')
      .eq('categoria_id', categoriaId)
    idsComCategoria = ((relacoes ?? []) as { produto_id: string }[]).map((r) => r.produto_id)
    if (idsComCategoria.length === 0) return []
  }

  let query = supabase
    .from('produtos')
    .select('*, produtores(*), produto_categorias(categorias(*))')
    .eq('ativo', true)

  // ?comunidade=<id>: só o que foi partilhado exclusivamente com essa comunidade.
  query = soDaComunidade(query, comunidadeId)

  // ?cooperativa=<id>: só o que foi partilhado exclusivamente com essa cooperativa
  // (visível só para ela e publicado por um dos seus membros).
  if (cooperativaId) {
    const membros = await membrosDaCooperativa(supabase, cooperativaId)
    const { data: produtoresDosMembros } = await supabase.from('produtores').select('id').in('user_id', membros)
    const idsProdutores = (produtoresDosMembros || []).map((p: { id: string }) => p.id)
    const partes: string[] = []
    if (membros.length > 0) partes.push(`user_id.in.(${membros.join(',')})`)
    if (idsProdutores.length > 0) partes.push(`produtor_id.in.(${idsProdutores.join(',')})`)
    if (partes.length === 0) return []
    query = query.eq('visivel_apenas_cooperativa', true).or(partes.join(','))
  }

  if (idsComCategoria) {
    query = query.in('id', idsComCategoria)
  }

  // Filtro de preço máx. — visível para todos os utilizadores na interface.
  if (precoMax) {
    const valor = parseFloat(precoMax)
    if (!isNaN(valor)) query = query.lte('preco', valor)
  }


  const { data, error } = await query.order('criado_em', { ascending: false })

  if (error) {
    console.error(error)
    return []
  }

  let produtos = (data as unknown as Produto[]) || []

  // Achata a relação produto_categorias -> categorias para facilitar o uso na UI
  produtos = produtos.map((p) => ({
    ...p,
    categorias: achatarCategorias(p.produto_categorias),
  }))

  // Separa por aba: Produtos / Serviços / Segunda mão.
  if (tipo) {
    produtos = produtos.filter((p) => obterTipoProduto(p) === tipo)
  }

  // Pesquisa por palavra-chave no título ou na descrição do produto,
  // aplicada em JavaScript (em vez de ilike na base de dados) para
  // tolerar plural/singular, masculino/feminino e pequenos erros de escrita.
  if (pesquisa) {
    produtos = produtos.filter((p) => pesquisaCorresponde(pesquisa, [p.titulo, p.descricao]))
  }

  // Filtro de localidade é aplicado aqui porque está numa tabela relacionada
  // (produtores), e faz-se uma comparação parcial e sem distinguir maiúsculas/minúsculas.
  if (localidade) {
    const termo = localidade.toLowerCase()
    produtos = produtos.filter((p) =>
      p.produtores?.localidade?.toLowerCase().includes(termo)
    )
  }

  // Anexa o nome da cooperativa confirmada de cada produtor (se tiver), e
  // o perfil de quem vende diretamente um artigo em segunda mão (sem
  // produtor associado), para mostrar nos cartões quem publicou.
  const idsUtilizadores = [
    ...new Set([
      ...produtos.map((p) => p.produtores?.user_id).filter(Boolean),
      ...produtos.map((p) => p.user_id).filter(Boolean),
    ]),
  ] as string[]
  if (idsUtilizadores.length > 0) {
    const { data: perfis } = await supabase
      .from('perfis')
      .select('user_id, nome_exibicao, foto_url, localidade, cooperativa_nome, cooperativa_confirmada')
      .in('user_id', idsUtilizadores)
    const mapaPerfis = indexarPorUserId(perfis as unknown as Perfil[])
    produtos = produtos.map((p) => ({
      ...p,
      produtores: p.produtores
        ? {
            ...p.produtores,
            cooperativa_nome: mapaPerfis.get(p.produtores.user_id)?.cooperativa_confirmada
              ? mapaPerfis.get(p.produtores.user_id)?.cooperativa_nome
              : null,
          }
        : p.produtores,
      perfis: p.user_id ? mapaPerfis.get(p.user_id) : undefined,
    }))
  }

  return produtos
}

async function getCategorias(): Promise<ForumCategoria[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('categorias').select('*').order('nome')
  const categorias = (data as unknown as ForumCategoria[]) || []
  return ordenarCategorias(categorias)
}

// Materiais do Roteiro de Materiais relacionados com a pesquisa do Mercado
// (ou, sem pesquisa, os mais recentes). Consulta a tabela materiais_circulares
// diretamente — sem misturar dados nem regras com a tabela de produtos, só
// mostra os dois lado a lado na interface.
async function getMateriaisRelacionados(pesquisa?: string): Promise<MaterialCircular[]> {
  const supabase = await createClient()
  const query = supabase
    .from('materiais_circulares')
    .select('*')
    .eq('ativo', true)
    .order('criado_em', { ascending: false })
    .limit(pesquisa ? 200 : 24)

  const { data, error } = await query
  if (error) {
    console.error(error)
    return []
  }
  let materiais = (data as unknown as MaterialCircular[]) || []
  // Filtro em JavaScript (em vez de ilike na base de dados) para tolerar
  // plural/singular, masculino/feminino e pequenos erros de escrita.
  if (pesquisa) {
    materiais = materiais.filter((m) => pesquisaCorresponde(pesquisa, [m.titulo, m.descricao])).slice(0, 24)
  }
  return materiais
}

// Itens da Biblioteca de Coisas relacionados com a pesquisa do Mercado (ou,
// sem pesquisa, os mais recentes) — mesma lógica que os materiais do Roteiro.
async function getItensBibliotecaRelacionados(pesquisa?: string): Promise<ItemBiblioteca[]> {
  const supabase = await createClient()
  const query = supabase
    .from('biblioteca_itens')
    .select('*')
    .eq('disponivel', true)
    .order('criado_em', { ascending: false })
    .limit(pesquisa ? 200 : 24)

  const { data, error } = await query
  if (error) {
    console.error(error)
    return []
  }
  let itens = (data as unknown as ItemBiblioteca[]) || []
  if (pesquisa) {
    itens = itens.filter((i) => pesquisaCorresponde(pesquisa, [i.titulo, i.descricao])).slice(0, 24)
  }
  return itens
}

// Serviços do Banco de Serviços relacionados com a pesquisa do Mercado (ou,
// sem pesquisa, os mais recentes) — mesma lógica que os materiais do Roteiro.
async function getServicosBancoRelacionados(pesquisa?: string): Promise<ServicoBoleto[]> {
  const supabase = await createClient()
  const query = supabase
    .from('boletos_servicos')
    .select('*')
    .eq('ativo', true)
    .order('criado_em', { ascending: false })
    .limit(pesquisa ? 200 : 24)

  const { data, error } = await query
  if (error) {
    console.error(error)
    return []
  }
  let servicos = (data as unknown as ServicoBoleto[]) || []
  if (pesquisa) {
    servicos = servicos.filter((s) => pesquisaCorresponde(pesquisa, [s.titulo, s.descricao])).slice(0, 24)
  }
  return servicos
}

// Ajudadas relacionadas com a pesquisa do Mercado (ou, sem pesquisa, as
// mais recentes ainda ativas) — mesma lógica que os materiais do Roteiro.
async function getProjetosAjudadasRelacionados(pesquisa?: string): Promise<ProjetoJeira[]> {
  const supabase = await createClient()
  const query = supabase
    .from('jeira_projetos')
    .select('*')
    .in('estado', ['aberto', 'em_curso'])
    .order('criado_em', { ascending: false })
    .limit(pesquisa ? 200 : 24)

  const { data, error } = await query
  if (error) {
    console.error(error)
    return []
  }
  let projetos = (data as unknown as ProjetoJeira[]) || []
  if (pesquisa) {
    projetos = projetos.filter((p) => pesquisaCorresponde(pesquisa, [p.titulo, p.descricao])).slice(0, 24)
  }
  return projetos
}

async function getSaldoUtilizador(): Promise<{ userId: string | null; saldo: number | null; diasSemUso: number | null }> {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { userId: null, saldo: null, diasSemUso: null }

  const saldo = await obterSaldoAtual(userData.user.id, supabase)
  const diasSemUso = await obterDiasSemUso(userData.user.id, supabase)
  return { userId: userData.user.id, saldo, diasSemUso }
}

export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; localidade?: string; pesquisa?: string; preco_max?: string; tipo?: string; comunidade?: string; cooperativa?: string }>
}) {
  const resolvedSearchParams = await searchParams
  const categoriaId = resolvedSearchParams.categoria || ''
  const localidade = resolvedSearchParams.localidade || ''
  const pesquisa = resolvedSearchParams.pesquisa || ''
  const precoMax = resolvedSearchParams.preco_max || ''
  const comunidade = resolvedSearchParams.comunidade || ''
  const cooperativa = resolvedSearchParams.cooperativa || ''
  const tipo: TipoProduto =
    resolvedSearchParams.tipo === 'servicos' || resolvedSearchParams.tipo === 'segunda-mao'
      ? resolvedSearchParams.tipo
      : 'produtos'

  const [produtos, categorias, materiaisRelacionados, itensBibliotecaRelacionados, servicosBancoRelacionados, projetosAjudadasRelacionados, { userId, saldo, diasSemUso }] = await Promise.all([
    getProdutos(categoriaId, localidade, pesquisa, precoMax, tipo, comunidade || undefined, cooperativa || undefined),
    getCategorias(),
    tipo === 'produtos' && !comunidade && !cooperativa ? getMateriaisRelacionados(pesquisa) : Promise.resolve([]),
    tipo === 'produtos' && !comunidade && !cooperativa ? getItensBibliotecaRelacionados(pesquisa) : Promise.resolve([]),
    tipo === 'servicos' && !comunidade && !cooperativa ? getServicosBancoRelacionados(pesquisa) : Promise.resolve([]),
    tipo === 'servicos' && !comunidade && !cooperativa ? getProjetosAjudadasRelacionados(pesquisa) : Promise.resolve([]),
    getSaldoUtilizador(),
  ])

  return (
    <section className="produtos-page">
      <AvisoFiltroComunidade />
      <div className="forum-header" style={{ alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1><T k="produtos.titulo" /></h1>
          <p><T k="produtos.subtitulo" /></p>
        </div>
        {userId && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', width: '380px' }}>
            <CestoBoletos diasSemUso={diasSemUso} compacto mostrarLegenda={false} />
            <div style={{ textAlign: 'left' }}>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}><T k="cesto.titulo" /></p>
              <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: 'var(--terra)' }}>
                {saldo?.toFixed(2)} boletos
              </p>
              <Link href="/banco-boletos/carteira" style={{ fontSize: '0.85rem' }}><T k="cesto.verHistorico" /></Link>
            </div>
          </div>
        )}
      </div>

      <div className="produtos-botoes-topo">
        <BotaoAdicionarProduto />
        <div className="produtos-botoes-secundarios">
          <Link
            href="/produtos/pedidos"
            className="btn btn-secondary"
            style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
          >
            <T k="qp.pedidos" />
          </Link>
          <BotaoMeuPainel />
        </div>
      </div>

      <AbasMercado
        tipo={tipo}
        localidade={localidade}
        pesquisa={pesquisa}
        precoMax={precoMax}
        comunidade={comunidade}
        cooperativa={cooperativa}
      />

      <FiltroMercado
        categorias={categorias}
        categoriaId={categoriaId}
        localidade={localidade}
        pesquisa={pesquisa}
        precoMax={precoMax}
        tipo={tipo}
      />

      <FiltroRegiaoProdutos
        produtos={produtos}
        temFiltros={!!(categoriaId || localidade || pesquisa || precoMax || tipo !== 'produtos')}
        termoPesquisa={pesquisa}
        tipoMercado={tipo}
      />

      {materiaisRelacionados.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {pesquisa
              ? <><T k="cruz.encontramosNo" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="nav.roteiro" /></span> <T k="cruz.para" /> &ldquo;{pesquisa}&rdquo;</>
              : <><T k="cruz.tambemNo" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="nav.roteiro" /></span></>}
          </p>
          <GrelhaMateriaisRoteiro materiais={materiaisRelacionados.slice(0, 3)} />
          <Link href="/cadeia-circular" style={{ display: 'inline-block', marginTop: '0.75rem' }}><T k="cruz.verTudoRoteiro" /></Link>
        </div>
      )}

      {itensBibliotecaRelacionados.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {pesquisa
              ? <><T k="cruz.encontramosNa" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="nav.biblioteca" /></span> <T k="cruz.para" /> &ldquo;{pesquisa}&rdquo;</>
              : <><T k="cruz.tambemNa" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="nav.biblioteca" /></span></>}
          </p>
          <GrelhaItensBiblioteca itens={itensBibliotecaRelacionados.slice(0, 3)} />
          <Link href="/biblioteca" style={{ display: 'inline-block', marginTop: '0.75rem' }}><T k="cruz.verTudoBiblioteca" /></Link>
        </div>
      )}

      {servicosBancoRelacionados.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {pesquisa
              ? <><T k="cruz.encontramosNo" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="nav.bancoServicos" /></span> <T k="cruz.para" /> &ldquo;{pesquisa}&rdquo;</>
              : <><T k="cruz.tambemNo" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="nav.bancoServicos" /></span></>}
          </p>
          <GrelhaServicosBanco servicos={servicosBancoRelacionados.slice(0, 3)} />
          <Link href="/banco-servicos" style={{ display: 'inline-block', marginTop: '0.75rem' }}><T k="cruz.verTudoBanco" /></Link>
        </div>
      )}

      {projetosAjudadasRelacionados.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {pesquisa
              ? <>🔄 <T k="produtos.tambemEncontramosAjudadas" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="jeira.titulo" /></span> <T k="cruz.para" /> &ldquo;{pesquisa}&rdquo;</>
              : <>🔄 <T k="produtos.tambemAjudadas" /> <span style={{ color: 'var(--verde-oliva)' }}><T k="jeira.titulo" /></span></>}
          </p>
          <GrelhaProjetosJeira projetos={projetosAjudadasRelacionados.slice(0, 3)} />
          <Link href="/ajudadas" style={{ display: 'inline-block', marginTop: '0.75rem' }}><T k="produtos.verTudoAjudadas" /></Link>
        </div>
      )}
    </section>
  )
}
