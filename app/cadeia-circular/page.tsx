'use client'

import { useEffect, useState } from 'react'
import { comunidadeDaUrl, soDaComunidade, cooperativaDaUrl, membrosDaCooperativa, soDaCooperativa } from '@/lib/comunidadeFiltro'
import AvisoFiltroComunidade from '@/components/AvisoFiltroComunidade'
import FiltroExclusivo from '@/components/FiltroExclusivo'
import { createClient } from '@/lib/supabase'
import { enviarNotificacaoNovidade } from '@/lib/notificacoes'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { useLocale } from '@/lib/i18n'
import DesenharRegiaoMapa from '@/components/DesenharRegiaoMapa'
import FiltroRegiaoGenerico from '@/components/FiltroRegiaoGenerico'
import type { MaterialCircular, PontoMapa, Comunidade, Produto, ItemBiblioteca, ServicoBoleto } from '@/lib/supabase'
import SeletorPartilhaComunidade from '@/components/SeletorPartilhaComunidade'
import { listarMinhasComunidades } from '@/lib/comunidades'
import { pesquisaCorresponde } from '@/lib/pesquisa'
import GrelhaProdutosMercado from '@/components/GrelhaProdutosMercado'
import GrelhaItensBiblioteca from '@/components/GrelhaItensBiblioteca'
import GrelhaServicosBanco from '@/components/GrelhaServicosBanco'
import QuadroPedidos from '@/components/QuadroPedidos'
import CestoBoletos from '@/components/CestoBoletos'
import { obterSaldoAtual, obterDiasSemUso } from '@/lib/boletos'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

const ETAPAS = [
  { valor: 'materia_prima', nome: 'Matéria-prima', descricao: 'Materiais em bruto, sobras ou excedentes — doados ou vendidos a valores baixos.' },
  { valor: 'transformacao', nome: 'Transformação', descricao: 'Quem transforma matérias-primas em algo novo (oficinas, artesãos, pequenas indústrias).' },
  { valor: 'reutilizacao', nome: 'Resíduos', descricao: 'Resíduos ou sobras que podem voltar a entrar na cadeia como nova matéria-prima.' },
]

const CATEGORIAS = [
  'Madeira', 'Têxtil', 'Plástico', 'Metal', 'Vidro', 'Orgânico', 'Papel/Cartão', 'Eletrónica', 'Sementes', 'Outro',
]

const CATEGORIAS_PEDIDOS = CATEGORIAS.map((c) => ({ valor: c, nome: c }))

export default function CadeiaCircularPage() {
  const router = useRouter()
  const { t } = useLocale()
  const ETAPA_NOME: Record<string, string> = { materia_prima: t('roteiro.materiaPrima'), transformacao: t('roteiro.transformacao'), reutilizacao: t('roteiro.reutilizacao') }
  const ETAPA_DESC: Record<string, string> = { materia_prima: t('roteiro.materiaPrimaDesc'), transformacao: t('roteiro.transformacaoDesc'), reutilizacao: t('roteiro.reutilizacaoDesc') }
  const [userId, setUserId] = useState<string | null>(null)
  const [saldo, setSaldo] = useState<number | null>(null)
  const [diasSemUso, setDiasSemUso] = useState<number | null>(null)
  const [materiais, setMateriais] = useState<MaterialCircular[]>([])
  const [loading, setLoading] = useState(true)
  const [filtroEtapa, setFiltroEtapa] = useState('')
  const [pesquisa, setPesquisa] = useState('')
  const [mostrarForm, setMostrarForm] = useState(false)
  const [mostrarPedido, setMostrarPedido] = useState(false)
  const [refreshPedidos, setRefreshPedidos] = useState(0)
  const [produtosRelacionados, setProdutosRelacionados] = useState<Produto[]>([])
  const [itensRelacionados, setItensRelacionados] = useState<ItemBiblioteca[]>([])
  const [servicosRelacionados, setServicosRelacionados] = useState<ServicoBoleto[]>([])

  const [titulo, setTitulo] = useState('')
  const [categoria, setCategoria] = useState(CATEGORIAS[0])
  const [etapa, setEtapa] = useState(ETAPAS[0].valor)
  const [aceitaDinheiro, setAceitaDinheiro] = useState(false)
  const [aceitaBoletos, setAceitaBoletos] = useState(false)
  const [ehDoacao, setEhDoacao] = useState(true)
  const [preco, setPreco] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [unidade, setUnidade] = useState('kg')
  const [descricao, setDescricao] = useState('')
  const [variedade, setVariedade] = useState('')
  const [epocaPlantio, setEpocaPlantio] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [localidade, setLocalidade] = useState('')
  const [regiao, setRegiao] = useState<PontoMapa[]>([])
  const [origemId, setOrigemId] = useState('')
  const [aPublicar, setAPublicar] = useState(false)
  const [erro, setErro] = useState('')
  const [apenasCooperativa, setApenasCooperativa] = useState(false)
  const [minhaCooperativa, setMinhaCooperativa] = useState<string | null>(null)
  const [comunidades, setComunidades] = useState<Comunidade[]>([])
  const [partilhaMundo, setPartilhaMundo] = useState(true)
  const [partilhaComunidades, setPartilhaComunidades] = useState<string[]>([])

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()
    setUserId(userData.user?.id || null)

    if (userData.user) {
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
        .from('materiais_circulares')
        .select('*')
        .eq('ativo', true)
        .order('criado_em', { ascending: false }),
      comunidadeFiltro
    ),
      membrosCoop
    )

    const lista = (data as unknown as MaterialCircular[]) || []
    const ids = [...new Set(lista.map((m) => m.user_id))]
    if (ids.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', ids)
      const mapaPerfis = indexarPorUserId(perfis)
      for (const m of lista) {
        m.perfis = mapaPerfis.get(m.user_id)
      }
    }

    setMateriais(lista)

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

    const { data: itensDb } = await supabase
      .from('biblioteca_itens')
      .select('*')
      .eq('disponivel', true)
      .order('criado_em', { ascending: false })
      .limit(100)
    setItensRelacionados((itensDb as unknown as ItemBiblioteca[]) || [])

    const { data: servicosDb } = await supabase
      .from('boletos_servicos')
      .select('*')
      .eq('ativo', true)
      .order('criado_em', { ascending: false })
      .limit(100)
    setServicosRelacionados((servicosDb as unknown as ServicoBoleto[]) || [])

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
  }, [])

  async function publicar(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) {
      router.push('/login')
      return
    }
    setAPublicar(true)
    setErro('')

    if (!localidade.trim() && regiao.length < 3) {
      setErro('Indica a localidade, ou desenha a tua região no mapa, antes de publicar.')
      setAPublicar(false)
      return
    }

    if (!partilhaMundo && partilhaComunidades.length === 0 && !apenasCooperativa) {
      setErro(t('comu.escolheUmaOpcao'))
      setAPublicar(false)
      return
    }

    const supabase = createClient()

    let fotosUrls: string[] = []
    if (fotos.length > 0) {
      const resultado = await enviarFotosPublicacao(fotos, userId)
      if ('erro' in resultado) {
        setErro(resultado.erro)
        setAPublicar(false)
        return
      }
      fotosUrls = resultado.urls
    }

    const { data: novoMaterial, error } = await supabase
      .from('materiais_circulares')
      .insert({
        user_id: userId,
        titulo: titulo.trim(),
        categoria,
        etapa,
        tipo_oferta: ehDoacao ? 'doacao' : 'venda',
        preco: ehDoacao ? null : preco ? parseFloat(preco) : null,
        aceita_dinheiro: ehDoacao ? false : aceitaDinheiro,
        aceita_boletos: ehDoacao ? false : aceitaBoletos,
        eh_doacao: ehDoacao,
        quantidade: quantidade ? parseFloat(quantidade) : null,
        unidade,
        foto_url: fotosUrls[0] || null,
        fotos_urls: fotosUrls,
        descricao: descricao.trim() || null,
        localidade: localidade.trim() || null,
        regiao: regiao.length >= 3 ? regiao : null,
        origem_id: origemId || null,
        variedade: categoria === 'Sementes' ? variedade.trim() || null : null,
        epoca_plantio: categoria === 'Sementes' ? epocaPlantio.trim() || null : null,
        visivel_apenas_cooperativa: apenasCooperativa,
        partilha_mundo: partilhaMundo,
        partilha_comunidades: partilhaComunidades,
      })
      .select('*')
      .single()

    if (error || !novoMaterial) {
      setErro(t('erro.publicar') + ' ' + (error?.message || ''))
      setAPublicar(false)
      return
    }

    await enviarNotificacaoNovidade({
      categoria: 'novos_materiais_circulares',
      excluirUserId: userId,
      tipo: 'novo_material_circular',
      titulo: 'Nova publicação no Roteiro de Materiais',
      mensagem: `"${novoMaterial.titulo}" (${ETAPA_NOME[etapa]}) foi acabado de publicar.`,
      link: `/cadeia-circular/${novoMaterial.id}`,
    })

    setTitulo('')
    setPreco('')
    setQuantidade('')
    setDescricao('')
    setVariedade('')
    setEpocaPlantio('')
    setFotos([])
    setLocalidade('')
    setRegiao([])
    setOrigemId('')
    setAceitaDinheiro(false)
    setAceitaBoletos(false)
    setEhDoacao(true)
    setPartilhaMundo(true)
    setPartilhaComunidades([])
    setMostrarForm(false)
    setAPublicar(false)
    await carregar()
  }

  // "É uma doação" e as restantes formas de pagamento anulam-se
  // mutuamente: marcar uma desmarca sempre a outra.
  function alternarDinheiro(marcado: boolean) {
    setAceitaDinheiro(marcado)
    if (marcado) setEhDoacao(false)
  }

  function alternarBoletos(marcado: boolean) {
    setAceitaBoletos(marcado)
    if (marcado) setEhDoacao(false)
  }

  function alternarDoacao(marcado: boolean) {
    setEhDoacao(marcado)
    if (marcado) {
      setAceitaDinheiro(false)
      setAceitaBoletos(false)
    }
  }

  if (loading) return <p>{t('segmao.aCarregar')}</p>

  const materiaisFiltrados = materiais
    .filter((m) => m.user_id !== userId)
    .filter((m) => (filtroEtapa ? m.etapa === filtroEtapa : true))
    .filter((m) => !pesquisa.trim() || pesquisaCorresponde(pesquisa, [m.titulo, m.descricao]))

  const temPesquisa = !!pesquisa.trim()
  const produtosParaMostrar = (
    temPesquisa ? produtosRelacionados.filter((p) => pesquisaCorresponde(pesquisa, [p.titulo, p.descricao])) : produtosRelacionados
  ).slice(0, 3)
  const itensParaMostrar = (
    temPesquisa ? itensRelacionados.filter((i) => pesquisaCorresponde(pesquisa, [i.titulo, i.descricao])) : itensRelacionados
  ).slice(0, 3)
  const servicosParaMostrar = (
    temPesquisa ? servicosRelacionados.filter((s) => pesquisaCorresponde(pesquisa, [s.titulo, s.descricao])) : servicosRelacionados
  ).slice(0, 3)

  return (
    <section className="produtos-page">
      <AvisoFiltroComunidade />
      <div className="forum-header" style={{ alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1>{t('roteiro.titulo')}</h1>
          <p>
            {t('roteiro.intro')}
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
          {mostrarForm ? t('roteiro.cancelar') : t('roteiro.adicionarMaterial')}
        </button>
        <div className="produtos-botoes-secundarios">
          <Link
            href="/cadeia-circular/pedidos"
            className="btn btn-secondary"
            style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
          >
            {t('qp.pedidos')}
          </Link>
          {userId && (
            <Link
              href="/cadeia-circular/painel"
              className="btn btn-secondary"
              style={{ background: 'var(--verde-oliva)', color: 'white', borderColor: 'var(--verde-oliva)' }}
            >
              {t('prod.painel')}
            </Link>
          )}
        </div>
        {userId && (
          <Link
            href="/cadeia-circular/mapa"
            className="btn btn-secondary"
            style={{ borderColor: 'var(--verde-oliva)', color: 'var(--verde-oliva)' }}
          >
            {t('roteiro.verMapaRotas')}
          </Link>
        )}
      </div>

      {mostrarForm && (
        <form onSubmit={publicar} className="form" style={{ background: 'white', padding: '1.5rem', borderRadius: '6px', border: '1px solid var(--borda)', marginBottom: '2rem' }}>
          <label>
            {t('roteiro.tituloItem')}
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
          </label>

          <label>
            {t('roteiro.descricao')}
            <textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </label>

          <label>
            {t('roteiro.etapaCadeia')}
            <select value={etapa} onChange={(e) => setEtapa(e.target.value)}>
              {ETAPAS.map((e) => (
                <option key={e.valor} value={e.valor}>{ETAPA_NOME[e.valor]}</option>
              ))}
            </select>
          </label>
          <p style={{ margin: '-0.5rem 0 0', fontSize: '0.8rem', color: 'var(--texto-suave)' }}>
            {ETAPA_DESC[etapa]}
          </p>

          <label>
            {t('roteiro.categoria')}
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {CATEGORIAS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          {categoria === 'Sementes' && (
            <div className="form-row">
              <label>
                {t('roteiro.variedade')}
                <input value={variedade} onChange={(e) => setVariedade(e.target.value)} placeholder={t('ph.exMilho')} />
              </label>
              <label>
                {t('roteiro.epocaPlantio')}
                <input value={epocaPlantio} onChange={(e) => setEpocaPlantio(e.target.value)} placeholder={t('ph.exOutono')} />
              </label>
            </div>
          )}

          <div className="form-row">
            <label>
              {t('prod.formasPagamento')}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.4rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal', flexBasis: '100%' }}>
                  <input
                    type="checkbox"
                    checked={ehDoacao}
                    onChange={(e) => alternarDoacao(e.target.checked)}
                  />
                  É uma doação (grátis)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
                  <input
                    type="checkbox"
                    checked={aceitaBoletos}
                    onChange={(e) => alternarBoletos(e.target.checked)}
                  />
                  Boletos (1€ = 1β)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
                  <input
                    type="checkbox"
                    checked={aceitaDinheiro}
                    onChange={(e) => alternarDinheiro(e.target.checked)}
                  />
                  Dinheiro (€)
                </label>
              </div>
            </label>
          </div>
          {!ehDoacao && (
            <div className="form-row">
              <label>
                Preço (€ — igual em boletos, se aceites)
                <input type="number" step="0.01" min="0" value={preco} onChange={(e) => setPreco(e.target.value)} />
              </label>
            </div>
          )}

          <div className="form-row">
            <label>
              {t('rmp.quantidade')}
              <input type="number" step="0.01" min="0" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            </label>
            <label>
              {t('prod.unidade')}
              <select value={unidade} onChange={(e) => setUnidade(e.target.value)}>
                <option value="kg">kg</option>
                <option value="unidade">unidade</option>
                <option value="litro">litro</option>
                <option value="m3">m³</option>
                <option value="caixa">caixa</option>
              </select>
            </label>
          </div>

          <label>
            Localização (obrigatório)
            <DesenharRegiaoMapa
              valorInicial={regiao}
              onChange={setRegiao}
              localidade={localidade}
              onLocalidadeChange={setLocalidade}
            />
            <small style={{ color: 'var(--texto-suave)' }}>
              {t('roteiro.dicaLocal')}
            </small>
          </label>

          {materiais.length > 0 && (
            <label>
              {t('roteiro.vemDe')}
              <select value={origemId} onChange={(e) => setOrigemId(e.target.value)}>
                <option value="">{t('rmp.naoContinua')}</option>
                {ETAPAS.filter((e) => ETAPAS.findIndex((x) => x.valor === e.valor) < ETAPAS.findIndex((x) => x.valor === etapa) || (etapa === 'transformacao' && e.valor === 'transformacao')).map((etapaPrecedente) => {
                  const opcoes = materiais
                    .filter((m) => m.etapa === etapaPrecedente.valor)
                    .sort((a, b) => a.titulo.localeCompare(b.titulo))
                  if (opcoes.length === 0) return null
                  return (
                    <optgroup key={etapaPrecedente.valor} label={ETAPA_NOME[etapaPrecedente.valor]}>
                      {opcoes.map((m) => (
                        <option key={m.id} value={m.id}>{m.titulo}{m.localidade ? ` (${m.localidade})` : ''}</option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
              <small style={{ color: 'var(--texto-suave)' }}>
                Escolhe se este material é a continuação de outra publicação de uma etapa anterior (ex: uma
                transformação que usa uma matéria-prima já publicada) — isso permite mostrar a rota completa no mapa.
              </small>
            </label>
          )}

          <label>
            {t('roteiro.fotoOpcional')}
            <GestorFotosPublicacao
              fotosExistentes={[]}
              onRemoverExistente={() => {}}
              ficheirosNovos={fotos}
              onChangeFicheirosNovos={setFotos}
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
            {aPublicar ? t('roteiro.aPublicar') : t('roteiro.publicarMaterial')}
          </button>
          {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
        </form>
      )}

      <h2 style={{ marginTop: '2rem' }}>{t('roteiro.disponiveis')}</h2>

      <div className="form" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: '1rem', marginTop: 0, marginBottom: '1rem' }}>
        <label style={{ flex: '2 1 260px' }}>
          {t('roteiro.pesquisar')}
          <input
            type="text"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            placeholder={t('ph.exPesquisaMateriais')}
          />
        </label>
        <FiltroExclusivo />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1.5rem' }}>
        <button
          className="btn btn-secondary"
          style={!filtroEtapa ? { background: 'var(--verde-oliva)', color: 'white' } : undefined}
          onClick={() => setFiltroEtapa('')}
        >
          {t('roteiro.todasEtapas')}
        </button>
        {ETAPAS.map((e) => (
          <button
            key={e.valor}
            className="btn btn-secondary"
            style={filtroEtapa === e.valor ? { background: 'var(--verde-oliva)', color: 'white' } : undefined}
            onClick={() => setFiltroEtapa(e.valor)}
          >
            {ETAPA_NOME[e.valor]}
          </button>
        ))}
      </div>

      <FiltroRegiaoGenerico
        itens={materiaisFiltrados}
        obterRegiaoDoItem={(material) => material.regiao}
        obterUserIdDoItem={(material) => material.user_id}
        renderLista={(lista) => (
          <>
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
                      tabela="pedidos_circular"
                      categorias={CATEGORIAS_PEDIDOS}
                      userId={userId}
                      aberto={mostrarPedido}
                      onFecharForm={() => setMostrarPedido(false)}
                      onPedidoCriado={() => setRefreshPedidos((v) => v + 1)}
                      tipoNotificacao="resposta_pedido_circular"
                      linkNotificacao="/cadeia-circular"
                      placeholderTitulo={t('qp.placeholderPedidoCircular')}
                      tituloInicial={pesquisa}
                    />
                  )}
                </div>
              ) : (
                <p className="empty-state">{t('vazio.publicacoesEtapa')}</p>
              )
            )}

            <div className="produtos-grid">
              {lista.map((material) => (
                <div key={material.id} className="produto-card">
                  <a href={`/cadeia-circular/${material.id}`} style={{ display: 'block' }}>
                    <div className="produto-imagem">
                      {material.foto_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                        <img src={material.foto_url} alt={material.titulo} />
                      ) : (
                        <div className="produto-imagem-placeholder" aria-hidden="true">
                          {material.categoria === 'Sementes' ? '🌱' : '♻️'}
                        </div>
                      )}
                      <span className="produto-badge">{ETAPA_NOME[material.etapa]}</span>
                    </div>
                    <div className="produto-info">
                      <p className="forum-topico-categoria">{material.categoria}</p>
                      <h3>{material.titulo}</h3>
                      <p className="produto-preco">
                        {material.eh_doacao
                          ? t('enc.doacao')
                          : material.preco != null
                          ? material.aceita_dinheiro && material.aceita_boletos
                            ? `${material.preco.toFixed(2)}€ ou ${material.preco.toFixed(2)}β`
                            : material.aceita_boletos
                            ? `${material.preco.toFixed(2)}β`
                            : `${material.preco.toFixed(2)}€`
                          : 'A combinar'}
                      </p>
                      {material.quantidade != null && (
                        <p className="produto-quantidade">Quantidade: {material.quantidade} {material.unidade}</p>
                      )}
                      {material.variedade && <p className="produto-quantidade">Variedade: {material.variedade}</p>}
                      {material.localidade && <p className="produto-local">{material.localidade}</p>}
                    </div>
                  </a>
                  <p className="produto-local" style={{ padding: '0 1rem 1rem' }}>
                    Por: <a href={`/utilizadores/${material.user_id}`}>{material.perfis?.nome_exibicao || 'Utilizador'}</a>
                  </p>
                  {material.perfis?.cooperativa_nome && material.perfis?.cooperativa_confirmada && (
                    <p style={{ padding: '0 1rem 1rem', margin: 0, fontSize: '0.8rem', color: 'var(--verde-oliva)' }}>
                      {t('coop.rotulo')}: {material.perfis.cooperativa_nome}
                    </p>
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
        tabela="pedidos_circular"
        categorias={CATEGORIAS_PEDIDOS}
        userId={userId}
        aberto={mostrarPedido}
        onFecharForm={() => setMostrarPedido(false)}
        tipoNotificacao="resposta_pedido_circular"
        linkNotificacao="/cadeia-circular"
        placeholderTitulo={t('qp.placeholderPedidoCircular')}
        pesquisa={pesquisa}
        limite={3}
        linkVerMais="/cadeia-circular/pedidos"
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

      {itensParaMostrar.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
            {temPesquisa
              ? <>{t('cruz.encontramosNa')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.biblioteca')}</span> {t('cruz.para')} &ldquo;{pesquisa}&rdquo;</>
              : <>{t('cruz.tambemNa')} <span style={{ color: 'var(--verde-oliva)' }}>{t('nav.biblioteca')}</span></>}
          </p>
          <GrelhaItensBiblioteca itens={itensParaMostrar} />
          <Link href="/biblioteca" style={{ display: 'inline-block', marginTop: '0.75rem' }}>{t('cruz.verTudoBiblioteca')}</Link>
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
    </section>
  )
}
