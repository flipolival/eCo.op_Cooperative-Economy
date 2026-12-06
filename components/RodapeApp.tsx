'use client'

import { useLocale } from '@/lib/i18n'
import { useEhAdmin } from '@/lib/useEhAdmin'
import SeletorIdioma from './SeletorIdioma'
import Link from 'next/link'
import Image from 'next/image'

export default function RodapeApp() {
  const { t } = useLocale()
  // Nova organização do rodapé: por agora só para administradores.
  const ehAdmin = useEhAdmin()

  return (
    <footer className="site-footer">
      <div className="site-footer-colunas">
        <div>
          <strong>{t('footer.explorar')}</strong>
          <Link href="/produtos">{t('nav.mercado')}</Link>
          <Link href="/banco-servicos">{t('nav.bancoServicos')}</Link>
          <Link href="/biblioteca">{t('nav.biblioteca')}</Link>
          <Link href="/cadeia-circular">{t('nav.roteiro')}</Link>
          <Link href="/ajudadas">{t('nav.jeira')}</Link>
          {ehAdmin && <Link href="/forum">{t('nav.forum')}</Link>}
        </div>
        <Link href="/" className="site-footer-logo site-footer-logo--meio">
          <Image src="/logo.png" alt="Logo eCo.op" width={520} height={463} />
        </Link>
        <div>
          <strong>{ehAdmin ? t('footer.informacao') : t('footer.comunidade')}</strong>
          {!ehAdmin && <Link href="/forum">{t('nav.forum')}</Link>}
          <Link href="/como-funciona">{t('footer.comoFunciona')}</Link>
          <a href="https://tinspirar.org" target="_blank" rel="noopener noreferrer">T&apos;inspirar</a>
          <Link href="/cooperativas">{t('footer.cooperativasRegistadas')}</Link>
          {ehAdmin && <Link href="/informacao-produtores">{t('nav.infoProdutores')}</Link>}
          <Link href="/contacto">{t('footer.contacto')}</Link>
        </div>
      </div>
      <Link href="/" className="site-footer-logo site-footer-logo--fim">
        <Image src="/logo.png" alt="Logo eCo.op" width={520} height={463} />
      </Link>
      <div className="site-footer-linha-wrapper">
        <p className="site-footer-linha">{t('footer.linha')}</p>
        <SeletorIdioma className="seletor-idioma-destaque" />
      </div>
    </footer>
  )
}
