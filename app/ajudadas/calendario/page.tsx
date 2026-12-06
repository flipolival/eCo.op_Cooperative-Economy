'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import type { ProjetoJeira } from '@/lib/supabase'
import { listarMinhasCandidaturasJeira } from '@/lib/jeira'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

const DIAS_SEMANA_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const DIAS_SEMANA_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function paraISOLocal(data: Date): string {
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

export default function CalendarioAjudadasPage() {
  const router = useRouter()
  const { t, idioma } = useLocale()
  const [userId, setUserId] = useState<string | null>(null)
  const [eventos, setEventos] = useState<ProjetoJeira[]>([])
  const [loading, setLoading] = useState(true)
  const [mesRef, setMesRef] = useState(() => {
    const hoje = new Date()
    return new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  })

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        router.push('/login')
        return
      }
      setUserId(userData.user.id)

      const { data } = await supabase
        .from('jeira_projetos')
        .select('*')
        .eq('criado_por', userData.user.id)
      const projetosCriados = (data as ProjetoJeira[]) || []

      const candidaturas = await listarMinhasCandidaturasJeira(supabase, userData.user.id)

      const mapa = new Map<string, ProjetoJeira>()
      for (const p of projetosCriados) mapa.set(p.id, p)
      for (const c of candidaturas) if (c.jeira_projetos) mapa.set(c.jeira_projetos.id, c.jeira_projetos)

      setEventos([...mapa.values()])
      setLoading(false)
    }
    carregar()
  }, [router])

  if (loading) return <p>{t('jeira.aCarregar')}</p>

  const diasSemana = idioma === 'en' ? DIAS_SEMANA_EN : DIAS_SEMANA_PT

  const ano = mesRef.getFullYear()
  const mes = mesRef.getMonth()
  const primeiroDiaSemana = new Date(ano, mes, 1).getDay()
  const diasNoMes = new Date(ano, mes + 1, 0).getDate()
  const totalCelulas = Math.ceil((primeiroDiaSemana + diasNoMes) / 7) * 7

  const hojeISO = paraISOLocal(new Date())
  const nomeMes = mesRef.toLocaleDateString(idioma === 'en' ? 'en-US' : 'pt-PT', { month: 'long', year: 'numeric' })

  const eventosComData = eventos.filter((e) => e.prazo)
  const eventosSemData = eventos.filter((e) => !e.prazo)

  return (
    <section className="produtos-page">
      <div className="forum-header">
        <div>
          <h1>{t('jeira.calendario.tituloPagina')}</h1>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', margin: '1rem 0' }}>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setMesRef(new Date(ano, mes - 1, 1))}>
            {t('jeira.calendario.mesAnterior')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setMesRef(new Date(ano, mes + 1, 1))}>
            {t('jeira.calendario.mesSeguinte')}
          </button>
        </div>
        <span style={{ fontWeight: 700, textTransform: 'capitalize' }}>{nomeMes}</span>
      </div>

      <div className="calendario-grelha">
        {diasSemana.map((d) => (
          <div key={d} className="calendario-cabecalho-dia">{d}</div>
        ))}
        {Array.from({ length: totalCelulas }, (_, i) => {
          const data = new Date(ano, mes, 1 - primeiroDiaSemana + i)
          const dataISO = paraISOLocal(data)
          const foraDoMes = data.getMonth() !== mes
          const eventosDoDia = eventosComData.filter((e) => {
            const fim = e.data_fim || e.prazo!
            return dataISO >= e.prazo! && dataISO <= fim
          })

          return (
            // Carregar no dia (fora dos eventos) abre o formulário de nova ajudada com essa data.
            <div
              key={dataISO}
              className={`calendario-dia${foraDoMes ? ' calendario-dia--fora-do-mes' : ''}`}
              style={{ cursor: 'pointer' }}
              title={t('jeira.calendario.criarNesteDia')}
              onClick={() => { router.push(`/ajudadas?novo=1&prazo=${dataISO}`) }}
            >
              <a
                href={`/ajudadas?novo=1&prazo=${dataISO}`}
                className="calendario-dia-numero"
                aria-label={`${t('jeira.calendario.criarNesteDia')}: ${data.toLocaleDateString(idioma === 'en' ? 'en-US' : 'pt-PT')}`}
                style={{ textDecoration: 'none', ...(dataISO === hojeISO ? { color: 'var(--terra)' } : {}) }}
                onClick={(ev) => ev.stopPropagation()}
              >
                {data.getDate()}
              </a>
              {eventosDoDia.map((e) => (
                <a key={e.id} href={`/ajudadas/${e.id}`} className="calendario-evento" title={e.titulo} onClick={(ev) => ev.stopPropagation()}>
                  {e.hora_inicio && dataISO === e.prazo ? `${e.hora_inicio.slice(0, 5)} ` : ''}{e.titulo}
                </a>
              ))}
            </div>
          )
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '1rem 0' }}>
        <Link
          href="/ajudadas/meus-projetos"
          className="btn btn-secondary"
          style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
        >
          {t('jeira.calendarioPessoal')}
        </Link>
      </div>

      {eventosSemData.length > 0 && (
        <div className="produtor-box" style={{ margin: '2rem 0 0' }}>
          <h2>{t('jeira.calendario.semData')}</h2>
          <ul className="dashboard-produtos-lista">
            {eventosSemData.map((e) => (
              <li key={e.id}>
                <div><strong>{e.titulo}</strong></div>
                <a href={`/ajudadas/${e.id}`} className="btn btn-secondary">{t('jeira.verProjeto')}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
