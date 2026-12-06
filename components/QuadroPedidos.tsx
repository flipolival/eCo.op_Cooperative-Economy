'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao, enviarNotificacaoNovidade } from '@/lib/notificacoes'
import NovaCategoriaGenerica from './NovaCategoriaGenerica'
import { pontoDentroDoPoligono } from '@/lib/geografia'
import type { PontoMapa } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import CampoHora from '@/components/CampoHora'
import { indexarPorUserId } from '@/lib/relacoes'

type Categoria = { valor: string; nome: string }

function centroide(pontos: PontoMapa[]): PontoMapa {
  const lat = pontos.reduce((soma, p) => soma + p.lat, 0) / pontos.length
  const lng = pontos.reduce((soma, p) => soma + p.lng, 0) / pontos.length
  return { lat, lng }
}

type Pedido = {
  id: string
  user_id: string
  titulo: string
  categoria: string
  descricao: string | null
  ativo: boolean
  criado_em: string
  perfis?: { nome_exibicao?: string; regiao?: PontoMapa[] | null }
}

type Props = {
  tabela: 'pedidos_servicos' | 'pedidos_biblioteca' | 'pedidos_circular'
  categorias: Categoria[]
  userId: string | null
  aberto: boolean
  onFecharForm: () => void
  tipoNotificacao: string
  linkNotificacao: string
  placeholderTitulo: string
  textoBotaoResponder?: string
  formularioOferta?: 'item_biblioteca' | 'servico'
  pesquisa?: string
  regiaoAtiva?: PontoMapa[] | null
  /** 'formulario' mostra só a caixa de criar pedido; 'lista' mostra só a
   * lista de pedidos da comunidade (e as respostas); 'ambos' (omissão)
   * mantém o comportamento antigo, tudo junto. */
  variant?: 'formulario' | 'lista' | 'ambos'
  /** Quando a variante 'lista' está numa posição diferente da 'formulario'
   * na página, muda este valor para forçar a lista a voltar a carregar
   * depois de um pedido novo ser criado noutro sítio da página. */
  refreshKey?: number
  onPedidoCriado?: () => void
  /** Nome da tabela de categorias e callback, para mostrar "+ Nova
   * categoria" junto ao campo Categoria do formulário de pedido. */
  tabelaCategorias?: string
  onCategoriaCriada?: (categoria: Categoria) => void
  /** Quando definido, mostra só os primeiros N pedidos (pré-visualização
   * numa página principal) em vez da lista toda, seguidos de um link
   * para a página "Pedidos da comunidade" da secção, se houver mais. */
  limite?: number
  linkVerMais?: string
  textoVerMais?: string
  /** Pré-preenche o título do pedido quando o formulário abre — usado
   * quando o formulário é aberto a partir de uma pesquisa sem
   * resultados, para poupar a pessoa a reescrever o termo. */
  tituloInicial?: string
}

export default function QuadroPedidos({
  tabela,
  categorias,
  userId,
  aberto,
  onFecharForm,
  tipoNotificacao,
  linkNotificacao,
  placeholderTitulo,
  textoBotaoResponder = 'Responder',
  formularioOferta,
  pesquisa = '',
  regiaoAtiva = null,
  variant = 'ambos',
  refreshKey,
  onPedidoCriado,
  tabelaCategorias,
  onCategoriaCriada,
  limite,
  linkVerMais,
  textoVerMais,
  tituloInicial,
}: Props) {
  const { t, tt } = useLocale()
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [loading, setLoading] = useState(true)

  const [titulo, setTitulo] = useState(aberto && tituloInicial ? tituloInicial : '')
  // Pré-preenche o título quando o formulário abre. Ajustado durante o
  // render, em vez de num efeito, para evitar um render extra desnecessário.
  const [abertoAnterior, setAbertoAnterior] = useState(aberto)
  if (aberto !== abertoAnterior) {
    setAbertoAnterior(aberto)
    if (aberto && tituloInicial) setTitulo(tituloInicial)
  }

  const [categoria, setCategoria] = useState('')
  const [descricao, setDescricao] = useState('')
  const [aPublicar, setAPublicar] = useState(false)
  const [erro, setErro] = useState('')

  const [pedidoAResponder, setPedidoAResponder] = useState<string | null>(null)
  const [mensagemResposta, setMensagemResposta] = useState('')
  const [aResponder, setAResponder] = useState(false)
  const [respondidoA, setRespondidoA] = useState<string | null>(null)

  // Campos do formulário de oferta (equivalente a "Emprestar algo"),
  // usados quando formularioOferta === 'item_biblioteca'
  const [ofertaTitulo, setOfertaTitulo] = useState('')
  const [ofertaCategoria, setOfertaCategoria] = useState('')
  const [ofertaDescricao, setOfertaDescricao] = useState('')
  const [ofertaTaxaDesgaste, setOfertaTaxaDesgaste] = useState('0')
  const [ofertaTipoTaxa, setOfertaTipoTaxa] = useState('total')
  const [ofertaData, setOfertaData] = useState('')
  const [ofertaHora, setOfertaHora] = useState('')
  const [ofertaHoras, setOfertaHoras] = useState('1')

  async function carregarPedidos() {
    const supabase = createClient()
    const { data } = await supabase
      .from(tabela)
      .select('*')
      .eq('ativo', true)
      .order('criado_em', { ascending: false })

    let lista = (data as unknown as Pedido[]) || []
    const ids = [...new Set(lista.map((p) => p.user_id))]
    if (ids.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', ids)
      const mapa = indexarPorUserId(perfis)
      lista = lista.map((p) => ({ ...p, perfis: mapa.get(p.user_id) }))
    }
    setPedidos(lista)
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregarPedidos()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (refreshKey !== undefined) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
      carregarPedidos()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  // Escolhe a primeira categoria por omissão. Ajustado durante o render,
  // em vez de num efeito, para evitar um render extra desnecessário.
  if (categoria === '' && categorias.length > 0) {
    setCategoria(categorias[0].valor)
  }

  async function handleCriarPedido(e: React.FormEvent) {
    e.preventDefault()
    setErro('')

    if (!userId) {
      setErro(t('qp.precisaSessaoPedir'))
      return
    }
    if (!titulo.trim()) {
      setErro(t('qp.descreveOQuePrecisas'))
      return
    }

    setAPublicar(true)
    const supabase = createClient()
    const { error } = await supabase.from(tabela).insert({
      user_id: userId,
      titulo: titulo.trim(),
      categoria: categoria || (categorias[0]?.valor ?? 'outro'),
      descricao: descricao.trim() || null,
    })
    setAPublicar(false)

    if (error) {
      setErro(t('erro.publicarPedido') + ' ' + error.message)
      return
    }

    const CONFIG_NOVIDADE = {
      pedidos_servicos: { categoria: 'novos_servicos' as const, tipo: 'pedido_servico_comunidade', titulo: t('qp.novoPedidoAjuda'), link: '/banco-servicos' },
      pedidos_biblioteca: { categoria: 'novos_itens_biblioteca' as const, tipo: 'pedido_biblioteca_comunidade', titulo: t('qp.novoPedidoBiblioteca'), link: '/biblioteca' },
      pedidos_circular: { categoria: 'novos_materiais_circulares' as const, tipo: 'pedido_circular_comunidade', titulo: t('qp.novoPedidoCircular'), link: '/cadeia-circular' },
    }[tabela]

    await enviarNotificacaoNovidade({
      categoria: CONFIG_NOVIDADE.categoria,
      excluirUserId: userId,
      tipo: CONFIG_NOVIDADE.tipo,
      titulo: CONFIG_NOVIDADE.titulo,
      mensagem: `"${titulo.trim()}"`,
      link: CONFIG_NOVIDADE.link,
    })

    setTitulo('')
    setDescricao('')
    await carregarPedidos()
    onFecharForm()
    onPedidoCriado?.()
  }

  async function handleMarcarResolvido(id: string) {
    const supabase = createClient()
    await supabase.from(tabela).update({ ativo: false }).eq('id', id)
    await carregarPedidos()
  }

  function iniciarResposta(pedido: Pedido) {
    setPedidoAResponder(pedido.id)
    if (formularioOferta === 'item_biblioteca' || formularioOferta === 'servico') {
      setOfertaTitulo(pedido.titulo)
      setOfertaCategoria(pedido.categoria)
      setOfertaDescricao(pedido.descricao || '')
      setOfertaTaxaDesgaste('0')
      setOfertaTipoTaxa('total')
      setOfertaData('')
      setOfertaHora('')
      setOfertaHoras('1')
    }
  }

  async function handleOferecerServico(pedido: Pedido) {
    if (!userId) {
      setErro(t('qp.precisaSessaoResponder'))
      return
    }
    if (!ofertaData || !ofertaHora) {
      setErro(t('qp.escolheDiaHora'))
      return
    }
    const horasNum = parseFloat(ofertaHoras)
    if (!horasNum || horasNum <= 0) {
      setErro('Indica uma duração válida (em horas).')
      return
    }

    setAResponder(true)
    const supabase = createClient()

    // Título e categoria vêm diretamente do pedido (não são editáveis aqui)
    const { data: servicoNovo, error } = await supabase
      .from('boletos_servicos')
      .insert({
        user_id: userId,
        titulo: pedido.titulo,
        categoria: pedido.categoria,
        descricao: ofertaDescricao.trim() || null,
        boletos_por_hora: 10,
      })
      .select('*')
      .single()

    if (error || !servicoNovo) {
      setErro(t('erro.publicarServico') + ' ' + (error?.message || ''))
      setAResponder(false)
      return
    }

    const dataHoraTexto = `${ofertaData} às ${ofertaHora}`

    const { error: erroTroca } = await supabase.from('boletos_trocas').insert({
      servico_id: servicoNovo.id,
      prestador_id: userId,
      solicitante_id: pedido.user_id,
      horas: horasNum,
      mensagem: `Proposta de ajuda para ${dataHoraTexto} (${horasNum}h)${ofertaDescricao.trim() ? ': ' + ofertaDescricao.trim() : ''}. A duração pode ser renegociada.`,
      estado: 'pendente',
    })

    if (erroTroca) {
      setErro(t('erro.enviarProposta') + ' ' + erroTroca.message)
      setAResponder(false)
      return
    }

    const { data: userData } = await supabase.auth.getUser()
    const { data: perfilRespondente } = await supabase
      .from('perfis')
      .select('nome_exibicao')
      .eq('user_id', userData.user?.id)
      .maybeSingle()

    await enviarNotificacao({
      userId: pedido.user_id,
      tipo: tipoNotificacao,
      titulo: `${perfilRespondente?.nome_exibicao || t('qp.alguem')} ${t('qp.podeAjudarCom')} "${pedido.titulo}"`,
      mensagem: `Propôs ajudar-te em ${dataHoraTexto}, por ${horasNum}h. Vê e responde em "As minhas trocas".`,
      link: '/banco-servicos/trocas',
    })

    setAResponder(false)
    setPedidoAResponder(null)
    setRespondidoA(pedido.id)
  }

  async function handleOferecerItem(pedido: Pedido) {
    if (!userId) {
      setErro(t('qp.precisaSessaoResponder'))
      return
    }
    if (!ofertaTitulo.trim()) {
      setErro(t('qp.daTitulo'))
      return
    }

    setAResponder(true)
    const supabase = createClient()

    const { error } = await supabase.from('biblioteca_itens').insert({
      user_id: userId,
      titulo: ofertaTitulo.trim(),
      categoria: ofertaCategoria || pedido.categoria,
      descricao: ofertaDescricao.trim() || null,
      taxa_desgaste: parseFloat(ofertaTaxaDesgaste) || 0,
      tipo_taxa: ofertaTipoTaxa,
    })

    if (error) {
      setErro(t('erro.publicarItem') + ' ' + error.message)
      setAResponder(false)
      return
    }

    const { data: userData } = await supabase.auth.getUser()
    const { data: perfilRespondente } = await supabase
      .from('perfis')
      .select('nome_exibicao')
      .eq('user_id', userData.user?.id)
      .maybeSingle()

    await enviarNotificacao({
      userId: pedido.user_id,
      tipo: tipoNotificacao,
      titulo: `${perfilRespondente?.nome_exibicao || t('qp.alguem')} ${t('qp.temParaEmprestar')} "${ofertaTitulo.trim()}" ${t('qp.paraTeEmprestar')}`,
      mensagem: `Publicou o item na Biblioteca de Coisas, em resposta ao teu pedido "${pedido.titulo}".`,
      link: '/biblioteca',
    })

    setAResponder(false)
    setPedidoAResponder(null)
    setRespondidoA(pedido.id)
  }

  async function handleResponder(pedido: Pedido) {
    if (!userId) {
      setErro(t('qp.precisaSessaoResponder'))
      return
    }
    setAResponder(true)
    const supabase = createClient()

    const { data: userData } = await supabase.auth.getUser()
    const { data: perfilRespondente } = await supabase
      .from('perfis')
      .select('nome_exibicao')
      .eq('user_id', userData.user?.id)
      .maybeSingle()

    await enviarNotificacao({
      userId: pedido.user_id,
      tipo: tipoNotificacao,
      titulo: `${perfilRespondente?.nome_exibicao || t('qp.alguem')} ${t('qp.respondeuPedido')} "${pedido.titulo}"`,
      mensagem: mensagemResposta.trim() || 'Tenho interesse em ajudar — contacta-me!',
      link: linkNotificacao,
    })

    setAResponder(false)
    setPedidoAResponder(null)
    setMensagemResposta('')
    setRespondidoA(pedido.id)
  }

  return (
    <div>
      {variant !== 'lista' && aberto && (
        <form onSubmit={handleCriarPedido} className="form dashboard-novo-produto" style={{ marginBottom: '1.5rem' }}>
          <label>
            O que precisas?
            <input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder={placeholderTitulo}
              required
            />
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 200px' }}>
              {t('qp.categoria')}
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {categorias.map((c) => (
                  <option key={c.valor} value={c.valor}>{tt(c.nome)}</option>
                ))}
              </select>
            </label>
            {tabelaCategorias && onCategoriaCriada && (
              <NovaCategoriaGenerica tabela={tabelaCategorias} pequeno onCriada={onCategoriaCriada} />
            )}
          </div>
          <label>
            {t('qp.maisDetalhes')}
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={aPublicar}>
            {aPublicar ? t('qp.aPublicar') : t('qp.publicarPedido')}
          </button>
          {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
        </form>
      )}

      {variant !== 'formulario' && !loading && userId && (() => {
        const meusPedidos = pedidos.filter((p) => p.user_id === userId)
        if (meusPedidos.length === 0) return null

        return (
          <div style={{ margin: '1.5rem 0' }}>
            <h2>{t('qp.osMeusPedidos')}</h2>
            <div className="produtos-grid">
              {meusPedidos.map((pedido) => (
                <div key={pedido.id} className="produto-card">
                  <div className="produto-info">
                    <p style={{ margin: 0, fontWeight: 600 }}>{pedido.titulo}</p>
                    <p className="forum-topico-categoria">
                      {tt(categorias.find((c) => c.valor === pedido.categoria)?.nome || pedido.categoria)}
                    </p>
                    {pedido.descricao && (
                      <p style={{ margin: '0.3rem 0', fontSize: '0.9rem' }}>{pedido.descricao}</p>
                    )}
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary" onClick={() => handleMarcarResolvido(pedido.id)}>
                        {t('qp.marcarResolvido')}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })()}

      {variant !== 'formulario' && (() => {
        const pedidosFiltrados = pedidos
          .filter((p) => p.user_id !== userId)
          .filter((p) => {
            if (!pesquisa.trim()) return true
            const termo = pesquisa.trim().toLowerCase()
            return p.titulo.toLowerCase().includes(termo) || (p.descricao || '').toLowerCase().includes(termo)
          })
          .filter((p) => {
            if (!regiaoAtiva) return true
            const regiaoPerfil = p.perfis?.regiao
            if (!regiaoPerfil || regiaoPerfil.length < 3) return false
            return pontoDentroDoPoligono(centroide(regiaoPerfil), regiaoAtiva)
          })

        const pedidosParaMostrar = limite ? pedidosFiltrados.slice(0, limite) : pedidosFiltrados

        return (
      !loading && pedidosFiltrados.length > 0 && (
        <div style={{ margin: '1.5rem 0' }}>
          <h2>{t('qp.pedidosComunidade')}</h2>
          <div className="produtos-grid">
            {pedidosParaMostrar.map((pedido) => (
              <div key={pedido.id} className="produto-card">
              <div className="produto-info">
                <p style={{ margin: 0, fontWeight: 600 }}>{pedido.titulo}</p>
                <p className="forum-topico-categoria">
                  {tt(categorias.find((c) => c.valor === pedido.categoria)?.nome || pedido.categoria)}
                </p>
                {pedido.descricao && (
                  <p style={{ margin: '0.3rem 0', fontSize: '0.9rem' }}>{pedido.descricao}</p>
                )}
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--texto-suave)' }}>
                  {t('qp.pedidoPor')}: <a href={`/utilizadores/${pedido.user_id}`}>{pedido.perfis?.nome_exibicao || t('qp.utilizador')}</a>
                </p>

                {userId === pedido.user_id ? (
                  <button
                    className="btn btn-secondary"
                    style={{ marginTop: '0.5rem' }}
                    onClick={() => handleMarcarResolvido(pedido.id)}
                  >
                    {t('qp.marcarResolvido')}
                  </button>
                ) : respondidoA === pedido.id ? (
                  <p className="form-mensagem" style={{ marginTop: '0.5rem' }}>Resposta enviada!</p>
                ) : pedidoAResponder === pedido.id ? (
                  formularioOferta === 'item_biblioteca' || formularioOferta === 'servico' ? (
                    <div style={{ marginTop: '0.5rem' }} className="form">
                      {formularioOferta === 'servico' ? (
                        <>
                          <label>
                            {t('qp.tituloServico')}
                            <input value={pedido.titulo} disabled />
                          </label>
                          <label>
                            {t('produtos.categoria')}
                            <input
                              value={tt(categorias.find((c) => c.valor === pedido.categoria)?.nome || pedido.categoria)}
                              disabled
                            />
                          </label>
                        </>
                      ) : (
                        <>
                          <label>
                            {t('qp.tituloItem')}
                            <input value={ofertaTitulo} onChange={(e) => setOfertaTitulo(e.target.value)} required />
                          </label>
                          <label>
                            {t('qp.categoria')}
                            <select value={ofertaCategoria} onChange={(e) => setOfertaCategoria(e.target.value)}>
                              {categorias.map((c) => (
                                <option key={c.valor} value={c.valor}>{tt(c.nome)}</option>
                              ))}
                            </select>
                          </label>
                        </>
                      )}
                      <label>
                        {t('qp.descricaoOpcional')}
                        <textarea
                          value={ofertaDescricao}
                          onChange={(e) => setOfertaDescricao(e.target.value)}
                          rows={2}
                        />
                      </label>
                      {formularioOferta === 'servico' ? (
                        <>
                          <label>
                            {t('qp.valor')}
                            <input value="10β / hora (fixo)" disabled />
                          </label>
                          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                            <label style={{ flex: '1 1 140px' }}>
                              {t('qp.dia')}
                              <input type="date" value={ofertaData} onChange={(e) => setOfertaData(e.target.value)} required />
                            </label>
                            <label style={{ flex: '1 1 120px' }}>
                              {t('qp.hora')}
                              <CampoHora value={ofertaHora} onChange={setOfertaHora} required />
                            </label>
                            <label style={{ flex: '1 1 120px' }}>
                              {t('qp.duracaoHoras')}
                              <input
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={ofertaHoras}
                                onChange={(e) => setOfertaHoras(e.target.value)}
                                required
                              />
                            </label>
                          </div>
                          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--texto-suave)' }}>
                            A duração é apenas uma proposta — pode ser renegociada com quem pediu antes de aceitarem.
                          </p>
                        </>
                      ) : (
                        <>
                          <label>
                            {t('qp.taxaDesgaste')}
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={ofertaTaxaDesgaste}
                              onChange={(e) => setOfertaTaxaDesgaste(e.target.value)}
                            />
                          </label>
                          <label>
                            {t('qp.tipoTaxa')}
                            <select value={ofertaTipoTaxa} onChange={(e) => setOfertaTipoTaxa(e.target.value)}>
                              <option value="total">Total (por empréstimo)</option>
                              <option value="dia">{t('qp.porDia')}</option>
                              <option value="semana">{t('qp.porSemana')}</option>
                              <option value="mes">{t('qp.porMes')}</option>
                            </select>
                          </label>
                        </>
                      )}
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                        <button
                          className="btn btn-primary"
                          onClick={() =>
                            formularioOferta === 'servico' ? handleOferecerServico(pedido) : handleOferecerItem(pedido)
                          }
                          disabled={aResponder}
                        >
                          {aResponder
                            ? t('qp.aPublicar')
                            : formularioOferta === 'servico'
                              ? t('qp.publicarServicoResponder')
                              : t('qp.publicarItemResponder')}
                        </button>
                        <button className="btn btn-secondary" onClick={() => setPedidoAResponder(null)}>
                          {t('qp.cancelar')}
                        </button>
                      </div>
                      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
                    </div>
                  ) : (
                    <div style={{ marginTop: '0.5rem' }}>
                      <textarea
                        value={mensagemResposta}
                        onChange={(e) => setMensagemResposta(e.target.value)}
                        placeholder={t('qp.placeholderResposta')}
                        rows={2}
                        style={{ width: '100%' }}
                      />
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                        <button
                          className="btn btn-primary"
                          onClick={() => handleResponder(pedido)}
                          disabled={aResponder}
                        >
                          {aResponder ? t('qp.aEnviar') : t('qp.enviarResposta')}
                        </button>
                        <button className="btn btn-secondary" onClick={() => setPedidoAResponder(null)}>
                          {t('jeira.cancelar')}
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <button
                    className="btn btn-secondary"
                    style={{ marginTop: '0.5rem' }}
                    onClick={() => iniciarResposta(pedido)}
                  >
                    {textoBotaoResponder}
                  </button>
                )}
              </div>
            </div>
            ))}
          </div>
          {limite && linkVerMais && pedidosFiltrados.length > limite && (
            <a href={linkVerMais} style={{ display: 'inline-block', marginTop: '0.75rem' }}>
              {textoVerMais || t('qp.verMaisPedidos')}
            </a>
          )}
        </div>
      )
        )
      })()}
    </div>
  )
}
