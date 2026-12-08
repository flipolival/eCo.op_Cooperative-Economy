import type { Metadata } from 'next'
import InformacaoProdutores from '@/components/InformacaoProdutores'

export const metadata: Metadata = {
  title: 'Como começar o teu negócio',
}

export default function Page() {
  return <InformacaoProdutores pagina="comecar" />
}
