'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import ReenviarConfirmacao from '@/components/ReenviarConfirmacao'
import { caminhoSeguro } from '@/lib/proximo'
import { useRedirecionarSeComSessao } from '@/lib/useRedirecionarSeComSessao'

export default function LoginPage() {
  const { t } = useLocale()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [emailPorConfirmar, setEmailPorConfirmar] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  // Já tem sessão (ex: voltou a esta página com o botão "voltar"): segue em frente.
  useRedirecionarSeComSessao()
  // Destino pedido por um link (ex: convite para uma comunidade), lido no browser.
  const [proximo, setProximo] = useState<string | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só é possível ler o endereço no browser
    setProximo(caminhoSeguro(new URLSearchParams(window.location.search).get('next')))
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setErro(null)
    setEmailPorConfirmar(false)

    const supabase = createClient()
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })

    if (error || !data.user) {
      setErro(error?.message || t('erro.entrar'))
      if (error?.code === 'email_not_confirmed') setEmailPorConfirmar(true)
      setLoading(false)
      return
    }

    // Se for produtor, manda para o dashboard; caso contrário, manda para o fórum
    const { data: produtor } = await supabase
      .from('produtores')
      .select('id')
      .eq('user_id', data.user.id)
      .maybeSingle()

    // replace: o formulário de login não fica no histórico, senão "voltar" regressava a ele.
    router.replace(proximo || (produtor ? '/produtor/dashboard' : '/forum'))
  }

  return (
    <section className="form-page">
      <h1>{t('login.titulo')}</h1>
      <p>{t('login.subtitulo')}</p>
      {proximo && <p className="form-mensagem">{t('login.paraContinuar')}</p>}
      <form onSubmit={handleSubmit} className="form">
        <label>
          {t('login.email')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          {t('login.palavraPasse')}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <div className="form-botoes-lado-a-lado">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? t('login.aEntrar') : t('login.titulo')}
          </button>
          <a
            className="btn btn-secondary"
            href={proximo ? `/registo?next=${encodeURIComponent(proximo)}` : '/registo'}
          >
            {t('login.criarConta')}
          </a>
        </div>
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
        {emailPorConfirmar && <ReenviarConfirmacao email={email} redirectPath="/forum" />}
      </form>
      <p className="aviso-legal"><a href="/recuperar-password">{t('login.esqueciPassword')}</a></p>
    </section>
  )
}
