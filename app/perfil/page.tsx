'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { obterSaldoAtual, obterDiasSemUso } from '@/lib/boletos'
import CestoBoletos from '@/components/CestoBoletos'
import { useLocale } from '@/lib/i18n'
import Link from 'next/link'

export default function PerfilPage() {
  const { t } = useLocale()
  const [nomeExibicao, setNomeExibicao] = useState('')
  const [tipo, setTipo] = useState('consumidor')
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [produtorId, setProdutorId] = useState<string | null>(null)
  const [cestoBoletos, setCestoBoletos] = useState<number | null>(null)
  const [diasSemUso, setDiasSemUso] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [mensalidade, setMensalidade] = useState<{ estado: string; data_fim_teste: string } | null>(null)
  const [cooperativaNome, setCooperativaNome] = useState<string | null>(null)
  const [aAbrirCheckout, setAAbrirCheckout] = useState(false)
  const router = useRouter()

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()

      if (!userData.user) {
        router.push('/login')
        return
      }

      setUserId(userData.user.id)

      const cesto = await obterSaldoAtual(userData.user.id)
      setCestoBoletos(cesto)

      const d = await obterDiasSemUso(userData.user.id)
      setDiasSemUso(d)

      const { data: perfil } = await supabase
        .from('perfis')
        .select('*')
        .eq('user_id', userData.user.id)
        .maybeSingle()

      if (perfil) {
        setNomeExibicao(perfil.nome_exibicao)
        setTipo(perfil.tipo)
        setFotoUrl(perfil.foto_url || null)
      }

      if (perfil?.tipo === 'produtor') {
        const { data: produtor } = await supabase
          .from('produtores')
          .select('id')
          .eq('user_id', userData.user.id)
          .maybeSingle()
        if (produtor) setProdutorId(produtor.id)
      }

      if (perfil?.tipo === 'produtor' || perfil?.tipo === 'negocio') {
        if (perfil.cooperativa_confirmada && perfil.cooperativa_id && perfil.cooperativa_coberto && perfil.tipo === 'produtor') {
          const { data: cooperativa } = await supabase
            .from('cooperativas')
            .select('nome, stripe_subscription_id')
            .eq('id', perfil.cooperativa_id)
            .maybeSingle()
          // Só mostra o aviso quando a cooperativa já ativou a mensalidade
          // (tem uma subscrição Stripe); antes disso não há nada a dizer.
          if (cooperativa?.stripe_subscription_id) setCooperativaNome(cooperativa.nome)
        } else {
          const { data: mens } = await supabase
            .from('mensalidades')
            .select('estado, data_fim_teste')
            .eq('user_id', userData.user.id)
            .maybeSingle()
          if (mens) setMensalidade(mens)
        }
      }

      setLoading(false)
    }
    carregar()
  }, [router])

  async function handleSubscrever() {
    setAAbrirCheckout(true)
    try {
      const resposta = await fetch('/api/mensalidade/checkout', { method: 'POST' })
      const dados = await resposta.json()
      if (dados.url) {
        window.location.href = dados.url
      } else {
        setErro(dados.error || null)
        setAAbrirCheckout(false)
      }
    } catch {
      setAAbrirCheckout(false)
    }
  }

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) return <p>{t('perfil.aCarregar')}</p>

  return (
    <section className="form-page" style={{ textAlign: 'center' }}>
      <h1>{t('perfil.titulo')}</h1>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1.25rem', margin: '1.5rem 0' }}>
        {fotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
          <img
            src={fotoUrl}
            alt={t('edp.fotoPerfil')}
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
            }}
          >
            {nomeExibicao ? nomeExibicao[0].toUpperCase() : '?'}
          </div>
        )}
        <div style={{ textAlign: 'left' }}>
          <p style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>{nomeExibicao}</p>
          <p style={{ margin: 0, opacity: 0.7 }}>
            {tipo === 'produtor' ? t('perfil.produtor') : tipo === 'negocio' ? t('perfil.negocio') : t('perfil.consumidor')}
          </p>
        </div>
      </div>

      <div className="botoes-acao-grupo" style={{ justifyContent: 'center', margin: '0 auto' }}>
        <a href="/perfil/editar" className="btn btn-primary" style={{ flex: '1 1 100%' }}>{t('perfil.editarPerfil')}</a>

        {tipo === 'negocio' && (
          <a href="/negocio/preferencias" className="btn btn-secondary">
            {t('perfil.preferenciasEncomenda')}
          </a>
        )}

        <a href="/perfil/comentarios" className="btn btn-secondary">
          {t('perfil.comentarios')}
        </a>

        <a href="/perfil/preferencias" className="btn btn-secondary">
          {t('perfil.preferencias')}
        </a>

        <a href="/perfil/cooperativa" className="btn btn-secondary" style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}>
          {t('coop.titulo')}
        </a>

        <Link href="/comunidades" className="btn btn-secondary" style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}>
          {t('comu.titulo')}
        </Link>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      {(mensalidade || cooperativaNome) && (
        <div className="produtor-box" style={{ textAlign: 'center', maxWidth: 420, margin: '1.5rem auto 0' }}>
          <p style={{ margin: 0, fontWeight: 700 }}>{t('mens.titulo')}</p>
          {cooperativaNome ? (
            <p style={{ margin: 0 }}>{t('mens.teste')}</p>
          ) : (
            <>
              {mensalidade?.estado === 'teste' && (
                <p style={{ margin: 0 }}>{t('mens.teste')}</p>
              )}
              {mensalidade?.estado === 'ativa' && <p style={{ margin: 0 }}>{t('mens.ativa')}</p>}
              {mensalidade?.estado === 'atrasada' && (
                <p style={{ margin: 0, color: 'var(--terra)' }}>{t('mens.atrasada')}</p>
              )}
              {mensalidade?.estado === 'cancelada' && <p style={{ margin: 0 }}>{t('mens.cancelada')}</p>}
              {mensalidade?.estado !== 'ativa' && mensalidade?.estado !== 'teste' && (
                <button className="btn btn-primary" onClick={handleSubscrever} disabled={aAbrirCheckout} style={{ marginTop: '0.5rem' }}>
                  {aAbrirCheckout ? t('mens.aRedirecionar') : t('mens.subscrever')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      <div className="produtor-box" style={{ textAlign: 'center', maxWidth: 420, margin: '1.5rem auto 0' }}>
        <p style={{ margin: 0, color: 'var(--texto-suave)' }}>{t('perfil.cestoBoletos')}</p>
        <p style={{ margin: 0, fontSize: '2rem', fontWeight: 700, color: 'var(--terra)' }}>
          {cestoBoletos !== null ? cestoBoletos.toFixed(2) : '...'} {t('perfil.boletos')}
        </p>
        <Link href="/banco-boletos/carteira" style={{ fontSize: '0.85rem' }}>{t('perfil.verHistorico')}</Link>
        <CestoBoletos diasSemUso={diasSemUso} />
      </div>

      <div className="produtor-box" style={{ textAlign: 'center', maxWidth: 420, margin: '1.5rem auto 0' }}>
        <p>{t('perfil.outraConta')}</p>
        <button className="btn btn-secondary" onClick={handleLogout}>
          {t('perfil.mudarConta')}
        </button>
      </div>
    </section>
  )
}
