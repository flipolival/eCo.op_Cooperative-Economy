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
import type { ServicoBoleto, PontoMapa, Comunidade, Produto, ItemBiblioteca, MaterialCircular } from '@/lib/supabase'
import SeletorDisponibilidadeSemanal, {
  slotsSemanaVazios,
  type SlotsSemana,
} from '@/components/SeletorDisponibilidadeSemanal'
import SeletorPartilhaComunidade from '@/components/SeletorPartilhaComunidade'
import { listarMinhasComunidades } from '@/lib/comunidades'
import { pesquisaCorresponde } from '@/lib/pesquisa'
import GrelhaProdutosMercado from '@/components/GrelhaProdutosMercado'
import GrelhaItensBiblioteca from '@/components/GrelhaItensBiblioteca'
import GrelhaMateriaisRoteiro from '@/components/GrelhaMateriaisRoteiro'
import Link from 'next/link'
import { formatarData } from '@/lib/formatarData'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

const CATEGORIAS_BASE = [
  { valor: 'criancas', nome: 'Cuidar de crianças' },
  { valor: 'idosos', nome: 'Cuidar de idosos' },
  { valor: 'animais', nome: 'Cuidar de animais' },
  { valor: 'aulas', nome: 'Aulas / explicações' },
  { valor: 'jardinagem', nome: 'Jardinagem' },
  { valor: 'informatica', nome: 'Informática' },
  { valor: 'boleias', nome: 'Boleias' },
  { valor: 'outro', nome: 'Outro' },
]

const VALOR_FIXO_HORA = 10

export default function BancoServicosPage() {
  const router = useRouter()
  const { t, tt } = useLocale()
  const [userId, setUserId] = useState<string | null>(null)
  const [saldo, setSaldo] = useState<number | null>(null)
  const [diasSemUso, setDiasSemUso] = useState<number | null>(null)
  const [servicos, setServicos] = useState<ServicoBoleto[]>([])
  const [categorias, setCategorias] = useState(CATEGORIAS_BASE)
  const [loading, setLoading] = useState(true)
  const [apenasCooperativa, setApenasCooperativa] = useState(false)
  const [minhaCooperativa, setMinhaCooperativa] = useState<string | null>(null)
  const [comunidades, setComunidades] = useState<Comunidade[]>([])
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [pesquisa, setPesquisa] = useState('')
  const [regiaoAtiva, setRegiaoAtiva] = useState<PontoMapa[] | null>(null)
  const [produtosRelacionados, setProdutosRelacionados] = useState<Produto[]>([])
  const [itensRelacionados, setItensRelacionados] = useState<ItemBiblioteca[]>([])
  const [materiaisRelacionados, setMateriaisRelacionados] = useState<MaterialCircular[]>([])

  const [titulo, setTitulo] = useState('')
  const [categoria, setCategoria] = useState('criancas')
  const [descricao, setDescricao] = useState('')
  const [origem, setOrigem] = useState('')
  const [destino, setDestino] = useState('')
  const [dataViagem, setDataViagem] = useState('')
  const [horaPartida, setHoraPartida] = useState('')
  const [horaChegada, setHoraChegada] = useState('')
  const [lugaresDisponiveis, setLugaresDisponiveis] = useState('')
  const [custoADividir, setCustoADividir] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [erroForm, setErroForm] = useState('')
  const [horasSemana, setHorasSemana] = useState('0')
  const [minutosSemana, setMinutosSemana] = useState('0')
  const [disponibilidadeFlexivel, setDisponibilidadeFlexivel] = useState(false)
  const [slots, setSlots] = useState<SlotsSemana>(slotsSemanaVazios())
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
        .from('boletos_servicos')
        .select('*')
        .eq('ativo', true)
        .order('criado_em', { ascending: false }),
      comunidadeFiltro
    ),
      membrosCoop
    )

    let lista = (data as unknown as ServicoBoleto[]) || []
    const ids = [...new Set(lista.map((s) => s.user_id))]
    if (ids.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', ids)
      const mapa = indexarPorUserId(perfis)
      lista = lista.map((s) => ({ ...s, perfis: mapa.get(s.user_id) }))
    }

    setServicos(lista)

    const { data: categoriasDb } = await supabase
      .from('categorias_servicos')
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

    const { data: itensDb } = await supabase
      .from('biblioteca_itens')
      .select('*')
      .eq('disponivel', true)
      .order('criado_em', { ascending: false })
      .limit(100)
    setItensRelacionados((itensDb as unknown as ItemBiblioteca[]) || [])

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

  async function publicarServico(e: React.FormEvent) {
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

    const { data: servicoCriado, error } = await supabase
      .from('boletos_servicos')
      .insert({
        user_id: userId,
        titulo,
        categoria,
        descricao,
        foto_url: fotosUrls[0] || null,
        fotos_urls: fotosUrls,
        boletos_por_hora: VALOR_FIXO_HORA,
        disponibilidade_horas: disponibilidadeFlexivel ? 0 : parseInt(horasSemana) || 0,
        disponibilidade_minutos: disponibilidadeFlexivel ? 0 : parseInt(minutosSemana) || 0,
        disponibilidade_flexivel: disponibilidadeFlexivel,
        origem: categoria === 'boleias' ? origem.trim() || null : null,
        destino: categoria === 'boleias' ? destino.trim() || null : null,
        data_viagem: categoria === 'boleias' ? dataViagem || null : null,
        hora_partida: categoria === 'boleias' ? horaPartida || null : null,
        hora_chegada: categoria === 'boleias' ? horaChegada || null : null,
        lugares_disponiveis: categoria === 'boleias' && lugaresDisponiveis ? parseInt(lugaresDisponiveis) : null,
        custo_a_dividir: categoria === 'boleias' && custoADividir ? parseFloat(custoADividir) : null,
        visivel_apenas_cooperativa: apenasCooperativa,
        partilha_mundo: partilhaMundo,
        partilha_comunidades: partilhaComunidades,
      })
      .select('*')
      .single()

    if (error || !servicoCriado) {
      setErroForm(t('erro.publicar') + ' ' + (error?.message || ''))
      setAPublicar(false)
      return
    }

    {
      await enviarNotificacaoNovidade({
        categoria: 'novos_servicos',
        excluirUserId: userId,
        tipo: 'novo_servico',
        titulo: 'Novo serviço no Banco de Serviços',
        mensagem: `"${servicoCriado.titulo}" foi acabado de publicar.`,
        link: `/banco-servicos/${servicoCriado.id}`,
      })

      const slotsAtivos = disponibilidadeFlexivel
        ? []
        : Object.entries(slots)
            .filter(([, s]) => s.ativo)
            .map(([dia, s]) => ({
              servico_id: servicoCriado.id,
              dia_semana: parseInt(dia),
              hora_inicio: s.horaInicio,
              hora_fim: s.horaFim,
            }))

      if (slotsAtivos.length > 0) {
        await supabase.from('boletos_disponibilidade').insert(slotsAtivos)
      }

      setTitulo('')
      setDescricao('')
      setOrigem('')
      setDestino('')
      setDataViagem('')
      setHoraPartida('')
      setHoraChegada('')
      setLugaresDisponiveis('')
      setCustoADividir('')
      setFotos([])
      setHorasSemana('0')
      setMinutosSemana('0')
      setDisponibilidadeFlexivel(false)
      setSlots(slotsSemanaVazios())
      setPartilhaMundo(true)
      setPartilhaComunidades([])
      setMostrarForm(false)
      await carregar()
    }
    setAPublicar(false)
  }

  if (loading) return <p>{t('segmao.aCarregar')}</p>

  const servicosFiltrados = servicos
    .filter((s) => s.user_id !== userId)
    .filter((s) => (filtroCategoria ? s.categoria === filtroCategoria : true))
    .filter((s) => !pesquisa.trim() || pesquisaCorresponde(pesquisa, [s.titulo, s.descricao]))

  const temPesquisa = !!pesquisa.trim()
  const produtosParaMostrar = (
    temPesquisa ? produtosRelacionados.filter((p) => pesquisaCorresponde(pesquisa, [p.titulo, p.descricao])) : produtosRelacionados
  ).slice(0, 3)
  const itensParaMostrar = (
    temPesquisa ? itensRelacionados.filter((i) => pesquisaCorresponde(pesquisa, [i.titulo, i.descricao])) : itensRelacionados
  ).slice(0, 3)
  const materiaisParaMostrar = (
    temPesquisa ? materiaisRelacionados.filter((m) => pesquisaCorresponde(pesquisa, [m.titulo, m.descricao])) : materiaisRelacionados
  ).slice(0, 3)

  return (
    <section className="produtos-page">
      <AvisoFiltroComunidade />
      <div className="forum-header" style={{ alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1>{t('banco.titulo')}</h1>
          <p>
            {t('banco.intro', { valor: VALOR_FIXO_HORA })}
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
          {mostrarForm ? t('banco.cancelar') : t('banco.oferecerServico')}
        </button>
        <div className="produtos-botoes-secundarios">
          <Link
            href="/banco-servicos/pedidos"
            className="btn btn-secondary"
            style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
          >
            {t('qp.pedidos')}
          </Link>
          {userId && (
            <Link
              href="/banco-servicos/painel"
              className="btn btn-secondary"
              style={{ background: 'var(--verde-oliva)', color: 'white', borderColor: 'var(--verde-oliva)' }}
            >
              {t('prod.painel')}
            </Link>
          )}
        </div>
      </div>

      {mostrarForm && (
        <form onSubmit={publicarServico} className="form dashboard-novo-produto">
          <label>
            {t('banco.tituloServico')}
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required placeholder={t('ph.exMatematica')} />
          </label>
          <label>
            {t('banco.descricao')}
            <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={t('ph.explicaOferta')} />
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 200px' }}>
              {t('banco.categoria')}
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {categorias.map((c) => (
                  <option key={c.valor} value={c.valor}>{tt(c.nome)}</option>
                ))}
              </select>
            </label>
            <NovaCategoriaGenerica
              tabela="categorias_servicos"
              pequeno
              onCriada={(nova) => setCategorias((prev) => [...prev, nova].sort((a, b) => a.nome.localeCompare(b.nome)))}
            />
          </div>

          {categoria === 'boleias' && (
            <>
              <div className="form-row">
                <label>
                  {t('banco.origem')}
                  <input value={origem} onChange={(e) => setOrigem(e.target.value)} placeholder={t('ph.exBraga')} required />
                </label>
                <label>
                  {t('banco.destino')}
                  <input value={destino} onChange={(e) => setDestino(e.target.value)} placeholder={t('ph.exPorto')} required />
                </label>
              </div>
              <div className="form-row">
                <label>
                  {t('banco.dataViagem')}
                  <input type="date" value={dataViagem} onChange={(e) => setDataViagem(e.target.value)} />
                </label>
                <label>
                  {t('banco.horaPartida')}
                  <input type="time" value={horaPartida} onChange={(e) => setHoraPartida(e.target.value)} />
                </label>
                <label>
                  {t('banco.horaChegada')}
                  <input type="time" value={horaChegada} onChange={(e) => setHoraChegada(e.target.value)} />
                </label>
              </div>
              <small style={{ color: 'var(--texto-suave)', margin: '-0.5rem 0 0' }}>{t('banco.ajudaBoleias')}</small>
              <div className="form-row">
                <label>
                  {t('banco.lugaresDisponiveis')}
                  <input type="number" min="1" step="1" value={lugaresDisponiveis} onChange={(e) => setLugaresDisponiveis(e.target.value)} />
                </label>
                <label>
                  {t('banco.custoADividir')}
                  <input type="number" min="0" step="0.01" value={custoADividir} onChange={(e) => setCustoADividir(e.target.value)} />
                </label>
              </div>
            </>
          )}

          <div className="form-row">
            <label>
              {t('banco.valor')}
              <input value={`${VALOR_FIXO_HORA}` + t('banco.porHoraFixo')} disabled />
            </label>
          </div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', flexDirection: 'row' }}>
            <input
              type="checkbox"
              checked={disponibilidadeFlexivel}
              onChange={(e) => setDisponibilidadeFlexivel(e.target.checked)}
              style={{ width: 'auto', marginTop: '0.2rem' }}
            />
            <span>
              {t('flex.disponibilidadeFlexivel')}
              <br />
              <small style={{ color: 'var(--texto-suave)' }}>{t('flex.disponibilidadeFlexivelDesc')}</small>
            </span>
          </label>
          {!disponibilidadeFlexivel && (
            <div className="form-row">
              <label>
                Disponível por semana (horas)
                <input type="number" min="0" value={horasSemana} onChange={(e) => setHorasSemana(e.target.value)} />
              </label>
              <label>
                Disponível por semana (minutos)
                <input type="number" min="0" max="59" value={minutosSemana} onChange={(e) => setMinutosSemana(e.target.value)} />
              </label>
            </div>
          )}
          <label>
            {t('banco.fotoOpcional')}
            <GestorFotosPublicacao
              fotosExistentes={[]}
              onRemoverExistente={() => {}}
              ficheirosNovos={fotos}
              onChangeFicheirosNovos={setFotos}
              pesquisaWeb={{ termoInicial: titulo }}
            />
          </label>

          {!disponibilidadeFlexivel && <SeletorDisponibilidadeSemanal slots={slots} onChange={setSlots} />}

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
            {aPublicar ? t('banco.aPublicar') : t('banco.publicarServico')}
          </button>
          {erroForm && <p className="form-mensagem form-mensagem--erro">{erroForm}</p>}
        </form>
      )}

      <div className="form" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: '1rem' }}>
        <label style={{ flex: '2 1 260px' }}>
          {t('banco.pesquisar')}
          <input
            type="text"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            placeholder={t('ph.exPesquisaServicos')}
          />
        </label>
        <label style={{ flex: '1 1 200px' }}>
          {t('banco.categoria')}
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
            <option value="">{t('banco.todasCategorias')}</option>
            {categorias.map((c) => (
              <option key={c.valor} value={c.valor}>{tt(c.nome)}</option>
            ))}
          </select>
        </label>
        <FiltroExclusivo />
      </div>

      <FiltroRegiaoGenerico
        itens={servicosFiltrados}
        obterRegiaoDoItem={() => null}
        obterUserIdDoItem={(servico) => servico.user_id}
        onRegiaoAtivaChange={setRegiaoAtiva}
        renderLista={(lista) => (
          <>
            <h2 style={{ marginTop: '1rem' }}>{t('banco.disponiveis')}</h2>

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
                      tabela="pedidos_servicos"
                      categorias={categorias}
                      userId={userId}
                      aberto={mostrarPedido}
                      onFecharForm={() => setMostrarPedido(false)}
                      onPedidoCriado={() => setRefreshPedidos((v) => v + 1)}
                      tipoNotificacao="resposta_pedido_servico"
                      linkNotificacao="/banco-servicos"
                      placeholderTitulo={t('qp.placeholderPedidoServico')}
                      tabelaCategorias="categorias_servicos"
                      onCategoriaCriada={(nova) => setCategorias((prev) => [...prev, nova].sort((a, b) => a.nome.localeCompare(b.nome)))}
                      tituloInicial={pesquisa}
                    />
                  )}
                </div>
              ) : (
                <p className="empty-state">{t('vazio.servicosCategoria')}</p>
              )
            )}

            <div className="produtos-grid">
              {lista.map((servico) => (
                <div key={servico.id} className="produto-card" style={{ position: 'relative' }}>
                  <a href={`/banco-servicos/${servico.id}`} style={{ display: 'block' }}>
                    <div className="produto-imagem">
                      {servico.foto_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                        <img src={servico.foto_url} alt={servico.titulo} />
                      ) : (
                        <div className="produto-imagem-placeholder" aria-hidden="true">
                          {servico.categoria === 'boleias' ? '🚗' : '🕒'}
                        </div>
                      )}
                      <span className="produto-badge">
                        {tt(categorias.find((c) => c.valor === servico.categoria)?.nome || servico.categoria)}
                      </span>
                    </div>
                    <div className="produto-info">
                      <h3>{servico.titulo}</h3>
                      {servico.categoria === 'boleias' && (servico.origem || servico.destino) && (
                        <p className="produto-quantidade">
                          {servico.origem} → {servico.destino}
                        </p>
                      )}
                      {servico.categoria === 'boleias' && (servico.data_viagem || servico.hora_partida || servico.hora_chegada) && (
                        <p className="produto-quantidade">
                          {servico.data_viagem ? formatarData(servico.data_viagem) : ''}
                          {servico.data_viagem && servico.hora_partida ? ' · ' : ''}
                          {servico.hora_partida ? servico.hora_partida.slice(0, 5) : ''}
                          {servico.hora_chegada ? ` → ${servico.hora_chegada.slice(0, 5)}` : ''}
                        </p>
                      )}
                      {servico.categoria === 'boleias' ? (
                        servico.custo_a_dividir != null && (
                          <p className="produto-preco">{t('banco.custoADividirCurto')}: {servico.custo_a_dividir.toFixed(2)}€</p>
                        )
                      ) : (
                        <p className="produto-preco">{servico.boletos_por_hora}β {t('bsd.porHora')}</p>
                      )}
                      <p className="produto-quantidade">
                        Disponibilidade: {servico.disponibilidade_flexivel
                          ? t('flex.label')
                          : `${servico.disponibilidade_horas}h ${servico.disponibilidade_minutos}min / semana`}
                      </p>
                    </div>
                  </a>
                  <p className="produto-local" style={{ padding: '0 1rem 1rem' }}>
                    Por: <a href={`/utilizadores/${servico.user_id}`}>{servico.perfis?.nome_exibicao || 'Utilizador'}</a>
                  </p>
                  {servico.perfis?.cooperativa_nome && servico.perfis?.cooperativa_confirmada && (
                    <p style={{ padding: '0 1rem 1rem', margin: 0, fontSize: '0.8rem', color: 'var(--verde-oliva)' }}>
                      {t('coop.rotulo')}: {servico.perfis.cooperativa_nome}
                    </p>
                  )}
                  {userId === servico.user_id && (
                    <a
                      href={`/banco-servicos/${servico.id}/editar`}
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
        tabela="pedidos_servicos"
        categorias={categorias}
        userId={userId}
        aberto={mostrarPedido}
        onFecharForm={() => setMostrarPedido(false)}
        tipoNotificacao="resposta_pedido_servico"
        linkNotificacao="/banco-servicos"
        placeholderTitulo={t('qp.placeholderPedidoServico')}
        textoBotaoResponder={t('qp.possoAjudar')}
        formularioOferta="servico"
        pesquisa={pesquisa}
        regiaoAtiva={regiaoAtiva}
        limite={3}
        linkVerMais="/banco-servicos/pedidos"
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
