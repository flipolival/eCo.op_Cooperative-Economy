'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import { useLocale } from '@/lib/i18n'
import type { PontoMapa } from '@/lib/supabase'
import {
  ESTADOS_JEIRA,
  RAMOS_JEIRA,
  nomeDoEstado,
  nomeDoRamo,
  atualizarProjetoJeira,
  eliminarProjetoJeira,
  obterProjetoJeira,
} from '@/lib/jeira'
import SelecionarPontoMapa from '@/components/SelecionarPontoMapa'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'

export default function EditarProjetoJeiraPage() {
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const router = useRouter()

  const [userId, setUserId] = useState<string | null>(null)
  const [podeEditar, setPodeEditar] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')

  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [ramo, setRamo] = useState<string>(RAMOS_JEIRA[0].valor)
  const [vagas, setVagas] = useState('1')
  const [prazo, setPrazo] = useState('')
  const [dataFim, setDataFim] = useState('')
  const [horaInicio, setHoraInicio] = useState('')
  const [horaFim, setHoraFim] = useState('')
  const [localizacao, setLocalizacao] = useState('')
  const [ponto, setPonto] = useState<PontoMapa | null>(null)
  const [estado, setEstado] = useState<string>(ESTADOS_JEIRA[0].valor)
  const [fotosExistentes, setFotosExistentes] = useState<string[]>([])
  const [fotosIniciais, setFotosIniciais] = useState<string[]>([])
  const [fotosNovas, setFotosNovas] = useState<File[]>([])
  const [aGuardar, setAGuardar] = useState(false)

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      router.push('/login')
      return
    }
    setUserId(userData.user.id)

    const projeto = await obterProjetoJeira(supabase, params.id)
    if (!projeto || projeto.criado_por !== userData.user.id) {
      setPodeEditar(false)
      setLoading(false)
      return
    }
    setPodeEditar(true)
    setTitulo(projeto.titulo)
    setDescricao(projeto.descricao || '')
    setRamo(projeto.ramo)
    setVagas(String(projeto.vagas))
    setPrazo(projeto.prazo || '')
    setDataFim(projeto.data_fim || '')
    setHoraInicio((projeto.hora_inicio || '').slice(0, 5))
    setHoraFim((projeto.hora_fim || '').slice(0, 5))
    setLocalizacao(projeto.localizacao || '')
    setPonto(projeto.regiao?.[0] || null)
    setEstado(projeto.estado)
    const fotosGuardadas = projeto.fotos_urls ?? []
    setFotosExistentes(fotosGuardadas)
    setFotosIniciais(fotosGuardadas)

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega dados; o setState só corre depois dos await
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')

    if (dataFim && prazo && dataFim < prazo) {
      setErro(t('jeira.erroDataFim'))
      return
    }
    if (horaInicio && horaFim && (!dataFim || dataFim === prazo) && horaFim <= horaInicio) {
      setErro(t('jeira.erroHoraFim'))
      return
    }

    setAGuardar(true)

    // Só mexe nas fotos se houve alterações (novas ou removidas).
    let fotosUrls: string[] | undefined
    if (fotosNovas.length > 0 || fotosExistentes.length !== fotosIniciais.length) {
      fotosUrls = fotosExistentes
      if (fotosNovas.length > 0 && userId) {
        const envio = await enviarFotosPublicacao(fotosNovas, userId)
        if ('erro' in envio) {
          setErro(envio.erro)
          setAGuardar(false)
          return
        }
        fotosUrls = [...fotosExistentes, ...envio.urls]
      }
    }

    const supabase = createClient()
    const resultado = await atualizarProjetoJeira(supabase, params.id, {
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
      estado,
      fotosUrls,
    })

    if (resultado.erro) {
      setErro(resultado.erro)
    } else if (fotosUrls) {
      await removerFicheirosPorUrl(supabase, fotosIniciais, fotosUrls)
      setFotosExistentes(fotosUrls)
      setFotosIniciais(fotosUrls)
      setFotosNovas([])
    }
    setAGuardar(false)
  }

  async function eliminarProjeto() {
    if (!window.confirm(t('jeira.confirmarEliminar'))) return
    const supabase = createClient()
    const resultado = await eliminarProjetoJeira(supabase, params.id)
    if (!resultado.erro) await removerFicheirosPorUrl(supabase, fotosIniciais)
    router.push('/ajudadas')
  }

  if (loading) return <p>{t('jeira.aCarregar')}</p>
  if (!podeEditar) return <p>{t('jeira.semAcesso')}</p>

  return (
    <section className="form-page">
      <h1>{t('jeira.editarAnuncio')}{titulo ? ` — ${titulo}` : ''}</h1>

      <form onSubmit={guardar} className="form">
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
            fotosExistentes={fotosExistentes}
            onRemoverExistente={(url) => setFotosExistentes((fs) => fs.filter((f) => f !== url))}
            ficheirosNovos={fotosNovas}
            onChangeFicheirosNovos={setFotosNovas}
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
        <div className="botoes-acao-grupo botoes-acao-grupo--esquerda">
          <button type="submit" className="btn btn-primary" disabled={aGuardar}>
            {aGuardar ? t('jeira.aGuardar') : t('jeira.guardarAlteracoes')}
          </button>
          <button type="button" className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={eliminarProjeto}>
            {t('jeira.eliminarProjeto')}
          </button>
        </div>
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      </form>

      <a href={`/ajudadas/${params.id}`} className="btn btn-secondary" style={{ marginTop: '1.5rem' }}>{t('jeira.verProjeto')}</a>
    </section>
  )
}
