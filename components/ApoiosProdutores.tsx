'use client'

import Link from 'next/link'
import { useLocale } from '@/lib/i18n'

/**
 * Página "Apoios e vias de financiamento": resumo dos apoios à produção por
 * território (PEPAC no continente, na Madeira e nos Açores), da cooperação
 * entre produtores e do crédito para a economia social.
 *
 * O conteúdo vem das chaves ap.* (pt/en/es), consultadas em fontes oficiais em
 * dezembro de 2026. Não se indicam montantes nem prazos, porque mudam: a página
 * remete para os avisos em vigor. Ao atualizar um texto, atualizar os três
 * idiomas e confirmar a fonte. Os títulos dos blocos reutilizam guia.rotulo.*.
 */

type Tema = {
  id: 'continente' | 'madeira' | 'acores' | 'cooperacao' | 'credito'
  saber: number // pontos em ap.<id>.p1..pN
  ligacoes: string[] // URLs; o texto de cada uma é ap.<id>.l1..lN (começando por "/" = página interna)
}

const TEMAS: Tema[] = [
  {
    id: 'continente',
    saber: 4,
    ligacoes: ['https://pepacc.pt/', 'https://www.gpp.pt/index.php/pepac/pepac-candidaturas'],
  },
  {
    id: 'madeira',
    saber: 4,
    ligacoes: ['https://pepac.madeira.gov.pt/'],
  },
  {
    id: 'acores',
    saber: 3,
    ligacoes: ['https://portal.azores.gov.pt/web/drdr/pepac', 'https://diariodarepublica.pt/dr/detalhe/portaria/93-2026-1160007175'],
  },
  {
    id: 'cooperacao',
    saber: 2,
    ligacoes: ['/informacao-produtores/comecar-negocio'],
  },
  {
    id: 'credito',
    saber: 3,
    ligacoes: [
      'https://www.cgd.pt/Empresas/Investimento-Capitalizacao/Pages/Social-Investe.aspx',
      'https://www.cgd.pt/Empresas/Investimento-Capitalizacao/Pages/Linha-Caixa-BPF-Habitacao.aspx',
      'https://www.cases.pt',
    ],
  },
]

const cartao = {
  background: 'white',
  border: '1px solid var(--borda)',
  borderRadius: 'var(--radius-md)',
  padding: '1rem 1.25rem',
  marginTop: '1rem',
} as const

const subtitulo = { margin: '1rem 0 0.3rem', fontSize: '1rem', color: 'var(--verde-escuro)' } as const

const intervalo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

export default function ApoiosProdutores() {
  const { t } = useLocale()

  return (
    <>
      <p>{t('ap.intro')}</p>

      <p style={{ background: 'var(--aviso-bg)', color: 'var(--aviso)', borderRadius: 'var(--radius-sm)', padding: '0.6rem 0.9rem', fontSize: '0.9rem' }}>
        {t('ap.aviso')}
      </p>

      <div style={cartao}>
        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
          {TEMAS.map((tema) => (
            <li key={tema.id} style={{ marginBottom: '0.35rem' }}>
              <a href={`#${tema.id}`}>
                <strong>{t(`ap.${tema.id}.titulo`)}</strong>
              </a>
            </li>
          ))}
        </ul>
      </div>

      {TEMAS.map((tema) => (
        <section key={tema.id} id={tema.id} style={{ ...cartao, scrollMarginTop: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>{t(`ap.${tema.id}.titulo`)}</h2>
          <p>{t(`ap.${tema.id}.oque`)}</p>

          <h3 style={subtitulo}>{t('guia.rotulo.saber')}</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {intervalo(tema.saber).map((n) => (
              <li key={n} style={{ marginBottom: '0.3rem' }}>{t(`ap.${tema.id}.p${n}`)}</li>
            ))}
          </ul>

          <h3 style={subtitulo}>{t('guia.rotulo.ligacoes')}</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {tema.ligacoes.map((href, i) => (
              <li key={href} style={{ marginBottom: '0.3rem' }}>
                {href.startsWith('/') ? (
                  <Link href={href}>{t(`ap.${tema.id}.l${i + 1}`)}</Link>
                ) : (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {t(`ap.${tema.id}.l${i + 1}`)}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
