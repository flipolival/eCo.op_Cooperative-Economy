'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/lib/i18n'
import { categorizarPesquisa, type CategoriaPesquisa } from '@/lib/pesquisaGeral'
import {
  IconeCarrinho,
  IconeRelogio,
  IconeCaixa,
  IconeReciclagem,
  IconeConversa,
  IconeJeira,
} from '@/components/Icones'

export default function HomePage() {
  const { t } = useLocale()
  const router = useRouter()
  const [termo, setTermo] = useState('')
  const [opcoes, setOpcoes] = useState<CategoriaPesquisa[] | null>(null)

  const SECCOES = [
    { href: '/produtos', titulo: t('home.seccoes.mercado.titulo'), icone: <IconeCarrinho /> },
    { href: '/banco-servicos', titulo: t('home.seccoes.banco.titulo'), icone: <IconeRelogio /> },
    { href: '/biblioteca', titulo: t('home.seccoes.biblioteca.titulo'), icone: <IconeCaixa /> },
    { href: '/cadeia-circular', titulo: t('home.seccoes.roteiro.titulo'), icone: <IconeReciclagem /> },
    { href: '/ajudadas', titulo: t('home.seccoes.jeira.titulo'), icone: <IconeJeira /> },
    { href: '/forum', titulo: t('home.forum.titulo'), icone: <IconeConversa /> },
  ]

  function irPara(categoria: CategoriaPesquisa) {
    const termoLimpo = termo.trim()
    const destino = categoria.suportaPesquisaUrl && termoLimpo
      ? `${categoria.href}?pesquisa=${encodeURIComponent(termoLimpo)}`
      : categoria.href
    router.push(destino)
  }

  function submeterPesquisa(e: React.FormEvent) {
    e.preventDefault()
    const encontradas = categorizarPesquisa(termo)
    if (encontradas.length === 1) {
      irPara(encontradas[0])
      return
    }
    setOpcoes(encontradas)
  }

  return (
    <>
      <section className="hero home-hero">
        <h1>{t('home.hero.titulo')}</h1>
        <p>{t('home.hero.texto')}</p>
      </section>

      <section className="how-it-works home-seccoes">
        <h2>{t('home.seccoes.titulo')}</h2>
        <div className="secoes-grid">
          {SECCOES.map((secao) => (
            <a key={secao.href} href={secao.href} className="secao-card">
              <h3>
                <span className="secao-card-icone">{secao.icone}</span>
                {secao.titulo}
              </h3>
            </a>
          ))}
        </div>
      </section>

      <section className="pesquisa-geral home-pesquisa">
        <h2>{t('home.pesquisa.titulo')}</h2>
        <form onSubmit={submeterPesquisa}>
          <input
            type="text"
            value={termo}
            onChange={(e) => {
              setTermo(e.target.value)
              setOpcoes(null)
            }}
            placeholder={t('home.pesquisa.placeholder')}
          />
          <button type="submit" className="btn btn-primary">{t('home.pesquisa.botao')}</button>
        </form>

        {opcoes && opcoes.length === 0 && (
          <p className="form-mensagem" style={{ marginTop: '1rem' }}>{t('home.pesquisa.semResultado')}</p>
        )}

        {opcoes && opcoes.length > 1 && (
          <div style={{ marginTop: '1rem' }}>
            <p style={{ margin: '0 0 0.75rem' }}>{t('home.pesquisa.escolheOnde')}</p>
            <div className="botoes-acao-grupo" style={{ justifyContent: 'center', margin: '0 auto' }}>
              {opcoes.map((categoria) => (
                <button key={categoria.valor} type="button" className="btn btn-secondary" onClick={() => irPara(categoria)}>
                  {categoria.nome}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="home-comunidade">
        <h2>{t('home.comunidade.titulo')}</h2>
        <p>{t('home.comunidade.texto')}</p>
        <p>{t('home.comunidade.cooperativas')}</p>
        <a href="/comunidades" className="btn btn-primary">{t('home.comunidade.botao')}</a>
      </section>

      <section className="about home-sobre">
        <div className="home-sobre-texto">
          <h2>{t('home.inicio.titulo')}</h2>
          <p>{t('home.inicio.texto')}</p>
          <a href="/sobre" className="btn btn-secondary">{t('home.saberMais')}</a>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/foto-inicio.jpg" alt={t('home.inicio.fotoAlt')} className="home-sobre-foto" loading="lazy" />
      </section>
    </>
  )
}
