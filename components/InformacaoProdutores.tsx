'use client'

import Link from 'next/link'
import { useLocale } from '@/lib/i18n'

type Pagina = 'inicio' | 'comecar' | 'apoios' | 'legislacao'

const ENTRADAS = [
  { id: 'comecar', href: '/informacao-produtores/comecar-negocio' },
  { id: 'apoios', href: '/informacao-produtores/apoios-financiamento' },
  { id: 'legislacao', href: '/informacao-produtores/legislacao' },
] as const

// Formas de organização que o guia "Como começar o teu negócio" vai comparar.
const FORMAS = ['associacao', 'cooperativa', 'empresa', 'organizacao'] as const

const cartao = {
  background: 'white',
  border: '1px solid var(--borda)',
  borderRadius: 'var(--radius-md)',
  padding: '0.9rem 1.1rem',
  marginTop: '0.75rem',
} as const

/**
 * Páginas de "Informação para produtores": a página inicial reencaminha para as
 * três páginas de conteúdo. O conteúdo das três está ainda em preparação.
 */
export default function InformacaoProdutores({ pagina }: { pagina: Pagina }) {
  const { t } = useLocale()

  if (pagina === 'inicio') {
    return (
      <section className="form-page" style={{ maxWidth: 720 }}>
        <h1>{t('info.titulo')}</h1>
        <p>{t('info.intro')}</p>
        {ENTRADAS.map((entrada) => (
          <Link key={entrada.id} href={entrada.href} style={{ ...cartao, display: 'block', textDecoration: 'none', color: 'inherit' }}>
            <strong style={{ display: 'block', color: 'var(--verde-escuro)' }}>{t(`info.${entrada.id}.titulo`)}</strong>
            <span style={{ color: 'var(--texto-suave)' }}>{t(`info.${entrada.id}.desc`)}</span>
          </Link>
        ))}
      </section>
    )
  }

  return (
    <section className="form-page" style={{ maxWidth: 720 }}>
      <p style={{ marginTop: 0 }}>
        <Link href="/informacao-produtores">← {t('info.titulo')}</Link>
      </p>
      <h1>{t(`info.${pagina}.titulo`)}</h1>
      <p>{t(`info.${pagina}.desc`)}</p>

      {pagina === 'comecar' &&
        FORMAS.map((forma) => (
          <div key={forma} style={cartao}>
            <strong>{t(`info.forma.${forma}`)}</strong>
            <p style={{ margin: '0.3rem 0 0', color: 'var(--texto-suave)' }}>{t('info.emPreparacao')}</p>
          </div>
        ))}

      {pagina !== 'comecar' && <p style={{ ...cartao, color: 'var(--texto-suave)' }}>{t('info.emPreparacao')}</p>}
    </section>
  )
}
