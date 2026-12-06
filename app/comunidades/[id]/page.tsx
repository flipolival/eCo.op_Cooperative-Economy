'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import type { Comunidade } from '@/lib/supabase'
import {
  definirAdministradorComunidade,
  listarMembrosComunidade,
  obterComunidade,
  removerMembroComunidade,
  sairDaComunidade,
  type MembroComunidade,
} from '@/lib/comunidades'
import MembrosRecolhiveis from '@/components/MembrosRecolhiveis'
import { mensagemDeErro } from '@/lib/erros'

export default function PerfilComunidadePage() {
  const router = useRouter()
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const [userId, setUserId] = useState<string | null>(null)
  const [comunidade, setComunidade] = useState<Comunidade | null>(null)
  const [membros, setMembros] = useState<MembroComunidade[]>([])
  const [loading, setLoading] = useState(true)
  const [erroAcao, setErroAcao] = useState('')
  const [ehAdminGeral, setEhAdminGeral] = useState(false)

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()

      if (!userData.user) {
        router.push('/login')
        return
      }
      setUserId(userData.user.id)

      const [dadosComunidade, listaMembros] = await Promise.all([
        obterComunidade(supabase, params.id),
        listarMembrosComunidade(supabase, params.id),
      ])

      setComunidade(dadosComunidade)
      setMembros(listaMembros)
      setLoading(false)
    }
    carregar()
    fetch('/api/admin/sou-admin')
      .then((r) => r.json())
      .then((d) => setEhAdminGeral(d.admin === true))
      .catch(() => setEhAdminGeral(false))
  }, [params.id, router])

  async function sair() {
    if (!comunidade || !userId) return
    if (!window.confirm(t('comu.confirmarSair'))) return
    const supabase = createClient()
    const resultado = await sairDaComunidade(supabase, userId, comunidade.id)
    if (!resultado.erro) router.push('/comunidades')
  }

  const souAdmin = membros.some((m) => m.user_id === userId && m.e_admin)

  // Nomear: qualquer administrador da comunidade. Destituir: só o administrador geral (rota com permissões de serviço).
  async function nomearAdmin(m: MembroComunidade) {
    if (!comunidade) return
    setErroAcao('')
    const supabase = createClient()
    const resultado = await definirAdministradorComunidade(supabase, comunidade.id, m.user_id, true)
    if (resultado.erro) {
      setErroAcao(resultado.erro)
      return
    }
    setMembros((atuais) => atuais.map((x) => (x.user_id === m.user_id ? { ...x, e_admin: true } : x)))
  }

  async function destituirAdmin(m: MembroComunidade) {
    if (!comunidade) return
    setErroAcao('')
    try {
      const r = await fetch('/api/comunidade/destituir-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comunidadeId: comunidade.id, userId: m.user_id }),
      })
      const dados = await r.json()
      if (!r.ok) {
        setErroAcao(dados.error || 'Erro.')
        return
      }
      setMembros((atuais) => atuais.map((x) => (x.user_id === m.user_id ? { ...x, e_admin: false } : x)))
    } catch (e) {
      setErroAcao(mensagemDeErro(e, 'Erro.'))
    }
  }

  async function removerMembro(m: MembroComunidade) {
    if (!comunidade) return
    if (!window.confirm(t('comuadm.confirmarRemover', { nome: m.nome_exibicao }))) return
    setErroAcao('')
    let erro: string | undefined
    if (ehAdminGeral) {
      // O administrador geral (que pode nem ser membro) remove através de uma rota com permissões de serviço.
      try {
        const r = await fetch('/api/comunidade/remover-membro', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ comunidadeId: comunidade.id, userId: m.user_id }),
        })
        const dados = await r.json()
        if (!r.ok) erro = dados.error || 'Erro.'
      } catch (e) {
        erro = mensagemDeErro(e, 'Erro.')
      }
    } else {
      erro = (await removerMembroComunidade(createClient(), comunidade.id, m.user_id)).erro
    }
    if (erro) {
      setErroAcao(erro)
      return
    }
    setMembros((atuais) => atuais.filter((x) => x.user_id !== m.user_id))
  }

  if (loading) return <p>{t('comu.aCarregar')}</p>
  if (!comunidade) return <p>{t('comu.naoEncontrada')}</p>

  return (
    <section className="form-page">
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', margin: '0 0 1.5rem' }}>
        {comunidade.foto_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
          <img
            src={comunidade.foto_url}
            alt={comunidade.nome}
            style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: '50%' }}
          />
        ) : (
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: '50%',
              background: 'var(--creme-escuro)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2rem',
              flexShrink: 0,
            }}
          >
            {comunidade.nome ? comunidade.nome[0].toUpperCase() : '?'}
          </div>
        )}
        <div style={{ textAlign: 'left' }}>
          <h1 style={{ margin: 0 }}>{comunidade.nome}</h1>
          <p style={{ margin: 0, color: 'var(--texto-suave)' }}>
            {membros.length} {t('comu.membrosTitulo').toLowerCase()}
          </p>
        </div>
      </div>

      {comunidade.descricao && <p style={{ whiteSpace: 'pre-wrap' }}>{comunidade.descricao}</p>}

      <div className="botoes-acao-grupo">
        <a href={`/comunidades/${comunidade.id}/mensagens`} className="btn btn-primary">
          {t('comumsg.falarComComunidade')}
        </a>
        <a href={`/comunidades/${comunidade.id}/economia`} className="btn btn-secondary" style={{ background: '#fff', borderColor: 'var(--verde-oliva)', color: 'var(--verde-oliva)' }}>
          {t('econ.titulo')}
        </a>
        {souAdmin && (
          <a href={`/comunidades/${comunidade.id}/editar`} className="btn btn-secondary">
            {t('editcomu.editar')}
          </a>
        )}
        <a href={`/comunidades/${comunidade.id}/convidar`} className="btn btn-primary" style={{ background: 'var(--verde-oliva)', borderColor: 'var(--verde-oliva)' }}>
          {t('comu.convidarNovoMembro')}
        </a>
      </div>

      <div className="botoes-acao-grupo" style={{ marginTop: '0.75rem' }}>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)', flex: '1 1 100%' }}
          onClick={sair}
        >
          {t('comu.sair')}
        </button>
      </div>

      {erroAcao && <p className="form-mensagem form-mensagem--erro">{erroAcao}</p>}

      <MembrosRecolhiveis titulo={t('comu.membrosTitulo')}>
      {membros.length === 0 ? (
        <p className="empty-state">{t('comu.semMembros')}</p>
      ) : (
        <ul className="forum-lista-respostas">
          {membros.map((m) => (
            <li key={m.user_id} className="forum-resposta" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {m.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                <img src={m.foto_url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '50%' }} />
              ) : (
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: 'var(--creme-escuro)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {m.nome_exibicao ? m.nome_exibicao[0].toUpperCase() : '?'}
                </div>
              )}
              <span style={{ flex: 1 }}>
                <a href={`/utilizadores/${m.user_id}`}>{m.nome_exibicao}</a>
                {m.e_admin && (
                  <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: 'var(--texto-suave)' }}>{t('comuadm.administrador')}</span>
                )}
              </span>
              {m.user_id !== userId && (
                <span className="membro-acoes">
                  {!m.e_admin && souAdmin && (
                    <button type="button" className="btn btn-secondary btn-mini" onClick={() => nomearAdmin(m)}>
                      {t('comuadm.nomearAdmin')}
                    </button>
                  )}
                  {m.e_admin && ehAdminGeral && (
                    <button type="button" className="btn btn-secondary btn-mini" onClick={() => destituirAdmin(m)}>
                      {t('comuadm.retirarAdmin')}
                    </button>
                  )}
                  {(ehAdminGeral || (souAdmin && !m.e_admin)) && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-mini"
                      style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }}
                      onClick={() => removerMembro(m)}
                    >
                      {t('comuadm.remover')}
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      </MembrosRecolhiveis>
    </section>
  )
}
