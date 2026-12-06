'use client'

import { useEffect, useState } from 'react'
import { comunidadeDaUrl, soDaComunidade, cooperativaDaUrl, membrosDaCooperativa, soDaCooperativa } from '@/lib/comunidadeFiltro'
import AvisoFiltroComunidade from '@/components/AvisoFiltroComunidade'
import FiltroExclusivo from '@/components/FiltroExclusivo'
import { createClient } from '@/lib/supabase'
import { obterSaldoAtual, obterDiasSemUso } from '@/lib/boletos'
import CestoBoletos from '@/components/CestoBoletos'
import NovaCategoriaGenerica from '@/components/NovaCategoriaGenerica'
import QuadroPedidos from '@/components/QuadroPedidos'
import FiltroRegiaoGenerico from '@/components/FiltroRegiaoGenerico'
import { enviarNotificacaoNovidade } from '@/lib/notificacoes'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { useLocale } from '@/lib/i18n'
import type { ItemBiblioteca, PontoMapa, Comunidade, Produto, ServicoBoleto, MaterialCircular } from '@/lib/supabase'
import SeletorPartilhaComunidade from '@/components/SeletorPartilhaComunidade'
import { listarMinhasComunidades } from '@/lib/comunidades'
import { pesquisaCorresponde } from '@/lib/pesquisa'
import GrelhaProdutosMercado from '@/components/GrelhaProdutosMercado'
import GrelhaServicosBanco from '@/components/GrelhaServicosBanco'
import GrelhaMateriaisRoteiro from '@/components/GrelhaMateriaisRoteiro'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

const CATEGORIAS_BASE = [
  { valor: 'ferramentas', nome: 'Ferramentas' },
  { valor: 'jardim', nome: 'Jardim' },
  { valor: 'cozinha', nome: 'Cozinha' },
  { valor: 'eletronica', nome: 'Eletrónica' },
  { valor: 'desporto', nome: 'Desporto' },
  { valor: 'casa-quarto', nome: 'Casa / quarto' },
  { valor: 'outro', nome: 'Outro' },
]

export default function BibliotecaPage() {
  const router = useRouter()
  const { t, tt } = useLocale()
  const [userId, setUserId] = useState<string | null>(null)
  const [saldo, setSaldo] = useState<number | null>(null)
  const [diasSemUso, setDiasSemUso] = useState<number | null>(null)
  const [itens, setItens] = useState<ItemBiblioteca[]>([])
  const [categorias, setCategorias] = useState(CATEGORIAS_BASE)
  const [loading, setLoading] = useState(true)
  const [apenasCooperativa, setApenasCooperativa] = useState(false)
  const [minhaCooperativa, setMinhaCooperativa] = useState<string | null>(null)
  const [comunidades, setComunidades] = useState<Comunidade[]>([])
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [pesquisa, setPesquisa] = useState('')
  const [regiaoAtiva, setRegiaoAtiva] = useState<PontoMapa[] | null>(null)
  const [produtosRelacionados, setProdutosRelacionados] = useState<Produto[]>([])
  const [servicosRelacionados, setServicosRelacionados] = useState<ServicoBoleto[]>([])
  const [materiaisRelacionados, setMateriaisRelacionados] = useState<MaterialCircular[]>([])

  const [titulo, setTitulo] = useState('')
  const [categoria, setCategoria] = useState('ferramentas')
  const [descricao, setDescricao] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [erroForm, setErroForm] = useState('')
  const [comTaxa, setComTaxa] = useState(false)
  const [taxaDesgaste, setTaxaDesgaste] = useState('0')
  const [tipoTaxa, setTipoTaxa] = useState('total')
  const [localidade, setLocalidade] = useState('')
  const [capacidadePessoas, setCapacidadePessoas] = useState('')
  const [disponivelDe, setDisponivelDe] = useState('')
  const [disponivelAte, setDisponivelAte] = useState('')
  const [partilhaMundo, setPartilhaMundo] = useState(true)
  const [partilhaComunidades, setPartilhaComunidades] = useState<string[]>([])
  const [aPublicar, setAPublicar] = useState(false)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [mostrarPedido, setMostrarPedido] = useState(false)
  const [refreshPedidos, setRefreshPedidos] = useState(0)

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (userData.user) {
      setUserId(userData.user.id)
      const s = await obterSaldoAtual(userData.user.id)
      setSaldo(s)

      const d = await obterDiasSemUso(userData.user.id)
      setDiasSemUso(d)

      const { data: perfil } = await supabase
        .from('perfis')
        .select('cooperativa_nome, cooperativa_confirmada')
        .eq('user_id', userData.user.id)
        .maybeSingle()
      if (perfil?.cooperativa_nome && perfil?.cooperativa_confirmada) {
        setMinhaCooperativa(perfil.cooperativa_nome)
      }

      setComunidades(await listarMinhasComunidades(supabase, userData.user.id))
    }

    const comunidadeFiltro = comunidadeDaUrl()
    const cooperativaFiltro = cooperativaDaUrl()
    const membrosCoop = cooperativaFiltro ? await membrosDaCooperativa(supabase, cooperativaFiltro) : null
    const { data } = await soDaCooperativa(
      soDaComunidade(
      supabase
        .from('biblioteca_itens')
        .select('*')
        .eq('disponivel', true)
        .order('criado_em', { ascending: false }),
      comunidadeFiltro
    ),
      membrosCoop
    )

    let lista = (data as unknown as ItemBiblioteca[]) || []
    const ids = [...new Set(lista.map((i) => i.user_id))]
    if (ids.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', ids)
      const mapa = indexarPorUserId(perfis)
      lista = lista.map((i) => ({ ...i, perfis: mapa.get(i.user_id) }))
    }

    setItens(lista)

    const { data: categoriasDb } = await supabase
      .from('categorias_biblioteca')
      .select('valor, nome')
      .order('nome')
    if (categoriasDb && categoriasDb.length > 0) {
      setCategorias(categoriasDb)
    }

    // Numa lista filtrada por comunidade não se misturam resultados de outras secções.
    if (comunidadeFiltro || cooperativaFiltro) {
      setLoading(false)
      return
    }

    // Resultados relacionados das outras secções — mesma lógica já usada
    // no Mercado, para mostrar no fim da página.
    const { data: produtosDb } = await supabase
      .from('produtos')
      .select('*, produtores(*)')
      .eq('ativo', true)
      .order('criado_em', { ascending: false })
      .limit(100)
    setProdutosRelacionados((produtosDb as unknown as Produto[]) || [])

    const { data: servicosDb } = await supabase
      .from('boletos_servicos')
      .select('*')
      .eq('ativo', true)
      .order('criado_em', { ascending: false })
      .limit(100)
    setServicosRelacionados((servicosDb as unknown as ServicoBoleto[]) || [])

    const { data: materiaisDb } = await supabase
      .from('materiais_circulares')
      .select('*')
      .eq('ativo', true)
      .order('criado_em', { ascending: false })
      .limit(100)
    setMateriaisRelacionados((materiaisDb as unknown as MaterialCircular[]) || [])

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
  }, [])

  async function publicarItem(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) {
      router.push('/login')
      return
    }
    if (!partilhaMundo && partilhaComunidades.length === 0 && !apenasCooperativa) {
      setErroForm(t('comu.escolheUmaOpcao'))
      return
    }

    setAPublicar(true)
    setErroForm('')
    const supabase = createClient()

    let fotosUrls: string[] = []
    if (fotos.length > 0) {
      const resultado = await enviarFotosPublicacao(fotos, userId)
      if ('erro' in resultado) {
        setErroForm(resultado.erro)
        setAPublicar(false)
        return
      }
      fotosUrls = resultado.urls
    }

    const { data: itemCriado, error } = await supabase
      .from('biblioteca_itens')
      .insert({
        user_id: userId,
        titulo,
        categoria,
        descricao,
        foto_url: fotosUrls[0] || null,
        fotos_urls: fotosUrls,
        taxa_desgaste: comTaxa ? parseFloat(taxaDesgaste) || 0 : 0,
        tipo_taxa: comTaxa ? tipoTaxa : 'total',
        visivel_apenas_cooperativa: apenasCooperativa,
        partilha_mundo: partilhaMundo,
        partilha_comunidades: partilhaComunidades,
        localidade: categoria === 'casa-quarto' ? (localidade || null) : null,
        capacidade_pessoas: categoria === 'casa-quarto' && capacidadePessoas ? parseInt(capacidadePessoas, 10) : null,
        disponivel_de: categoria === 'casa-quarto' ? (disponivelDe || null) : null,
        disponivel_ate: categoria === 'casa-quarto' ? (disponivelAte || null) : null,
      })
      .select('*')
      .single()

    if (error || !itemCriado) {
      setErroForm(t('erro.publicar') + ' ' + (error?.message || ''))
      setAPublicar(false)
      return
    }

    {
      await enviarNotificacaoNovidade({
        categoria: 'novos_itens_biblioteca',
        excluirUserId: userId,
        tipo: 'novo_item_biblioteca',
        titulo: 'Novo item na Biblioteca de Coisas',
        mensagem: `"${itemCriado.titulo}" foi acabado de publicar.`,
        link: '/biblioteca',
      })

      setTitulo('')
      setDescricao('')
      setFotos([])
      setComTaxa(false)
      setTaxaDesgaste('0')
      setTipoTaxa('total')
      setPartilhaMundo(true)
      setPartilhaComunidades([])
      setLocalidade('')
      setCapacidadePessoas('')
      setDisponivelDe('')
      setDisponivelAte('')
      setMostrarForm(false)
      await carregar()
    }
    setAPublicar(false)
  }

  if (loading) return <p>{t('segmao.aCarregar')}</p>

  const itensFiltrados = itens
    .filter((i) => i.user_id !== userId)
    .filter((i) => (filtroCategoria ? i.categoria === filtroCategoria : true))
    .filter((i) => !pesquisa.trim() || pesquisaCorresponde(pesquisa, [i.titulo, i.descricao]))

  const temPesquisa = !!pesquisa.trim()
  const produtosParaMostrar = (
    temPesquisa ? produtosRelacionados.filter((p) => pesquisaCorresponde(pesquisa, [p.titulo, p.descricao])) : produtosRelacionados
  ).slice(0, 3)
  const servicosParaMostrar = (
    temPesquisa ? servicosRelacionados.filter((s) => pesquisaCorresponde(pesquisa, [s.titulo, s.descricao])) : servicosRelacionados
  ).slice(0, 3)
  const materiaisParaMostrar = (
    temPesquisa ? materiaisRelacionados.filter((m) => pesquisaCorresponde(pesquisa, [m.titulo, m.descricao])) : materiaisRelacionados
  ).slice(0, 3)

  return (
    <section className="produtos-page">
      <AvisoFiltroComunidade />
      <div className="forum-header" style={{ alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1>{t('bib.titulo')}</h1>
          <p>
            {t('bib.intro')}
          </p>
        </div>
        {userId && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', width: '380px' }}>
            <CestoBoletos diasSemUso={diasSemUso} compacto mostrarLegenda={false} />
            <div style={{ textAlign: 'left' }}>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>{t('cesto.titulo')}</p>
              <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: 'var(--terra)' }}>
                {saldo?.toFixed(2)} boletos
              </p>
              <Link href="/banco-boletos/carteira" style={{ fontSize: '0.85rem' }}>{t('cesto.verHistorico')}</Link>
            </div>
          </div>
        )}
      </div>

      <div className="produtos-botoes-topo">
        <button className="btn btn-primary" onClick={() => setMostrarForm(!mostrarForm)}>
          {mostrarForm ? t('bib.cancelar') : t('bib.emprestarAlgo')}
        </button>
        <div className="produtos-botoes-secundarios">
          <Link
            href="/biblioteca/pedidos"
            className="btn btn-secondary"
            style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
          >
            {t('qp.pedidos')}
          </Link>
          {userId && (
            <Link
              href="/biblioteca/painel"
              className="btn btn-secondary"
              style={{ background: 'var(--verde-oliva)', color: 'white', borderColor: 'var(--verde-oliva)' }}
            >
              {t('prod.painel')}
            </Link>
          )}
        </div>
      </div>

      {mostrarForm && (
        <form onSubmit={publicarItem} className="form dashboard-novo-produto">
          <label>
            {t('bib.tituloItem')}
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required placeholder={t('ph.exBerbequim')} />
          </label>
          <label>
            {t('bib.descricao')}
            <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={t('ph.estadoItem')} />
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 200px' }}>
              {t('bib.categoria')}
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {categorias.map((c) => (
                  <option key={c.valor} value={c.valor}>{tt(c.nome)}</option>
                ))}
              </select>
            </label>
            <NovaCategoriaGenerica
              tabela="categorias_biblioteca"
              pequeno
              onCriada={(nova) => setCategorias((prev) => [...prev, nova].sort((a, b) => a.nome.localeCompare(b.nome)))}
            />
          </div>
          <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', fontWeight: 'normal' }}>
            <input type="checkbox" checked={comTaxa} onChange={(e) => setComTaxa(e.target.checked)} style={{ width: 'auto' }} />
            {t('bib.adicionarTaxa')}
          </label>
          {comTaxa && (
            <div className="form-row">
              <label>
                {t('bib.taxaDesgaste')}
                <input type="number" step="0.5" min="0" value={taxaDesgaste} onChange={(e) => setTaxaDesgaste(e.target.value)} />
              </label>
              <label>
                {t('bib.tipoTaxa')}
                <select value={tipoTaxa} onChange={(e) => setTipoTaxa(e.target.value)}>
                  <option value="total">{t('bib.valorTotalFixo')}</option>
                  <option value="dia">{t('bib.porDia')}</option>
                  <option value="semana">{t('bib.porSemana')}</option>
                  <option value="mes">{t('bib.porMes')}</option>
                </select>
              </label>
            </div>
          )}
          {categoria === 'casa-quarto' && (
            <div className="form-row">
              <label>
                {t('bib.localidade')}
                <input value={localidade} onChange={(e) => setLocalidade(e.target.value)} placeholder={t('ph.exLisboa')} />
              </label>
              <label>
                {t('bib.capacidadePessoas')}
                <input type="number" min="1" step="1" value={capacidadePessoas} onChange={(e) => setCapacidadePessoas(e.target.value)} />
              </label>
            </div>
          )}
          {categoria === 'casa-quarto' && (
            <div className="form-row">
              <label>
                {t('bib.disponivelDe')}
                <input type="date" value={disponivelDe} onChange={(e) => setDisponivelDe(e.target.value)} />
              </label>
              <label>
                {t('bib.disponivelAte')}
                <input type="date" value={disponivelAte} onChange={(e) => setDisponivelAte(e.target.value)} />
              </label>
            </div>
          )}
          <label>
            {t('bib.fotoOpcional')}
            <GestorFotosPublicacao
              fotosExistentes={[]}
              onRemoverExistente={() => {}}
              ficheirosNovos={fotos}
              onChangeFicheirosNovos={setFotos}
              pesquisaWeb={{ termoInicial: titulo }}
            />
          </label>

          <SeletorPartilhaComunidade
            comunidades={comunidades}
            partilhaMundo={partilhaMundo}
            onChangePartilhaMundo={setPartilhaMundo}
            partilhaComunidades={partilhaComunidades}
            onChangePartilhaComunidades={setPartilhaComunidades}
            nomeCooperativa={minhaCooperativa}
            partilhaCooperativa={apenasCooperativa}
            onChangePartilhaCooperativa={setApenasCooperativa}
          />

          <button type="submit" className="btn btn-primary" disabled={aPublicar}>
            {aPublicar ? t('bib.aPublicar') : t('bib.publicarItem')}
          </button>
          {erroForm && <p className="form-mensagem form-mensagem--erro">{erroForm}</p>}
        </form>
      )}

      <div className="form" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: '1rem' }}>
        <label style={{ flex: '2 1 260px' }}>
          {t('bib.pesquisar')}
          <input
            type="text"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            placeholder={t('ph.exPesquisaItens')}
          />
        </label>
        <label style={{ flex: '1 1 200px' }}>
          {t('bib.categoria')}
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
            <option value="">{t('bib.todasCategorias')}</option>
            {categorias.map((c) => (
              <option key={c.valor} value={c.valor}>{tt(c.nome)}</option>
            ))}
          </select>
        </label>
        <FiltroExclusivo />
      </div>

      <FiltroRegiaoGenerico
        itens={itensFiltrados}
        obterRegiaoDoItem={() => null}
        obterUserIdDoItem={(item) => item.user_id}
        onRegiaoAtivaChange={setRegiaoAtiva}
        renderLista={(lista) => (
          <>
            <h2 style={{ marginTop: '1rem' }}>{t('bib.disponiveis')}</h2>

            {lista.length === 0 && (
              pesquisa.trim() ? (
                <div className="empty-state">
                  <p>{t('qp.naoEncontramos')} &ldquo;{pesquisa}&rdquo;.</p>
                  {!mostrarPedido ? (
                    <button
                      className="btn btn-secondary"
                      style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
                      onClick={() => setMostrarPedido(true)}
                    >
                      {t('qp.pedirIstoComunidade')}
                    </button>
                  ) : (
                    <QuadroPedidos
                      variant="formulario"
                      tabela="pedidos_biblioteca"
                      categorias={categorias}
                      userId={userId}
                      aberto={mostrarPedido}
                      onFecharForm={() => setMostrarPedido(false)}
                      onPedidoCriado={() => setRefreshPedidos((v) => v + 1)}
                      tipoNotificacao="resposta_pedido_biblioteca"
                      linkNotificacao="/biblioteca"
                      placeholderTitulo={t('qp.placeholderPedidoBiblioteca')}
                      tabelaCategorias="categorias_biblioteca"
                      onCategoriaCriada={(nova) => setCategorias((prev) => [...prev, nova].sort((a, b) => a.nome.localeCompare(b.nome)))}
                      tituloInicial={pesquisa}
                    />
                  )}
                </div>
              ) : (
                <p className="empty-state">{t('vazio.itensCategoria')}</p>
              )
            )}

            <div className="produtos-grid">
              {lista.map((item) => (
                <div key={item.id} className="produto-card" style={{ position: 'relative' }}>
                  <a href={`/biblioteca/${item.id}`} style={{ display: 'block' }}>
                    <div className="produto-imagem">
                      {item.foto_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                        <img src={item.foto_url} alt={item.titulo} />
                      ) : (
                        <div className="produto-imagem-placeholder" aria-hidden="true">📦</div>
                      )}
                      <span className="produto-badge">
                        {tt(categorias.find((c) => c.valor === item.categoria)?.nome || item.categoria)}
                      </span>
                    </div>
                    <div className="produto-info">
                      <h3>{item.titulo}</h3>
                      <p className="produto-preco">
                        {item.taxa_desgaste > 0
                          ? `${item.taxa_desgaste}β${item.tipo_taxa === 'total' ? ' / empréstimo' : item.tipo_taxa === 'dia' ? ' / dia' : item.tipo_taxa === 'semana' ? ' / semana' : ' / mês'}`
                          : t('bibd.gratis')}
                      </p>
                      {item.localidade && (
                        <p className="produto-local">📍 {item.localidade}</p>
                      )}
                    </div>
                  </a>
                  <p className="produto-local" style={{ padding: '0 1rem 1rem' }}>
                    Por: <a href={`/utilizadores/${item.user_id}`}>{item.perfis?.nome_exibicao || 'Utilizador'}</a>
                  </p>
                  {item.perfis?.cooperativa_nome && item.perfis?.cooperativa_confirmada && (
                    <p style={{ padding: '0 1rem 1rem', margin: 0, fontSize: '0.8rem', color: 'var(--verde-oliva)' }}>
                      {t('coop.rotulo')}: {item.perfis.cooperativa_nome}
                    </p>
                  )}
                  {userId === item.user_id && (
                    <a
                      href={`/biblioteca/${item.id}/editar`}
                      className="btn btn-secondary"
                      style={{ position: 'absolute', top: '0.75rem', right: '0.75rem', fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
                    >
                      {t('admincoop.editar')}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      />

      <QuadroPedidos
        variant="lista"
        refreshKey={refreshPedidos}
        tabela="pedidos_biblioteca"
        categorias={categorias}
        userId={userId}
        aberto={mostrarPedido}
        onFecharForm={() => setMostrarPedido(false)}
        tipoNotificacao="resposta_pedido_biblioteca"
        linkNotificacao="/biblioteca"
        placeholderTitulo={t('qp.placeholderPedidoBiblioteca')}
        textoBotaoResponder={t('qp.tenhoIsto')}
        formularioOferta="item_biblioteca"
        pesquisa={pesquisa}
        regiaoAtiva={regiaoAtiva}
        limite={3}
        linkVerMais="/biblioteca/pedidos"
      />

      {produtosParaMostrar.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {temPesquisa
              ? <>{t('cruz.encontramosNo')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.mercado')}</span> {t('cruz.para')} &ldquo;{pesquisa}&rdquo;</>
              : <>{t('cruz.tambemNo')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.mercado')}</span></>}
          </p>
          <GrelhaProdutosMercado produtos={produtosParaMostrar} />
          <Link href="/produtos" style={{ display: 'inline-block', marginTop: '0.75rem' }}>{t('cruz.verTudoMercado')}</Link>
        </div>
      )}

      {servicosParaMostrar.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {temPesquisa
              ? <>{t('cruz.encontramosNo')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.bancoServicos')}</span> {t('cruz.para')} &ldquo;{pesquisa}&rdquo;</>
              : <>{t('cruz.tambemNo')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.bancoServicos')}</span></>}
          </p>
          <GrelhaServicosBanco servicos={servicosParaMostrar} />
          <Link href="/banco-servicos" style={{ display: 'inline-block', marginTop: '0.75rem' }}>{t('cruz.verTudoBanco')}</Link>
        </div>
      )}

      {materiaisParaMostrar.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {temPesquisa
              ? <>{t('cruz.encontramosNo')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.roteiro')}</span> {t('cruz.para')} &ldquo;{pesquisa}&rdquo;</>
              : <>{t('cruz.tambemNo')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.roteiro')}</span></>}
          </p>
          <GrelhaMateriaisRoteiro materiais={materiaisParaMostrar} />
          <Link href="/cadeia-circular" style={{ display: 'inline-block', marginTop: '0.75rem' }}>{t('cruz.verTudoRoteiro')}</Link>
        </div>
      )}
    </section>
  )
}
