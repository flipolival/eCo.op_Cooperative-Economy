'use client'

import Link from 'next/link'
import { useLocale } from '@/lib/i18n'

/**
 * Página "Legislação aplicável": resumo, por tema, das regras principais para
 * quem produz e vende alimentos em Portugal (continente, Açores e Madeira).
 *
 * O conteúdo vem das chaves leg.* (pt/en/es), confirmadas em fontes oficiais
 * (Diário da República, EUR-Lex, DGAV, ASAE, Jornal Oficial da Madeira) em
 * dezembro de 2026. Ao atualizar um texto, atualizar os três idiomas e
 * confirmar a fonte. Os títulos dos blocos de pontos e de ligações reutilizam
 * guia.rotulo.* do guia "Como começar o teu negócio".
 */

type Tema = {
  id: 'alimentar' | 'pequenas' | 'mercados' | 'organizacao' | 'regioes'
  saber: number // pontos em leg.<id>.p1..pN
  ligacoes: string[] // URLs; o texto de cada uma é leg.<id>.l1..lN (começando por "/" = página interna)
}

const TEMAS: Tema[] = [
  {
    id: 'alimentar',
    saber: 4,
    ligacoes: [
      'https://eur-lex.europa.eu/eli/reg/2002/178/oj',
      'https://eur-lex.europa.eu/eli/reg/2004/852/oj',
      'https://eur-lex.europa.eu/eli/reg/2004/853/oj',
      'https://eur-lex.europa.eu/eli/reg/2011/1169/oj',
    ],
  },
  {
    id: 'pequenas',
    saber: 5,
    ligacoes: [
      'https://diariodarepublica.pt/dr/detalhe/portaria/74-2014-571960',
      'https://diariodarepublica.pt/dr/detalhe/portaria/333-2026-1155188970',
      'https://www.dgav.pt/alimentos/conteudo/generos-alimenticios/iniciar-uma-empresa-alimentar/comercializacao-de-pequenas-quantidades/produtos-da-pesca/',
    ],
  },
  {
    id: 'mercados',
    saber: 3,
    ligacoes: [
      'https://diariodarepublica.pt/dr/detalhe/decreto-lei/85-2015-67250270',
      'https://www.gov.pt/guias/mercado-local-de-produtores-por-entidade-privada',
    ],
  },
  {
    id: 'organizacao',
    saber: 3,
    ligacoes: [
      '/informacao-produtores/comecar-negocio',
      'https://data.dre.pt/eli/port/298/2019/09/09/p/dre',
      'https://diariodarepublica.pt/dr/detalhe/lei/119-2015-70139955',
    ],
  },
  {
    id: 'regioes',
    saber: 2,
    ligacoes: [
      'https://joram.madeira.gov.pt/joram/1serie/Ano%20de%202020/ISerie-145-2020-08-03sup2.pdf',
      'https://www.madeira.gov.pt//Portals/60/Imagens/Projetos/DR%20DLR%2028-2021-M%20-%20Reestrutura%20Marca%20Produto%20Madeira.pdf',
      'https://iama.azores.gov.pt/wp-content/uploads/2025/08/512-II-Despacho-2025-03-07.pdf',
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

export default function LegislacaoProdutores() {
  const { t } = useLocale()

  return (
    <>
      <p>{t('leg.intro')}</p>

      <p style={{ background: 'var(--aviso-bg)', color: 'var(--aviso)', borderRadius: 'var(--radius-sm)', padding: '0.6rem 0.9rem', fontSize: '0.9rem' }}>
        {t('leg.aviso')}
      </p>

      <div style={cartao}>
        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
          {TEMAS.map((tema) => (
            <li key={tema.id} style={{ marginBottom: '0.35rem' }}>
              <a href={`#${tema.id}`}>
                <strong>{t(`leg.${tema.id}.titulo`)}</strong>
              </a>
            </li>
          ))}
        </ul>
      </div>

      {TEMAS.map((tema) => (
        <section key={tema.id} id={tema.id} style={{ ...cartao, scrollMarginTop: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>{t(`leg.${tema.id}.titulo`)}</h2>
          <p>{t(`leg.${tema.id}.oque`)}</p>

          <h3 style={subtitulo}>{t('guia.rotulo.saber')}</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {intervalo(tema.saber).map((n) => (
              <li key={n} style={{ marginBottom: '0.3rem' }}>{t(`leg.${tema.id}.p${n}`)}</li>
            ))}
          </ul>

          <h3 style={subtitulo}>{t('guia.rotulo.ligacoes')}</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {tema.ligacoes.map((href, i) => (
              <li key={href} style={{ marginBottom: '0.3rem' }}>
                {href.startsWith('/') ? (
                  <Link href={href}>{t(`leg.${tema.id}.l${i + 1}`)}</Link>
                ) : (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {t(`leg.${tema.id}.l${i + 1}`)}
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
