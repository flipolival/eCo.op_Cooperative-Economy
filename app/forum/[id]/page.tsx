'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import { enviarNotificacao } from '@/lib/notificacoes'
import type { ForumTopico, ForumResposta, Perfil } from '@/lib/supabase'
import TextoComLinks from '@/components/TextoComLinks'
import EditorMensagemForum from '@/components/EditorMensagemForum'
import AnexoForum from '@/components/AnexoForum'
import SeletorAnexoForum from '@/components/SeletorAnexoForum'
import AvatarConversa from '@/components/AvatarConversa'
import { enviarAnexoForum } from '@/lib/forumAnexos'
import { useLocale } from '@/lib/i18n'
import { formatarData } from '@/lib/formatarData'
import { indexarPorUserId } from '@/lib/relacoes'

export default function TopicoPage() {
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const [topico, setTopico] = useState<ForumTopico | null>(null)
  const [respostas, setRespostas] = useState<ForumResposta[]>([])
  const [novaResposta, setNovaResposta] = useState('')
  const [ficheiroResposta, setFicheiroResposta] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)

  // Edição do tópico
  const [aEditarTopico, setAEditarTopico] = useState(false)
  const [tituloEditado, setTituloEditado] = useState('')
  const [conteudoEditado, setConteudoEditado] = useState('')

  // Edição de resposta (guarda o id da resposta a editar, ou null)
  const [respostaAEditar, setRespostaAEditar] = useState<string | null>(null)
  const [conteudoRespostaEditado, setConteudoRespostaEditado] = useState('')

  const router = useRouter()

  async function carregar() {
    const supabase = createClient()

    const { data: userData } = await supabase.auth.getUser()
    setUserId(userData.user?.id || null)

    const { data: topicoData, error: topicoErro } = await supabase
      .from('forum_topicos')
      .select('*, forum_categorias(*)')
      .eq('id', params.id)
      .single()

    if (topicoErro || !topicoData) {
      console.error(topicoErro)
      setLoading(false)
      return
    }

    const { data: respostasData } = await supabase
      .from('forum_respostas')
      .select('*')
      .eq('topico_id', params.id)
      .order('criado_em', { ascending: true })

    const listaRespostas = (respostasData ?? []) as unknown as ForumResposta[]
    const idsAutores: string[] = [
      topicoData.autor_id,
      ...listaRespostas.map((r) => r.autor_id),
    ]
    const idsUnicos = [...new Set(idsAutores)]
    let perfisPorId = new Map<string, Perfil>()
    if (idsUnicos.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', idsUnicos)
      perfisPorId = indexarPorUserId(perfis as unknown as Perfil[])
    }

    const topicoCompleto = { ...topicoData, perfis: perfisPorId.get(topicoData.autor_id) }
    const respostasCompletas = listaRespostas.map((r) => ({
      ...r,
      perfis: perfisPorId.get(r.autor_id),
    }))

    setTopico(topicoCompleto as unknown as ForumTopico)
    setTituloEditado(topicoCompleto.titulo)
    setConteudoEditado(topicoCompleto.conteudo)
    setRespostas(respostasCompletas as unknown as ForumResposta[])
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  async function handleResponder(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro(null)

    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      setErro(t('forum.precisaSessaoResponder'))
      setEnviando(false)
      return
    }

    if (!novaResposta.trim()) {
      setErro(t('forum.escreveResposta'))
      setEnviando(false)
      return
    }

    let anexo: { url: string; nome: string; tipo: string } | null = null
    if (ficheiroResposta) {
      const resultado = await enviarAnexoForum(ficheiroResposta, userData.user.id)
      if ('erro' in resultado) {
        setErro(resultado.erro)
        setEnviando(false)
        return
      }
      anexo = resultado
    }

    const { data, error } = await supabase
      .from('forum_respostas')
      .insert({
        topico_id: params.id,
        autor_id: userData.user.id,
        conteudo: novaResposta,
        anexo_url: anexo?.url || null,
        anexo_nome: anexo?.nome || null,
        anexo_tipo: anexo?.tipo || null,
      })
      .select('*')
      .single()

    if (error) {
      setErro(error.message)
      setEnviando(false)
      return
    }

    const { data: perfil } = await supabase
      .from('perfis')
      .select('*')
      .eq('user_id', userData.user.id)
      .maybeSingle()

    // Notifica o autor do tópico, exceto se for ele próprio a responder
    if (topico && topico.autor_id !== userData.user.id) {
      await enviarNotificacao({
        userId: topico.autor_id,
        tipo: 'resposta_topico',
        titulo: t('forum.notifTitulo'),
        mensagem: t('forum.notifMensagem', { nome: perfil?.nome_exibicao || t('forum.alguem'), titulo: topico.titulo }),
        link: `/forum/${params.id}`,
      })
    }

    setRespostas([...respostas, { ...data, perfis: perfil } as unknown as ForumResposta])
    setNovaResposta('')
    setFicheiroResposta(null)
    setEnviando(false)
  }

  async function handleGuardarTopico() {
    const supabase = createClient()
    const { error } = await supabase
      .from('forum_topicos')
      .update({ titulo: tituloEditado, conteudo: conteudoEditado })
      .eq('id', params.id)

    if (error) {
      setErro(error.message)
      return
    }

    setTopico(topico ? { ...topico, titulo: tituloEditado, conteudo: conteudoEditado } : topico)
    setAEditarTopico(false)
  }

  async function handleEliminarTopico() {
    const confirmar = window.confirm(t('forum.confirmarEliminarTopico'))
    if (!confirmar) return

    const supabase = createClient()
    const anexos = [topico?.anexo_url, ...respostas.map((r) => r.anexo_url)]
    const { error } = await supabase.from('forum_topicos').delete().eq('id', params.id)

    if (error) {
      setErro(error.message)
      return
    }

    // Só apaga o que as políticas deixam (a própria pasta); o resto fica para a limpeza da conta de cada autor.
    await removerFicheirosPorUrl(supabase, anexos)
    router.push('/forum')
  }

  async function handleGuardarResposta(respostaId: string) {
    const supabase = createClient()
    const { error } = await supabase
      .from('forum_respostas')
      .update({ conteudo: conteudoRespostaEditado })
      .eq('id', respostaId)

    if (error) {
      setErro(error.message)
      return
    }

    setRespostas(
      respostas.map((r) => (r.id === respostaId ? { ...r, conteudo: conteudoRespostaEditado } : r))
    )
    setRespostaAEditar(null)
  }

  async function handleEliminarResposta(respostaId: string) {
    const confirmar = window.confirm(t('forum.confirmarEliminarResposta'))
    if (!confirmar) return

    const supabase = createClient()
    const anexo = respostas.find((r) => r.id === respostaId)?.anexo_url
    const { error } = await supabase.from('forum_respostas').delete().eq('id', respostaId)

    if (error) {
      setErro(error.message)
      return
    }

    await removerFicheirosPorUrl(supabase, [anexo])

    setRespostas(respostas.filter((r) => r.id !== respostaId))
  }

  if (loading) return <p>{t('msg.aCarregar')}</p>
  if (!topico) return <p>{t('forum.topicoNaoEncontrado')}</p>

  const souAutorDoTopico = userId && userId === topico.autor_id

  return (
    <section className="forum-topico-detalhe">
      <span className="forum-topico-categoria">{topico.forum_categorias?.nome || t('forum.geral')}</span>

      {aEditarTopico ? (
        <div className="form">
          <label>
            {t('forum.tituloCampo')}
            <input value={tituloEditado} onChange={(e) => setTituloEditado(e.target.value)} />
          </label>
          <label>
            Mensagem
            <EditorMensagemForum
              value={conteudoEditado}
              onChange={setConteudoEditado}
              minHeight={160}
              onErro={setErro}
            />
          </label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-primary" onClick={handleGuardarTopico}>{t('forum.guardar')}</button>
            <button className="btn btn-secondary" onClick={() => setAEditarTopico(false)}>{t('forum.cancelar')}</button>
          </div>
        </div>
      ) : (
        <>
          <h1>{topico.titulo}</h1>
          <div className="forum-autor-linha">
            <AvatarConversa nome={topico.perfis?.nome_exibicao || t('forum.utilizador')} fotoUrl={topico.perfis?.foto_url} tamanho={36} />
            <p className="forum-topico-autor">
              {t('forum.por')} <a href={`/utilizadores/${topico.autor_id}`}>{topico.perfis?.nome_exibicao || t('forum.utilizador')}</a> · {formatarData(topico.criado_em)}
            </p>
          </div>
          <div className="forum-mensagem-conteudo">
            <TextoComLinks texto={topico.conteudo} />
            <AnexoForum url={topico.anexo_url} nome={topico.anexo_nome} tipo={topico.anexo_tipo} />
          </div>
          {souAutorDoTopico && (
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <button className="btn btn-secondary" onClick={() => setAEditarTopico(true)}>{t('forum.editarTopico')}</button>
              <button className="btn btn-secondary" style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }} onClick={handleEliminarTopico}>
                {t('forum.eliminarTopico')}
              </button>
            </div>
          )}
        </>
      )}

      <h2>{t('forum.respostasTitulo')} ({respostas.length})</h2>
      <ul className="forum-lista-respostas">
        {respostas.map((resposta) => {
          const souAutorDaResposta = userId && userId === resposta.autor_id
          const aEditar = respostaAEditar === resposta.id

          return (
            <li key={resposta.id} className="forum-resposta">
              <div className="forum-autor-linha">
                <AvatarConversa nome={resposta.perfis?.nome_exibicao || t('forum.utilizador')} fotoUrl={resposta.perfis?.foto_url} tamanho={32} />
                <p className="forum-resposta-autor">
                  <a href={`/utilizadores/${resposta.autor_id}`}>{resposta.perfis?.nome_exibicao || t('forum.utilizador')}</a> · {formatarData(resposta.criado_em)}
                </p>
              </div>

              {aEditar ? (
                <div className="form">
                  <EditorMensagemForum
                    value={conteudoRespostaEditado}
                    onChange={setConteudoRespostaEditado}
                    minHeight={80}
                    onErro={setErro}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-primary" onClick={() => handleGuardarResposta(resposta.id)}>{t('forum.guardar')}</button>
                    <button className="btn btn-secondary" onClick={() => setRespostaAEditar(null)}>{t('forum.cancelar')}</button>
                  </div>
                </div>
              ) : (
                <>
                  <TextoComLinks texto={resposta.conteudo} />
                  <AnexoForum url={resposta.anexo_url} nome={resposta.anexo_nome} tipo={resposta.anexo_tipo} />
                  {souAutorDaResposta && (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => {
                          setRespostaAEditar(resposta.id)
                          setConteudoRespostaEditado(resposta.conteudo)
                        }}
                      >
                        {t('forum.editar')}
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
                        onClick={() => handleEliminarResposta(resposta.id)}
                      >
                        {t('forum.eliminar')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}
        {respostas.length === 0 && <p className="empty-state">{t('forum.semRespostas')}</p>}
      </ul>

      <form onSubmit={handleResponder} className="form">
        <label>
          {t('forum.responder')}
          <EditorMensagemForum
            value={novaResposta}
            onChange={setNovaResposta}
            placeholder={t('forum.placeholderResposta')}
            minHeight={110}
            onErro={setErro}
          />
        </label>
        <SeletorAnexoForum onFicheiro={setFicheiroResposta} />
        <button type="submit" className="btn btn-primary" disabled={enviando}>
          {enviando ? t('forum.aEnviar') : t('forum.responder')}
        </button>
        {erro && <p className="form-mensagem">{erro}</p>}
      </form>
    </section>
  )
}
