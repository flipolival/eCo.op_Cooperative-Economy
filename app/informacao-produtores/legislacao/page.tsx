import type { Metadata } from 'next'
import InformacaoProdutores from '@/components/InformacaoProdutores'

export const metadata: Metadata = {
  title: 'Legislação aplicável',
}

export default function Page() {
  return <InformacaoProdutores pagina="legislacao" />
}
