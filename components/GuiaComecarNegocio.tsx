'use client'

import Link from 'next/link'
import { useLocale } from '@/lib/i18n'

/**
 * Guia "Como começar o teu negócio": compara quatro formas de se organizar
 * (associação, cooperativa, pequena empresa, organização de produtores).
 *
 * O conteúdo vem das chaves guia.* (pt/en/es) e foi confirmado em fontes
 * oficiais (gov.pt, Diário da República, Jornal Oficial da Madeira, CASES,
 * Centro de Formalidades de Empresas do Funchal). Os preços não são indicados
 * de propósito, porque mudam: o guia remete para a entidade responsável.
 * Ao atualizar um texto, atualizar os três idiomas e confirmar a fonte.
 */

type Forma = {
  id: 'associacao' | 'cooperativa' | 'empresa' | 'organizacao'
  saber: number // quantos pontos em "O que precisas de saber" (guia.<id>.p1..pN)
  passos: number // quantos passos (guia.<id>.s1..sN)
  recomendacao?: boolean // mostra o bloco "Recomendação" (guia.<id>.recomendacao) antes das ligações
  ligacoes: string[] // URLs oficiais; o texto de cada uma é guia.<id>.l1..lN
}

const FORMAS: Forma[] = [
  {
    id: 'associacao',
    saber: 3,
    passos: 3,
    ligacoes: ['https://eportugal.gov.pt/servicos/criar-uma-associacao-na-hora'],
  },
  {
    id: 'cooperativa',
    saber: 3,
    passos: 4,
    ligacoes: [
      'https://diariodarepublica.pt/dr/detalhe/lei/119-2015-70139955',
      'https://www.gov.pt/servicos/cooperativa-requisicao-de-credencial',
      'https://www.cases.pt',
    ],
  },
  {
    id: 'empresa',
    saber: 3,
    passos: 2,
    recomendacao: true,
    ligacoes: [
      'https://www2.gov.pt/inicio/espaco-empresa/escolher-a-forma-legal-da-sua-empresa',
      'https://www.gov.pt/servicos/criar-uma-empresa-na-hora',
    ],
  },
  {
    id: 'organizacao',
    saber: 3,
    passos: 3,
    ligacoes: [
      'https://data.dre.pt/eli/port/298/2019/09/09/p/dre',
      'https://diariodarepublica.pt/dr/detalhe/portaria/141-2021-166658187',
      'https://eur-lex.europa.eu/eli/reg/2013/1308/oj',
      '/informacao-produtores/legislacao#regioes',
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

export default function GuiaComecarNegocio() {
  const { t } = useLocale()

  return (
    <>
      <p>{t('guia.intro')}</p>

      <p style={{ background: 'var(--aviso-bg)', color: 'var(--aviso)', borderRadius: 'var(--radius-sm)', padding: '0.6rem 0.9rem', fontSize: '0.9rem' }}>
        {t('guia.aviso')}
      </p>

      <div style={cartao}>
        <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>{t('guia.escolher')}</h2>
        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
          {FORMAS.map((forma) => (
            <li key={forma.id} style={{ marginBottom: '0.35rem' }}>
              <a href={`#${forma.id}`}>
                <strong>{t(`info.forma.${forma.id}`)}</strong>
              </a>
              {': '}
              {t(`guia.escolher.${forma.id}`)}
            </li>
          ))}
        </ul>
      </div>

      {FORMAS.map((forma) => (
        <section key={forma.id} id={forma.id} style={{ ...cartao, scrollMarginTop: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>{t(`info.forma.${forma.id}`)}</h2>
          <p>{t(`guia.${forma.id}.oque`)}</p>

          <h3 style={subtitulo}>{t('guia.rotulo.saber')}</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {intervalo(forma.saber).map((n) => (
              <li key={n} style={{ marginBottom: '0.3rem' }}>{t(`guia.${forma.id}.p${n}`)}</li>
            ))}
          </ul>

          <h3 style={subtitulo}>{t('guia.rotulo.passos')}</h3>
          <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {intervalo(forma.passos).map((n) => (
              <li key={n} style={{ marginBottom: '0.3rem' }}>{t(`guia.${forma.id}.s${n}`)}</li>
            ))}
          </ol>

          {forma.recomendacao && (
            <>
              <h3 style={subtitulo}>{t('guia.rotulo.recomendacao')}</h3>
              <p style={{ margin: 0 }}>{t(`guia.${forma.id}.recomendacao`)}</p>
            </>
          )}

          <h3 style={subtitulo}>{t('guia.rotulo.ligacoes')}</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {forma.ligacoes.map((href, i) => (
              <li key={href} style={{ marginBottom: '0.3rem' }}>
                {href.startsWith('/') ? (
                  <Link href={href}>{t(`guia.${forma.id}.l${i + 1}`)}</Link>
                ) : (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {t(`guia.${forma.id}.l${i + 1}`)}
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
