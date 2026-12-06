import type { Metadata, Viewport } from 'next'
import { connection } from 'next/server'
import { Fraunces, Inter } from 'next/font/google'

import './globals.css'
import NavMenu from '@/components/NavMenu'
import RegistoServiceWorker from '@/components/RegistoServiceWorker'
import AvisoAtivarPush from '@/components/AvisoAtivarPush'
import BotaoVoltar from '@/components/BotaoVoltar'
import RodapeApp from '@/components/RodapeApp'
import ChatbotAjuda from '@/components/ChatbotAjuda'
import { LocaleProvider } from '@/lib/i18n'
import { URL_SITE } from '@/lib/metadados'
import Link from 'next/link'
import Image from 'next/image'
import { Analytics } from '@vercel/analytics/next'

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-titulos',
  weight: ['500', '600'],
  style: ['normal', 'italic'],
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-corpo',
  display: 'swap',
})

export const metadata: Metadata = {
  // Base para resolver endereços relativos (imagens e canónicos dos cartões de partilha).
  metadataBase: new URL(URL_SITE),
  // As páginas que definem só `title: 'X'` ficam "X · eCo.op".
  title: {
    default: 'eCo.op — Uma economia ao serviço da comunidade.',
    template: '%s · eCo.op',
  },
  description: 'Uma economia ao serviço da comunidade.',
  openGraph: {
    title: 'eCo.op — Uma economia ao serviço da comunidade.',
    description: 'Mercado local, partilha de bens e serviços, entreajuda e reciclagem de materiais, ao serviço da comunidade.',
    siteName: 'eCo.op',
    locale: 'pt_PT',
    type: 'website',
    images: [{ url: '/icons/icon-512.png' }],
  },
  twitter: { card: 'summary' },
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'eCo.op',
  },
}

export const viewport: Viewport = {
  themeColor: '#4d5f4f',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Renderiza todas as páginas por pedido: o nonce do CSP (proxy.ts) é novo em
  // cada pedido e não pode ficar "gravado" numa página pré-gerada no build.
  await connection()

  return (
    <html data-scroll-behavior="smooth" lang="pt" suppressHydrationWarning className={`${fraunces.variable} ${inter.variable}`}>
      <body>
        <LocaleProvider>
          <RegistoServiceWorker />
          <div className="cabecalho-wrapper">
            <header className="site-header">
              <Link href="/" className="logo" style={{ display: 'flex', alignItems: 'center', alignSelf: 'center' }}>
                <Image src="/logo.png" alt="Logo eCo.op" width={520} height={463} style={{ height: '5.6rem', width: 'auto' }} priority />
              </Link>
              <NavMenu />
            </header>
            <BotaoVoltar />
          </div>
          <AvisoAtivarPush />
          <main>
            {children}
          </main>
          <RodapeApp />
          <ChatbotAjuda />
        </LocaleProvider>
        {/* Estatísticas de visitas da Vercel (sem cookies). Ver o painel em vercel.com > projeto > Analytics. */}
        <Analytics />
      </body>
    </html>
  )
}
