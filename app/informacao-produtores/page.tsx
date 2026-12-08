import type { Metadata } from 'next'
import InformacaoProdutores from '@/components/InformacaoProdutores'

export const metadata: Metadata = {
  title: 'Informação para produtores',
}

export default function Page() {
  return <InformacaoProdutores pagina="inicio" />
}
