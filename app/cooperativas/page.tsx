'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { RAMOS_COOPERATIVA } from '@/lib/ramosCooperativa'
import MapaCooperativas from '@/components/MapaCooperativas'
import EditarCooperativaAdmin from '@/components/EditarCooperativaAdmin'
import { mensagemDeErro } from '@/lib/erros'

type CooperativaDiretorio = {
  id: string
  nome: string
  localidade: string | null
  ramos: string[] | null
  ponto: { lat: number; lng: number } | null
  foto_url: string | null
  descricao: string | null
  email_publico: string | null
  site: string | null
  telefone: string | null
}
type ResultadoLogo = { id: string; nome: string; estado: string; fonte?: string }

// Ignora maiúsculas e acentos ao comparar textos.
const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// Diretório público de todas as cooperativas registadas na app: mostra só o
// nome, a localização e os ramos. O resto da informação está no perfil de
// cada cooperativa (/cooperativas/[id]).
export default function DiretorioCooperativasPage() {
  const { t } = useLocale()
  const [cooperativas, setCooperativas] = useState<CooperativaDiretorio[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState(false)
  const [pesquisa, setPesquisa] = useState('')
  const [filtroLocalizacao, setFiltroLocalizacao] = useState('')
  const [filtroRamo, setFiltroRamo] = useState('')

  const [ehAdmin, setEhAdmin] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [aProcessar, setAProcessar] = useState<string | null>(null)
  const [erroAdmin, setErroAdmin] = useState('')
  const [aRecolherLogos, setARecolherLogos] = useState(false)
  const [substituirLogos, setSubstituirLogos] = useState(false)
  const [resultadosLogos, setResultadosLogos] = useState<ResultadoLogo[] | null>(null)

  async function carregar() {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('cooperativas')
      .select('id, nome, localidade, ramos, ponto, foto_url, descricao, email_publico, site, telefone')
      .order('nome', { ascending: true })

    if (error) setErro(true)
    else setCooperativas((data || []) as CooperativaDiretorio[])
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    fetch('/api/admin/sou-admin')
      .then((r) => r.json())
      .then((d) => setEhAdmin(d.admin === true))
      .catch(() => setEhAdmin(false))
  }, [])

  async function eliminar(c: CooperativaDiretorio) {
    const { count } = await createClient().from('cooperativa_membros').select('user_id', { count: 'exact', head: true }).eq('cooperativa_id', c.id)
    if (!window.confirm(t('admincoop.confirmarEliminar', { nome: c.nome, n: count ?? 0 }))) return
    setAProcessar(c.id)
    setErroAdmin('')
    try {
      const resposta = await fetch('/api/admin/eliminar-cooperativa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) setErroAdmin(dados.error || 'Erro.')
      else await carregar()
    } catch (e) {
      setErroAdmin(mensagemDeErro(e, 'Erro.'))
    } finally {
      setAProcessar(null)
    }
  }

  async function recolherLogos() {
    if (substituirLogos && !window.confirm(t('admincoop.confirmarSubstituirLogos'))) return
    setARecolherLogos(true)
    setErroAdmin('')
    setResultadosLogos(null)
    try {
      // O servidor trabalha dentro de um orçamento de tempo; se não chegar para todas as
      // cooperativas devolve "proximo" e continua-se a partir daí, mostrando o progresso.
      let apartirDe = 0
      let acumulados: ResultadoLogo[] = []
      while (true) {
        const resposta = await fetch('/api/admin/recolher-logos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ substituir: substituirLogos, apartirDe }),
        })
        const dados = await resposta.json()
        if (!resposta.ok) {
          setErroAdmin(dados.error || 'Erro.')
          break
        }
        acumulados = [...acumulados, ...(dados.resultados || [])]
        setResultadosLogos(acumulados)
        // Só continua se o servidor avançou: nunca fica num ciclo sem fim.
        if (!dados.parcial || typeof dados.proximo !== 'number' || dados.proximo <= apartirDe) break
        apartirDe = dados.proximo
      }
      await carregar()
    } catch (e) {
      setErroAdmin(mensagemDeErro(e, 'Erro.'))
    } finally {
      setARecolherLogos(false)
    }
  }

  // Só oferece, no filtro, os ramos que alguma cooperativa tem.
  const ramosDisponiveis = useMemo(() => {
    const usados = new Set(cooperativas.flatMap((c) => c.ramos || []))
    return RAMOS_COOPERATIVA.filter((r) => usados.has(r))
  }, [cooperativas])

  const filtradas = useMemo(() => {
    const termoNome = normalizar(pesquisa)
    const termoLocal = normalizar(filtroLocalizacao)
    return cooperativas.filter(
      (c) =>
        (!termoNome || normalizar(c.nome).includes(termoNome)) &&
        (!termoLocal || normalizar(c.localidade || '').includes(termoLocal)) &&
        (!filtroRamo || (c.ramos || []).includes(filtroRamo))
    )
  }, [cooperativas, pesquisa, filtroLocalizacao, filtroRamo])

  const haFiltros = !!(pesquisa || filtroLocalizacao || filtroRamo)

  function limparFiltros() {
    setPesquisa('')
    setFiltroLocalizacao('')
    setFiltroRamo('')
  }

  if (loading) return <p>{t('coop.aCarregar')}</p>

  return (
    <section className="form-page">
      <h1>{t('dir.titulo')}</h1>
      <p style={{ color: 'var(--texto-suave)' }}>{t('dir.descricao')}</p>

      {erro && <p className="form-mensagem">{t('dir.erro')}</p>}

      {ehAdmin && (
        <div style={{ margin: '0.5rem 0 1rem' }}>
          {erroAdmin && <p className="form-mensagem form-mensagem--erro">{erroAdmin}</p>}
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={recolherLogos} disabled={aRecolherLogos}>
              {aRecolherLogos ? t('admincoop.aRecolherLogos') : t('admincoop.recolherLogos')}
            </button>
            <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', fontSize: '0.9rem' }}>
              <input type="checkbox" checked={substituirLogos} onChange={(e) => setSubstituirLogos(e.target.checked)} />
              {t('admincoop.substituirLogos')}
            </label>
          </div>
          {resultadosLogos && (
            <ul style={{ fontSize: '0.85rem', margin: '0.75rem 0 0', paddingLeft: '1.2rem' }}>
              {resultadosLogos.map((r) => (
                <li key={r.id}>
                  <strong>{r.nome}</strong>: {t(`admincoop.logo.${r.estado}`)}
                  {r.estado === 'erro' && r.fonte ? ` (${r.fonte})` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!erro && cooperativas.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', margin: '0.5rem 0 1rem' }}>
          <input
            type="search"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            placeholder={t('dir.pesquisar')}
            aria-label={t('dir.pesquisar')}
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
            <input
              type="search"
              value={filtroLocalizacao}
              onChange={(e) => setFiltroLocalizacao(e.target.value)}
              placeholder={t('dir.filtroLocalizacao')}
              aria-label={t('dir.filtroLocalizacao')}
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
            <select
              value={filtroRamo}
              onChange={(e) => setFiltroRamo(e.target.value)}
              aria-label={t('dir.filtroRamo')}
              style={{ width: '100%', boxSizing: 'border-box' }}
            >
              <option value="">{t('dir.todosRamos')}</option>
              {ramosDisponiveis.map((r) => (
                <option key={r} value={r}>
                  {t(`ramo.${r}`)}
                </option>
              ))}
            </select>
          </div>
          {haFiltros && (
            <button type="button" className="btn btn-secondary" onClick={limparFiltros} style={{ alignSelf: 'flex-start' }}>
              {t('dir.limparFiltros')}
            </button>
          )}
        </div>
      )}

      {!erro && cooperativas.length === 0 && <p className="empty-state">{t('dir.vazio')}</p>}
      {!erro && cooperativas.length > 0 && filtradas.length === 0 && (
        <p className="empty-state">{t('dir.semResultados')}</p>
      )}

      {!erro && filtradas.length > 0 && <MapaCooperativas cooperativas={filtradas} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', margin: '1rem 0' }}>
        {filtradas.map((c) => (
          <div key={c.id}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'stretch' }}>
              <a
                href={`/cooperativas/${c.id}`}
                className="btn btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textAlign: 'left', flex: 1, minWidth: 0 }}
              >
                {c.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- remote logo, host not configured for next/image
                  <img
                    src={c.foto_url}
                    alt=""
                    loading="lazy"
                    style={{ width: 48, height: 48, flexShrink: 0, objectFit: 'contain', background: '#fff', borderRadius: 8 }}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      background: 'var(--creme-escuro)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {c.nome ? c.nome[0].toUpperCase() : '?'}
                  </span>
                )}
                <span style={{ minWidth: 0 }}>
                  <strong>{c.nome}</strong>
                  {c.localidade && <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'normal' }}>📍 {c.localidade}</span>}
                  {c.ramos && c.ramos.length > 0 && (
                    <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'normal' }}>
                      {c.ramos.map((r) => t(`ramo.${r}`)).join(' · ')}
                    </span>
                  )}
                </span>
              </a>
              {ehAdmin && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setEditandoId(editandoId === c.id ? null : c.id)}
                    disabled={aProcessar !== null}
                  >
                    {t('admincoop.editar')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }}
                    onClick={() => eliminar(c)}
                    disabled={aProcessar !== null}
                  >
                    {aProcessar === c.id ? t('admincoop.aProcessar') : t('admincoop.eliminar')}
                  </button>
                </div>
              )}
            </div>
            {ehAdmin && editandoId === c.id && (
              <EditarCooperativaAdmin
                cooperativa={c}
                onCancelar={() => setEditandoId(null)}
                onGuardado={async () => {
                  setEditandoId(null)
                  await carregar()
                }}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
