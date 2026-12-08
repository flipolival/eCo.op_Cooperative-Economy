import type { Metadata } from 'next'
import InformacaoProdutores from '@/components/InformacaoProdutores'

export const metadata: Metadata = {
  title: 'Apoios e vias de financiamento',
}

export default function Page() {
  return <InformacaoProdutores pagina="apoios" />
}
