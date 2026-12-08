import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { URL_SITE } from '@/lib/metadados'

// Regenera-se de hora a hora (não a cada pedido).
export const revalidate = 3600

const POR_TABELA = 1000

/** Páginas fixas, públicas. */
const PAGINAS = ['', '/sobre', '/como-funciona', '/contacto', '/produtos', '/cooperativas', '/informacao-produtores', '/informacao-produtores/comecar-negocio', '/informacao-produtores/apoios-financiamento', '/informacao-produtores/legislacao']

/** Tabelas com página pública de detalhe, e o filtro que deixa só o que está visível. */
const DETALHES: Array<{ tabela: string; rota: string; filtro?: [string, boolean] }> = [
  { tabela: 'produtos', rota: '/produtos', filtro: ['ativo', true] },
  { tabela: 'produtores', rota: '/produtores', filtro: ['aprovado', true] },
  { tabela: 'cooperativas', rota: '/cooperativas' },
  { tabela: 'boletos_servicos', rota: '/banco-servicos', filtro: ['ativo', true] },
  { tabela: 'biblioteca_itens', rota: '/biblioteca', filtro: ['disponivel', true] },
  { tabela: 'materiais_circulares', rota: '/cadeia-circular', filtro: ['ativo', true] },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entradas: MetadataRoute.Sitemap = PAGINAS.map((caminho) => ({ url: `${URL_SITE}${caminho}` }))

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !chave) return entradas

  // Cliente anónimo, sem sessão: só entra no sitemap o que um visitante sem conta
  // pode ler (a RLS decide). Se uma tabela não for legível, simplesmente não entra.
  const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })

  await Promise.all(
    DETALHES.map(async ({ tabela, rota, filtro }) => {
      try {
        let consulta = supabase.from(tabela).select('id')
        if (filtro) consulta = consulta.eq(filtro[0], filtro[1])
        const { data, error } = await consulta.limit(POR_TABELA)
        if (error || !data) return
        for (const linha of data as Array<{ id: string }>) entradas.push({ url: `${URL_SITE}${rota}/${linha.id}` })
      } catch {
        // falha de rede ou tabela inacessível: o resto do sitemap continua
      }
    })
  )

  return entradas
}
