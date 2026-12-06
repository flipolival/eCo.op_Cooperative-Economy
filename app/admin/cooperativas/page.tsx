'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { agruparPossiveisDuplicadas } from '@/lib/nomeCooperativa'
import { mensagemDeErro } from '@/lib/erros'
import { useRouter } from 'next/navigation'

type Pendente = { user_id: string; nome_exibicao: string; tipo: string; cooperativa_nome: string }
type Interessado = { email: string; criado_em: string }
type Cooperativa = {
  id: string
  nome: string
  estado: string
  stripe_subscription_id: string | null
  email_faturacao: string | null
}

export default function AdminCooperativasPage() {
  const router = useRouter()
  const { t } = useLocale()
  const [ehAdmin, setEhAdmin] = useState<boolean | null>(null)
  const [pendentes, setPendentes] = useState<Pendente[]>([])
  const [cooperativas, setCooperativas] = useState<Cooperativa[]>([])
  const [loading, setLoading] = useState(true)
  const [aProcessar, setAProcessar] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [interessados, setInteressados] = useState<Interessado[]>([])
  const [mensagemNegocio, setMensagemNegocio] = useState('')
  const [aImportar, setAImportar] = useState(false)
  const inputFicheiroRef = useRef<HTMLInputElement>(null)

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      router.push('/login')
      return
    }

    const resposta = await fetch(`/api/admin/listar-cooperativas-pendentes`)
    if (!resposta.ok) {
      setEhAdmin(false)
      setLoading(false)
      return
    }
    const dados = await resposta.json()
    setEhAdmin(true)
    setPendentes(dados.pendentes || [])

    const { data: coops } = await supabase
      .from('cooperativas')
      .select('id, nome, estado, stripe_subscription_id, email_faturacao')
      .order('nome')
    setCooperativas(coops || [])

    const respostaInteressados = await fetch(`/api/admin/listar-interessados-negocio`)
    if (respostaInteressados.ok) {
      const dadosInteressados = await respostaInteressados.json()
      setInteressados(dadosInteressados.interessados || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Grupos de cooperativas com o mesmo nome ou nomes muito parecidos
  // (maiúsculas, acentos, apóstrofos, "Cooperativa Integral" a mais, etc.).
  const gruposDuplicados = agruparPossiveisDuplicadas(cooperativas)

  async function fundir(manter: Cooperativa, remover: Cooperativa) {
    if (!window.confirm(t('admincoop.confirmarFundir', { remover: remover.nome, manter: manter.nome }))) return
    setAProcessar(`fundir|${remover.id}`)
    setErro('')
    try {
      const resposta = await fetch('/api/admin/fundir-cooperativas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manterId: manter.id, removerId: remover.id }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) setErro(dados.error || 'Erro.')
      else await carregar()
    } catch (e) {
      setErro(mensagemDeErro(e, 'Erro.'))
    } finally {
      setAProcessar(null)
    }
  }

  async function processar(targetUserId: string, acao: 'confirmar' | 'rejeitar', cooperativaNome: string) {
    setAProcessar(`${targetUserId}|${cooperativaNome}`)
    setErro('')
    try {
      const resposta = await fetch('/api/admin/confirmar-cooperativa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId, acao, cooperativaNome }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) {
        setErro(dados.error || 'Erro.')
      } else {
        await carregar()
      }
    } catch (e) {
      setErro(mensagemDeErro(e, 'Erro.'))
    } finally {
      setAProcessar(null)
    }
  }

  function exportarCsvInteressados() {
    const linhas = ['email,criado_em']
    for (const i of interessados) {
      const emailEscapado = i.email.includes(',') ? `"${i.email}"` : i.email
      linhas.push(`${emailEscapado},${i.criado_em}`)
    }
    const csv = linhas.join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `interessados-negocio-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  function extrairEmailsDoCsv(texto: string): string[] {
    const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    const emails: string[] = []
    for (let idx = 0; idx < linhas.length; idx++) {
      const linha = linhas[idx]
      const primeiraColuna = linha.split(',')[0].replace(/^"|"$/g, '').trim()
      if (idx === 0 && primeiraColuna.toLowerCase() === 'email') continue
      if (primeiraColuna) emails.push(primeiraColuna)
    }
    return emails
  }

  async function importarFicheiroInteressados(ficheiro: File) {
    setErro('')
    setMensagemNegocio('')
    setAImportar(true)
    try {
      const texto = await ficheiro.text()
      const emails = extrairEmailsDoCsv(texto)
      if (emails.length === 0) {
        setErro(t('adminneg.csvVazio'))
        return
      }
      const resposta = await fetch('/api/admin/importar-interessados-negocio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emails }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) {
        setErro(dados.error || t('adminneg.erroGenerico'))
      } else {
        setMensagemNegocio(t('adminneg.importSucesso').replace('{n}', String(dados.importados)))
        await carregar()
      }
    } catch (e) {
      setErro(mensagemDeErro(e, t('adminneg.erroGenerico')))
    } finally {
      setAImportar(false)
      if (inputFicheiroRef.current) inputFicheiroRef.current.value = ''
    }
  }

  function nomeTipo(tipo: string) {
    if (tipo === 'produtor') return t('admincoop.produtor')
    if (tipo === 'negocio') return t('admincoop.negocio')
    return t('admincoop.consumidor')
  }

  if (loading) return <p>{t('admincoop.aCarregar')}</p>
  if (ehAdmin === false) return <p>{t('admincoop.semAcesso')}</p>

  return (
    <section className="form-page">
      <h1>{t('admincoop.titulo')}</h1>
      <p>{t('admincoop.subtitulo')}</p>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      {pendentes.length === 0 && <p className="empty-state">{t('admincoop.semPendentes')}</p>}

      <ul className="forum-lista-respostas">
        {pendentes.map((p) => (
          <li key={`${p.user_id}|${p.cooperativa_nome}`} className="forum-resposta">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <strong>{p.nome_exibicao}</strong> ({nomeTipo(p.tipo)})
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem', color: 'var(--texto-suave)' }}>
                  {p.cooperativa_nome}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => processar(p.user_id, 'confirmar', p.cooperativa_nome)}
                  disabled={aProcessar === `${p.user_id}|${p.cooperativa_nome}`}
                >
                  {aProcessar === `${p.user_id}|${p.cooperativa_nome}` ? t('admincoop.aProcessar') : t('admincoop.confirmar')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }}
                  onClick={() => processar(p.user_id, 'rejeitar', p.cooperativa_nome)}
                  disabled={aProcessar === `${p.user_id}|${p.cooperativa_nome}`}
                >
                  {t('admincoop.rejeitar')}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {gruposDuplicados.length > 0 && (
        <>
          <h2 style={{ marginTop: '2rem' }}>{t('admincoop.duplicadasTitulo')}</h2>
          <p>{t('admincoop.duplicadasSubtitulo')}</p>
          <ul className="forum-lista-respostas">
            {gruposDuplicados.map((grupo) => (
              <li key={grupo.cooperativas[0].id} className="forum-resposta">
                {!grupo.exato && (
                  <p style={{ margin: '0 0 0.25rem', fontSize: '0.85rem', color: 'var(--texto-suave)' }}>{t('admincoop.nomesParecidos')}</p>
                )}
                {grupo.cooperativas.map((manter) => (
                  <div key={manter.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', margin: '0.25rem 0' }}>
                    <span>
                      <strong>{manter.nome}</strong>
                      {manter.stripe_subscription_id && <span style={{ marginLeft: '0.5rem', fontSize: '0.85rem', color: 'var(--texto-suave)' }}>({t('admincoop.temStripe')})</span>}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={aProcessar !== null}
                      onClick={async () => {
                        for (const outra of grupo.cooperativas.filter((c) => c.id !== manter.id)) await fundir(manter, outra)
                      }}
                    >
                      {t('admincoop.manterEsta')}
                    </button>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 style={{ marginTop: '2rem' }}>{t('admincoop.mensalidadesTitulo')}</h2>
      <p>{t('admincoop.mensalidadesSubtitulo')}</p>
      <a href="/admin/mensalidades" className="btn btn-primary">
        {t('admincoop.verMensalidades')}
      </a>

      <h2 style={{ marginTop: '2rem' }}>{t('adminneg.titulo')}</h2>
      <p>{t('adminneg.subtitulo')}</p>

      {mensagemNegocio && <p className="form-mensagem form-mensagem--sucesso">{mensagemNegocio}</p>}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', margin: '1rem 0' }}>
        <button type="button" className="btn btn-primary" onClick={exportarCsvInteressados} disabled={interessados.length === 0}>
          {t('adminneg.exportarCsv')}
        </button>

        <input
          ref={inputFicheiroRef}
          type="file"
          accept=".csv,text/csv"
          style={{ display: 'none' }}
          onChange={(e) => {
            const ficheiro = e.target.files?.[0]
            if (ficheiro) importarFicheiroInteressados(ficheiro)
          }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => inputFicheiroRef.current?.click()}
          disabled={aImportar}
        >
          {aImportar ? t('adminneg.aImportar') : t('adminneg.importarCsv')}
        </button>
      </div>

      <p style={{ fontSize: '0.9rem', color: 'var(--texto-suave)' }}>
        {t('adminneg.total').replace('{n}', String(interessados.length))}
      </p>

      {interessados.length === 0 ? (
        <p className="empty-state">{t('adminneg.semInteressados')}</p>
      ) : (
        <ul className="forum-lista-respostas">
          {interessados.map((i) => (
            <li key={i.email} className="forum-resposta">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <strong>{i.email}</strong>
                <span style={{ fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                  {new Date(i.criado_em).toLocaleDateString()}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

    </section>
  )
}
