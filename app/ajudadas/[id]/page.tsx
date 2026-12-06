'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import type { CandidaturaJeira, ProjetoJeira, TarefaJeira } from '@/lib/supabase'
import {
  atualizarEstadoCandidaturaJeira,
  candidatarJeira,
  intervaloDatas,
  listarCandidaturasJeira,
  listarTarefasJeira,
  nomeDoEstado,
  nomeDoRamo,
  obterProjetoJeira,
} from '@/lib/jeira'
import BotaoPartilhar from '@/components/BotaoPartilhar'
import GaleriaFotosProduto from '@/components/GaleriaFotosProduto'
import FotosAnuncioAdmin from '@/components/FotosAnuncioAdmin'

export default function ProjetoJeiraDetalhePage() {
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const [userId, setUserId] = useState<string | null>(null)
  const [projeto, setProjeto] = useState<ProjetoJeira | null>(null)
  const [tarefas, setTarefas] = useState<TarefaJeira[]>([])
  const [candidaturas, setCandidaturas] = useState<CandidaturaJeira[]>([])
  const [jaCandidatado, setJaCandidatado] = useState(false)
  const [loading, setLoading] = useState(true)

  const [mensagem, setMensagem] = useState('')
  const [nomeConvidado, setNomeConvidado] = useState('')
  const [emailConvidado, setEmailConvidado] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')

  const [emailConviteCalendario, setEmailConviteCalendario] = useState('')
  const [aEnviarConviteCalendario, setAEnviarConviteCalendario] = useState(false)
  const [conviteCalendarioEnviado, setConviteCalendarioEnviado] = useState(false)
  const [erroConviteCalendario, setErroConviteCalendario] = useState('')

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (userData.user) setUserId(userData.user.id)

      const dadosProjeto = await obterProjetoJeira(supabase, params.id)
      setProjeto(dadosProjeto)

      if (dadosProjeto) {
        setTarefas(await listarTarefasJeira(supabase, params.id))

        // Só o criador vê (e gere) os voluntários.
        if (userData.user && dadosProjeto.criado_por === userData.user.id) {
          setCandidaturas(await listarCandidaturasJeira(supabase, params.id))
        }

        if (userData.user) {
          const { data: candidatura } = await supabase
            .from('jeira_candidaturas')
            .select('id')
            .eq('projeto_id', params.id)
            .eq('user_id', userData.user.id)
            .maybeSingle()
          setJaCandidatado(!!candidatura)
        }
      }

      setLoading(false)
    }
    carregar()
  }, [params.id])

  async function submeterCandidatura(e: React.FormEvent) {
    e.preventDefault()
    setAEnviar(true)
    setErro('')

    const supabase = createClient()
    const resultado = await candidatarJeira(
      supabase,
      params.id,
      mensagem,
      userId ? { userId } : { nomeConvidado, emailConvidado }
    )

    if (resultado.erro) {
      setErro(resultado.erro)
      setAEnviar(false)
      return
    }

    setEnviado(true)
    setAEnviar(false)
  }

  async function responderCandidatura(candidaturaId: string, novoEstado: string) {
    const supabase = createClient()
    await atualizarEstadoCandidaturaJeira(supabase, candidaturaId, novoEstado)
    setCandidaturas(await listarCandidaturasJeira(supabase, params.id))
  }

  async function enviarConviteCalendario(e: React.FormEvent) {
    e.preventDefault()
    if (!projeto?.prazo) return

    setAEnviarConviteCalendario(true)
    setErroConviteCalendario('')

    try {
      const resposta = await fetch('/api/enviar-convite-calendario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // O servidor lê o título, as datas e o link da própria ajudada.
        body: JSON.stringify({ email: emailConviteCalendario, projetoId: projeto.id }),
      })
      const dados = await resposta.json()
      if (!dados.enviado) {
        setErroConviteCalendario(dados.motivo || t('jeira.calendario.erroConvite'))
      } else {
        setConviteCalendarioEnviado(true)
        setEmailConviteCalendario('')
      }
    } catch {
      setErroConviteCalendario(t('jeira.calendario.erroConvite'))
    }
    setAEnviarConviteCalendario(false)
  }

  if (loading) return <p>{t('jeira.aCarregar')}</p>
  if (!projeto) return <p>{t('jeira.naoEncontrado')}</p>

  const souCriador = projeto.criado_por === userId
  const fotos = projeto.fotos_urls || []
  const temFotos = fotos.length > 0

  return (
    <section className="produto-detalhe-pagina">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
        <h1>{projeto.titulo}</h1>
        <div style={{ marginTop: '2.75rem', display: 'flex', alignItems: 'stretch', gap: '0.5rem', flexShrink: 0 }}>
          <BotaoPartilhar titulo={projeto.titulo} />
        </div>
      </div>

      <div className="ajudada-layout">
        <div className="ajudada-principal">
          <div className={temFotos ? 'ajudada-foto-texto' : undefined}>
          {temFotos && (
            <div className="ajudada-foto-texto-imagem">
              <GaleriaFotosProduto fotos={fotos} titulo={projeto.titulo} />
            </div>
          )}
          <div className="ajudada-foto-texto-info">
          <p className="produto-local">
            {t('bsd.por')}: <a href={`/utilizadores/${projeto.criado_por}`}>{projeto.perfis?.nome_exibicao || t('bsd.utilizador')}</a>
          </p>
          <p className="produto-preco">{nomeDoRamo(projeto.ramo, t)}</p>
          <p className="produto-quantidade">{t('jeira.estado')}: {nomeDoEstado(projeto.estado, t)}</p>
          <p className="produto-quantidade">{t('jeira.vagas')}: {projeto.vagas}</p>
          {projeto.prazo && (
            <p className="produto-quantidade">{t('jeira.prazo')}: {intervaloDatas(projeto.prazo, projeto.data_fim, projeto.hora_inicio, projeto.hora_fim)}</p>
          )}
          {projeto.localizacao && (
            <p className="produto-local">📍 {projeto.localizacao}</p>
          )}
          </div>
          </div>
          {projeto.descricao && <p style={{ whiteSpace: 'pre-wrap' }}>{projeto.descricao}</p>}
        </div>

        <aside className="ajudada-lateral">

          {projeto.prazo && souCriador && (
            <div className="produtor-box" style={{ marginTop: '0.75rem' }}>
              <h2 style={{ fontSize: '1.05rem', marginTop: 0 }}>{t('jeira.calendario.titulo')}</h2>

              <form onSubmit={enviarConviteCalendario} className="form" style={{ marginTop: '0.75rem' }}>
                <label>
                  {t('jeira.calendario.emailConvite')}
                  <input
                    type="email"
                    required
                    value={emailConviteCalendario}
                    onChange={(e) => setEmailConviteCalendario(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn btn-secondary" disabled={aEnviarConviteCalendario}>
                  {aEnviarConviteCalendario ? t('jeira.calendario.aEnviarConvite') : t('jeira.calendario.enviarConvite')}
                </button>
                {conviteCalendarioEnviado && <p className="form-mensagem">{t('jeira.calendario.conviteEnviado')}</p>}
                {erroConviteCalendario && <p className="form-mensagem form-mensagem--erro">{erroConviteCalendario}</p>}
              </form>
            </div>
          )}
        </aside>
      </div>

      {(tarefas.length > 0 || souCriador) && (
        <div className="produtor-box">
          <h2>{t('jeira.tarefas')}</h2>
          {tarefas.length > 0 && (
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {tarefas.map((tarefa) => (
                <li key={tarefa.id} style={{ padding: '0.3rem 0' }}>
                  {tarefa.concluida ? '✅' : '⬜'} {tarefa.titulo}
                </li>
              ))}
            </ul>
          )}
          {souCriador && (
            <a href={`/ajudadas/${projeto.id}/tarefas`} className="btn btn-secondary">{t('jeira.gerirTarefas')}</a>
          )}
        </div>
      )}

      {souCriador && (
        <div className="produtor-box">
          <h2>{t('jeira.voluntarios')}</h2>
          {candidaturas.length === 0 ? (
            <p className="empty-state">{t('jeira.semCandidaturas')}</p>
          ) : (
            <ul className="forum-lista-respostas">
              {candidaturas.map((c) => (
                <li key={c.id} className="forum-resposta">
                  <p style={{ margin: 0, fontWeight: 600 }}>
                    {c.user_id ? (
                      <a href={`/utilizadores/${c.user_id}`}>{c.perfis?.nome_exibicao || t('bsd.utilizador')}</a>
                    ) : (
                      <>{c.nome_convidado} <span style={{ fontWeight: 400, color: 'var(--texto-suave)' }}>({t('jeira.candidatoConvidado')} — {c.email_convidado})</span></>
                    )}
                  </p>
                  {c.mensagem && <p style={{ margin: '0.3rem 0' }}>{c.mensagem}</p>}
                  <p style={{ margin: '0.3rem 0', fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                    {t('jeira.estadoCandidatura')}: {t(`jeira.estadoCand.${c.estado}`)}
                  </p>
                  {c.estado === 'pendente' && (
                    <div className="botoes-acao-grupo">
                      <button type="button" className="btn btn-primary" onClick={() => responderCandidatura(c.id, 'aceite')}>
                        {t('jeira.aceitar')}
                      </button>
                      <button type="button" className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => responderCandidatura(c.id, 'recusado')}>
                        {t('jeira.recusar')}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {souCriador ? null : enviado || jaCandidatado ? (
        <p className="form-mensagem">{t('jeira.candidaturaEnviada')}</p>
      ) : !userId && !projeto.partilha_mundo ? (
        <div className="produtor-box">
          <p>{t('jeira.precisaLoginComunidade')}</p>
          <a href="/login" className="btn btn-primary">{t('jeira.iniciarSessao')}</a>
        </div>
      ) : (
        <form onSubmit={submeterCandidatura} className="form produtor-box">
          <h2>{t('jeira.candidatar')}</h2>
          {!userId && (
            <>
              <p className="form-mensagem">{t('jeira.convidado.aviso')}</p>
              <label>
                {t('jeira.convidado.nome')}
                <input type="text" required value={nomeConvidado} onChange={(e) => setNomeConvidado(e.target.value)} />
              </label>
              <label>
                {t('jeira.convidado.email')}
                <input type="email" required value={emailConvidado} onChange={(e) => setEmailConvidado(e.target.value)} />
              </label>
            </>
          )}
          <label>
            {t('jeira.mensagemOpcional')}
            <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder={t('jeira.placeholderMensagem')} />
          </label>
          <button type="submit" className="btn btn-primary" disabled={aEnviar}>
            {aEnviar ? t('jeira.aEnviar') : t('jeira.candidatar')}
          </button>
          {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
        </form>
      )}
      <FotosAnuncioAdmin
        tabela="jeira_projetos"
        id={projeto.id}
        titulo={projeto.titulo}
        fotos={projeto.fotos_urls || []}
        aoGuardar={(fotos) => setProjeto({ ...projeto, fotos_urls: fotos })}
      />
    </section>
  )
}
