import type { Metadata } from 'next'
import InformacaoProdutores from '@/components/InformacaoProdutores'
import { exigirAdminPagina } from '@/lib/adminPagina'

// Ainda em preparação: só para administradores e fora dos motores de busca.
export const metadata: Metadata = {
  title: 'Apoios e vias de financiamento',
  robots: { index: false, follow: false },
}

export default async function Page() {
  await exigirAdminPagina()
  return <InformacaoProdutores pagina="apoios" />
}
