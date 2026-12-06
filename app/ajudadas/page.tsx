'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import type { Comunidade, PontoMapa, ProjetoJeira } from '@/lib/supabase'
import { listarMinhasComunidades } from '@/lib/comunidades'
import { membrosDaCooperativa } from '@/lib/comunidadeFiltro'
import AvisoFiltroComunidade from '@/components/AvisoFiltroComunidade'
import FiltroExclusivo from '@/components/FiltroExclusivo'
import SelecionarPontoMapa from '@/components/SelecionarPontoMapa'
import SeletorPartilhaComunidade from '@/components/SeletorPartilhaComunidade'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import FiltroRegiaoGenerico from '@/components/FiltroRegiaoGenerico'
import {
  ESTADOS_JEIRA,
  RAMOS_JEIRA,
  criarProjetoJeira,
  intervaloDatas,
  listarProjetosJeira,
  nomeDoEstado,
  nomeDoRamo,
} from '@/lib/jeira'
import Link from 'next/link'

export default function JeiraPage() {
  const { t } = useLocale()
  return (
    <Suspense fallback={<p>{t('segmao.aCarregar')}</p>}>
      <JeiraConteudo />
    </Suspense>
  )
}

function JeiraConteudo() {
  const router = useRouter()
  const { t } = useLocale()
  const searchParams = useSearchParams()
  const comunidadeParam = searchParams.get('comunidade')
  const cooperativaParam = searchParams.get('cooperativa')
  const ramoParam = searchParams.get('ramo')

  const [userId, setUserId] = useState<string | null>(null)
  const [comunidades, setComunidades] = useState<Comunidade[]>([])
  const [projetos, setProjetos] = useState<ProjetoJeira[]>([])
  const [loading, setLoading] = useState(true)
  const [filtroRamo, setFiltroRamo] = useState(ramoParam || '')
  const [pesquisa, setPesquisa] = useState('')
  const [periodoDe, setPeriodoDe] = useState('')
  const [periodoAte, setPeriodoAte] = useState('')
  // Vindo do calendário (?novo=1&prazo=AAAA-MM-DD): abre logo o formulário com essa data.
  const prazoParam = searchParams.get('prazo')
  const [mostrarForm, setMostrarForm] = useState(searchParams.get('novo') === '1')

  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [ramo, setRamo] = useState<string>(RAMOS_JEIRA[0].valor)
  const [vagas, setVagas] = useState('1')
  const [prazo, setPrazo] = useState(prazoParam && /^\d{4}-\d{2}-\d{2}$/.test(prazoParam) ? prazoParam : '')
  const [dataFim, setDataFim] = useState('')
  const [horaInicio, setHoraInicio] = useState('')
  const [horaFim, setHoraFim] = useState('')
  const [localizacao, setLocalizacao] = useState('')
  const [ponto, setPonto] = useState<PontoMapa | null>(null)
  const [estado, setEstado] = useState<string>(ESTADOS_JEIRA[0].valor)
  const [fotos, setFotos] = useState<File[]>([])
  const [partilhaMundo, setPartilhaMundo] = useState(true)
  const [partilhaComunidades, setPartilhaComunidades] = useState<string[]>([])
  const [minhaCooperativa, setMinhaCooperativa] = useState<string | null>(null)
  const [partilhaCooperativa, setPartilhaCooperativa] = useState(false)
  const [erroForm, setErroForm] = useState('')
  const [aPublicar, setAPublicar] = useState(false)

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (userData.user) {
      setUserId(userData.user.id)
      setComunidades(await listarMinhasComunidades(supabase, userData.user.id))

      const { data: perfil } = await supabase
        .from('perfis')
        .select('cooperativa_nome, cooperativa_confirmada')
        .eq('user_id', userData.user.id)
        .maybeSingle()
      if (perfil?.cooperativa_nome && perfil?.cooperativa_confirmada) {
        setMinhaCooperativa(perfil.cooperativa_nome)
      }
    }

    const lista = await listarProjetosJeira(supabase, {
      ramo: filtroRamo || undefined,
      comunidadeId: comunidadeParam || undefined,
      cooperativaMembros: cooperativaParam ? await membrosDaCooperativa(supabase, cooperativaParam) : undefined,
      apenasAtivos: !comunidadeParam && !cooperativaParam,
    })
    setProjetos(lista)
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega dados; o setState só corre depois dos await
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroRamo, comunidadeParam, cooperativaParam])

  async function publicar(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) {
      router.push('/login')
      return
    }
    if (dataFim && prazo && dataFim < prazo) {
      setErroForm(t('jeira.erroDataFim'))
      return
    }
    if (horaInicio && horaFim && (!dataFim || dataFim === prazo) && horaFim <= horaInicio) {
      setErroForm(t('jeira.erroHoraFim'))
      return
    }
    if (!partilhaMundo && partilhaComunidades.length === 0 && !partilhaCooperativa) {
      setErroForm(t('jeira.erroVisibilidade'))
      return
    }

    setAPublicar(true)
    setErroForm('')

    let fotosUrls: string[] = []
    if (fotos.length > 0) {
      const envio = await enviarFotosPublicacao(fotos, userId)
      if ('erro' in envio) {
        setErroForm(envio.erro)
        setAPublicar(false)
        return
      }
      fotosUrls = envio.urls
    }

    const supabase = createClient()
    const resultado = await criarProjetoJeira(supabase, userId, {
      titulo,
      descricao,
      ramo,
      vagas: parseInt(vagas) || 1,
      prazo: prazo || null,
      dataFim: dataFim || null,
      horaInicio: horaInicio || null,
      horaFim: horaFim || null,
      localizacao,
      ponto,
      partilhaMundo,
      partilhaComunidades,
      partilhaCooperativa,
      fotosUrls,
    })

    if (resultado.erro) {
      setErroForm(resultado.erro)
      setAPublicar(false)
      return
    }

    setTitulo('')
    setDescricao('')
    setRamo(RAMOS_JEIRA[0].valor)
    setVagas('1')
    setPrazo('')
    setDataFim('')
    setHoraInicio('')
    setHoraFim('')
    setLocalizacao('')
    setPonto(null)
    setEstado(ESTADOS_JEIRA[0].valor)
    setFotos([])
    setPartilhaMundo(true)
    setPartilhaComunidades([])
    setPartilhaCooperativa(false)
    setMostrarForm(false)
    setAPublicar(false)
    await carregar()
  }

  if (loading) return <p>{t('jeira.aCarregar')}</p>

  const comunidadeAtiva = comunidadeParam ? comunidades.find((c) => c.id === comunidadeParam) : null

  const projetosFiltrados = projetos
    .filter((p) => {
      if (!pesquisa.trim()) return true
      const termo = pesquisa.trim().toLowerCase()
      return p.titulo.toLowerCase().includes(termo) || (p.descricao || '').toLowerCase().includes(termo)
    })
    .filter((p) => {
      if (!periodoDe && !periodoAte) return true
      if (!p.prazo) return false
      if (periodoDe && p.prazo < periodoDe) return false
      if (periodoAte && p.prazo > periodoAte) return false
      return true
    })

  return (
    <section className="produtos-page">
      {cooperativaParam && <AvisoFiltroComunidade />}
      <div className="forum-header">
        <div>
          <h1>{t('jeira.titulo')}</h1>
          <p>{t('jeira.subtitulo')}</p>
          {comunidadeAtiva && (
            <p style={{ fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
              {t('jeira.historialDe')} <strong>{comunidadeAtiva.nome}</strong>
              {filtroRamo && <> — {nomeDoRamo(filtroRamo, t)}</>}
              {' · '}<Link href="/ajudadas">{t('jeira.limparFiltro')}</Link>
            </p>
          )}
        </div>
      </div>

      <div className="produtos-botoes-topo produtos-botoes-topo--lado-a-lado">
        <button className="btn btn-primary" onClick={() => setMostrarForm(!mostrarForm)}>
          {mostrarForm ? t('jeira.cancelar') : t('jeira.criarProjeto')}
        </button>
        {userId && (
          <Link
            href="/ajudadas/meus-projetos"
            className="btn btn-secondary"
            style={{ background: 'var(--verde-oliva)', color: 'white', borderColor: 'var(--verde-oliva)' }}
          >
            {t('jeira.calendarioPessoal')}
          </Link>
        )}
      </div>

      {mostrarForm && (
        <form onSubmit={publicar} className="form" style={{ background: 'white', padding: '1.5rem', borderRadius: '6px', border: '1px solid var(--borda)', margin: '1.5rem 0' }}>
          <label>
            {t('jeira.tituloProjeto')}
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
          </label>
          <label>
            {t('jeira.descricao')}
            <textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </label>
          <label>
            {t('jeira.fotosOpcional')}
            <GestorFotosPublicacao
              fotosExistentes={[]}
              onRemoverExistente={() => {}}
              ficheirosNovos={fotos}
              onChangeFicheirosNovos={setFotos}
              pesquisaWeb={{ termoInicial: titulo }}
            />
          </label>
          <div className="form-row">
            <label>
              {t('jeira.ramo')}
              <select value={ramo} onChange={(e) => setRamo(e.target.value)}>
                {RAMOS_JEIRA.map((r) => (
                  <option key={r.valor} value={r.valor}>{r.emoji} {nomeDoRamo(r.valor, t)}</option>
                ))}
              </select>
            </label>
            <label>
              {t('jeira.vagasLabel')}
              <input type="number" min="1" placeholder="1" value={vagas} onChange={(e) => setVagas(e.target.value)} />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('jeira.prazo')}
              <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
            </label>
            <label>
              {t('jeira.dataAte')}
              <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} min={prazo || undefined} disabled={!prazo} />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('jeira.horaInicio')}
              <input type="time" value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} disabled={!prazo} />
            </label>
            <label>
              {t('jeira.horaFim')}
              <input type="time" value={horaFim} onChange={(e) => setHoraFim(e.target.value)} disabled={!prazo || !horaInicio} />
            </label>
          </div>
          <label>
            {t('jeira.localizacao')}
            <SelecionarPontoMapa
              valorInicial={ponto}
              onChange={setPonto}
              localidade={localizacao}
              onLocalidadeChange={setLocalizacao}
            />
          </label>
          <div className="form-row">
            <label>
              {t('jeira.estado')}
              <select value={estado} onChange={(e) => setEstado(e.target.value)}>
                {ESTADOS_JEIRA.map((es) => (
                  <option key={es.valor} value={es.valor}>{nomeDoEstado(es.valor, t)}</option>
                ))}
              </select>
            </label>
          </div>
          <SeletorPartilhaComunidade
            comunidades={comunidades}
            partilhaMundo={partilhaMundo}
            onChangePartilhaMundo={setPartilhaMundo}
            partilhaComunidades={partilhaComunidades}
            onChangePartilhaComunidades={setPartilhaComunidades}
            nomeCooperativa={minhaCooperativa}
            partilhaCooperativa={partilhaCooperativa}
            onChangePartilhaCooperativa={setPartilhaCooperativa}
          />
          <button type="submit" className="btn btn-primary" disabled={aPublicar}>
            {aPublicar ? t('jeira.aPublicar') : t('jeira.publicar')}
          </button>
          {erroForm && <p className="form-mensagem form-mensagem--erro">{erroForm}</p>}
        </form>
      )}

      <div className="form" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: '1rem' }}>
        <label style={{ flex: '2 1 260px' }}>
          {t('jeira.pesquisar')}
          <input
            type="text"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            placeholder={t('jeira.pesquisarPlaceholder')}
          />
        </label>
        <label style={{ flex: '1 1 200px' }}>
          {t('jeira.ramo')}
          <select value={filtroRamo} onChange={(e) => setFiltroRamo(e.target.value)}>
            <option value="">{t('jeira.todosRamos')}</option>
            {RAMOS_JEIRA.map((r) => (
              <option key={r.valor} value={r.valor}>{r.emoji} {nomeDoRamo(r.valor, t)}</option>
            ))}
          </select>
        </label>
        <FiltroExclusivo />
        <div style={{ display: 'flex', gap: '0.75rem', flex: '2 1 340px' }}>
          <label style={{ flex: 1 }}>
            {t('jeira.periodoDe')}
            <input type="date" value={periodoDe} onChange={(e) => setPeriodoDe(e.target.value)} />
          </label>
          <label style={{ flex: 1 }}>
            {t('jeira.periodoAte')}
            <input type="date" value={periodoAte} onChange={(e) => setPeriodoAte(e.target.value)} />
          </label>
        </div>
      </div>

      <FiltroRegiaoGenerico
        itens={projetosFiltrados}
        obterRegiaoDoItem={(p) => p.regiao}
        obterUserIdDoItem={(p) => p.criado_por}
        renderLista={(lista) =>
          lista.length === 0 ? (
            <p className="empty-state">{t('jeira.semProjetos')}</p>
          ) : (
            <div className="produtos-grid">
              {lista.map((p) => (
                <a key={p.id} href={`/ajudadas/${p.id}`} className="produto-card" style={{ display: 'block' }}>
                  <div className="produto-imagem">
                    {p.fotos_urls?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                      <img src={p.fotos_urls[0]} alt={p.titulo} />
                    ) : (
                      <div className="produto-imagem-placeholder" aria-hidden="true">🤝</div>
                    )}
                    <span className="produto-badge">{nomeDoRamo(p.ramo, t)}</span>
                  </div>
                  <div className="produto-info">
                    <h3>{p.titulo}</h3>
                    <p className="produto-quantidade">{t('jeira.vagas')}: {p.vagas}</p>
                    <p className="produto-local">{nomeDoEstado(p.estado, t)}</p>
                    {p.prazo && <p className="produto-local">{t('jeira.prazo')}: {intervaloDatas(p.prazo, p.data_fim, p.hora_inicio, p.hora_fim)}</p>}
                    {p.localizacao && <p className="produto-local">📍 {p.localizacao}</p>}
                  </div>
                </a>
              ))}
            </div>
          )
        }
      />
    </section>
  )
}
