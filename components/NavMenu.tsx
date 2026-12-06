'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import SeletorIdioma from './SeletorIdioma'
import SinoNotificacoes from './SinoNotificacoes'
import MensagensCabecalho from './MensagensCabecalho'
import {
  IconeCarrinho,
  IconeRelogio,
  IconeCaixa,
  IconeReciclagem,
  IconeConversa,
  IconeEnvelope,
  IconePessoa,
  IconeFerramentas,
  IconeJeira,
  IconeComunidade,
  IconeCooperativa,
  IconeInfo,
} from './Icones'
import Link from 'next/link'

export default function NavMenu() {
  const { t } = useLocale()
  const [autenticado, setAutenticado] = useState<boolean | null>(null)
  const [ehAdmin, setEhAdmin] = useState(false)
  const [menuMobileAberto, setMenuMobileAberto] = useState(false)
  const [seccoes, setSeccoes] = useState({ mercado: true, banco_servicos: true, biblioteca: true, cadeia_circular: true, ajudadas: true, forum: true, mensagens: true, notificacoes: true })
  const pathname = usePathname()

  function ativo(href: string) {
    return pathname === href || (href !== '/' && pathname?.startsWith(href))
  }

  // "/perfil/cooperativa" também começa por "/perfil": evita destacar os dois ao mesmo tempo.
  const perfilAtivo = ativo('/perfil') && !ativo('/perfil/cooperativa')

  useEffect(() => {
    const supabase = createClient()

    async function verificarAdmin(userId: string) {
      const { data: perfil } = await supabase
        .from('perfis')
        .select('eh_admin')
        .eq('user_id', userId)
        .maybeSingle()
      setEhAdmin(!!perfil?.eh_admin)
    }

    async function carregarSeccoes(userId: string) {
      const { data } = await supabase
        .from('preferencias_secoes')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle()

      if (data) {
        setSeccoes({
          mercado: data.mercado ?? true,
          banco_servicos: data.banco_servicos ?? true,
          biblioteca: data.biblioteca ?? true,
          cadeia_circular: data.cadeia_circular ?? true,
          ajudadas: data.ajudadas ?? true,
          forum: data.forum ?? true,
          mensagens: data.mensagens ?? true,
          notificacoes: data.notificacoes ?? true,
        })
      } else {
        setSeccoes({ mercado: true, banco_servicos: true, biblioteca: true, cadeia_circular: true, ajudadas: true, forum: true, mensagens: true, notificacoes: true })
      }
    }

    supabase.auth.getUser().then(({ data }) => {
      setAutenticado(!!data.user)
      if (data.user) {
        verificarAdmin(data.user.id)
        carregarSeccoes(data.user.id)
      }
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setAutenticado(!!session?.user)
      if (session?.user) {
        verificarAdmin(session.user.id)
        carregarSeccoes(session.user.id)
      } else {
        setEhAdmin(false)
      }
    })

    function handlePreferenciasAtualizadas() {
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) carregarSeccoes(data.user.id)
      })
    }
    window.addEventListener('preferencias-seccoes-atualizadas', handlePreferenciasAtualizadas)

    function handleTeclaEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuMobileAberto(false)
      }
    }
    document.addEventListener('keydown', handleTeclaEsc)

    return () => {
      subscription.subscription.unsubscribe()
      document.removeEventListener('keydown', handleTeclaEsc)
      window.removeEventListener('preferencias-seccoes-atualizadas', handlePreferenciasAtualizadas)
    }
  }, [])

  // Fecha o menu móvel sempre que a rota muda. Ajustado durante o render,
  // em vez de num efeito, para evitar um render extra desnecessário.
  const [pathnameAnterior, setPathnameAnterior] = useState(pathname)
  if (pathname !== pathnameAnterior) {
    setPathnameAnterior(pathname)
    setMenuMobileAberto(false)
  }

  return (
    <>
      <button
        className="nav-hamburguer"
        onClick={() => setMenuMobileAberto((v) => !v)}
        aria-expanded={menuMobileAberto}
        aria-label={t('nav.abrirMenu')}
      >
        {menuMobileAberto ? '✕' : '☰'}
      </button>

      {menuMobileAberto && (
        <div className="nav-backdrop-mobile" onClick={() => setMenuMobileAberto(false)} />
      )}

      <nav className={menuMobileAberto ? 'aberto' : ''}>
        {seccoes.mercado && (
          <Link href="/produtos" aria-current={ativo('/produtos') ? 'page' : undefined}><IconeCarrinho /> {t('nav.mercado')}</Link>
        )}

        {seccoes.banco_servicos && (
          <Link href="/banco-servicos" aria-current={ativo('/banco-servicos') ? 'page' : undefined}><IconeRelogio /> {t('nav.bancoServicos')}</Link>
        )}
        {seccoes.biblioteca && (
          <Link href="/biblioteca" aria-current={ativo('/biblioteca') ? 'page' : undefined}><IconeCaixa /> {t('nav.biblioteca')}</Link>
        )}
        {seccoes.cadeia_circular && (
          <Link href="/cadeia-circular" aria-current={ativo('/cadeia-circular') ? 'page' : undefined}><IconeReciclagem /> {t('nav.roteiro')}</Link>
        )}
        {seccoes.ajudadas && (
          <Link href="/ajudadas" aria-current={ativo('/ajudadas') ? 'page' : undefined}><IconeJeira /> {t('nav.jeira')}</Link>
        )}
        {seccoes.forum && (
          <Link href="/forum" aria-current={ativo('/forum') ? 'page' : undefined}><IconeConversa /> {t('nav.forum')}</Link>
        )}
        {autenticado !== null && <hr className="nav-divisor" />}
        {autenticado && (
          <a href="/perfil" aria-current={perfilAtivo ? 'page' : undefined}><IconePessoa /> {t('nav.meuPerfil')}</a>
        )}
        {autenticado && (
          <Link href="/comunidades" aria-current={ativo('/comunidades') ? 'page' : undefined}><IconeComunidade /> {t('nav.minhasComunidades')}</Link>
        )}
        {autenticado && (
          <Link href="/perfil/cooperativa" aria-current={ativo('/perfil/cooperativa') ? 'page' : undefined}><IconeCooperativa /> {t('nav.minhasCooperativas')}</Link>
        )}
        {autenticado && seccoes.mensagens && (
          <Link href="/mensagens" aria-current={ativo('/mensagens') ? 'page' : undefined}><IconeEnvelope /> {t('nav.mensagens')}</Link>
        )}
        {autenticado && ehAdmin && (
          <a href="/admin/cooperativas" aria-current={ativo('/admin/cooperativas') ? 'page' : undefined}><IconeFerramentas /> {t('nav.admin')}</a>
        )}
        {/* Último ponto do menu. Por agora só para administradores. */}
        {autenticado && ehAdmin && (
          <Link href="/informacao-produtores" aria-current={ativo('/informacao-produtores') ? 'page' : undefined}><IconeInfo /> {t('nav.infoProdutores')}</Link>
        )}
        {!autenticado && (
          <>
            <a href="/login">{t('nav.entrar')}</a>
            <a href="/registo">{t('nav.criarConta')}</a>
          </>
        )}

        <div style={{ marginTop: '0.5rem' }}>
          <SeletorIdioma />
        </div>
      </nav>

      <div className="nav-topo-direita">
        {autenticado ? (
          <>
            {seccoes.notificacoes && <SinoNotificacoes />}
            {seccoes.mensagens && <MensagensCabecalho ativo={ativo('/mensagens')} />}
            <a href="/perfil" aria-current={perfilAtivo ? 'page' : undefined} aria-label={t('nav.meuPerfil')} title={t('nav.meuPerfil')}>
              <IconePessoa />
            </a>
          </>
        ) : (
          <>
            <a href="/login" aria-label={t('nav.entrar')} title={t('nav.entrar')}>
              <IconePessoa />
            </a>
          </>
        )}
      </div>

      <div className="bottom-nav">
        <Link href="/produtos" aria-current={ativo('/produtos') ? 'page' : undefined}><span><IconeCarrinho /></span>{t('bottomnav.mercado')}</Link>
        <Link href="/banco-servicos" aria-current={ativo('/banco-servicos') ? 'page' : undefined}><span><IconeRelogio /></span>{t('bottomnav.servicos')}</Link>
        <Link href="/biblioteca" aria-current={ativo('/biblioteca') ? 'page' : undefined}><span><IconeCaixa /></span>{t('bottomnav.coisas')}</Link>
        <Link href="/forum" aria-current={ativo('/forum') ? 'page' : undefined}><span><IconeConversa /></span>{t('bottomnav.forum')}</Link>
        <a href={autenticado ? '/perfil' : '/login'} aria-current={ativo('/perfil') ? 'page' : undefined}><span><IconePessoa /></span>{t('bottomnav.perfil')}</a>
      </div>
    </>
  )
}
