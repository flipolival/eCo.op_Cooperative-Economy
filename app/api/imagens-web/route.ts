import { NextRequest, NextResponse } from 'next/server'
import { exigirUtilizador } from '@/lib/sessao'
import { dentroDoLimite, respostaLimite } from '@/lib/limiteTaxa'
import { lerEnv } from '@/lib/env'
import { limparTermoImagens, urlImagemWebPermitida, type ImagemWeb } from '@/lib/imagensWeb'

const POR_PAGINA = 18

type FotoPexels = {
  id?: number
  url?: string
  photographer?: string
  photographer_url?: string
  alt?: string
  src?: { medium?: string; large?: string }
}

/**
 * Pesquisa imagens no Pexels (licença que permite uso comercial, sem
 * atribuição obrigatória) para quem está a criar uma publicação.
 *
 * Exige sessão e limita os pedidos por pessoa (falha fechado: a chave da API
 * tem um limite horário partilhado por toda a app). Precisa de PEXELS_API_KEY.
 */
export async function GET(request: NextRequest) {
  const sessao = await exigirUtilizador()
  if (sessao.erro) return sessao.erro
  const { user, servico } = sessao

  const termo = limparTermoImagens(request.nextUrl.searchParams.get('q'))
  if (!termo) return NextResponse.json({ error: 'Escreve pelo menos 2 letras para pesquisar.' }, { status: 400 })
  const pagina = Math.min(Math.max(parseInt(request.nextUrl.searchParams.get('pagina') || '1', 10) || 1, 1), 10)

  const chave = lerEnv('PEXELS_API_KEY')
  if (!chave) {
    return NextResponse.json({ error: 'A pesquisa de imagens ainda não está disponível.' }, { status: 503 })
  }

  if (!(await dentroDoLimite(servico, `imgweb:u:${user.id}`, 30, 3600, { falharFechado: true }))) return respostaLimite()
  if (!(await dentroDoLimite(servico, `imgweb-dia:u:${user.id}`, 150, 86400, { falharFechado: true }))) return respostaLimite()

  const destino = new URL('https://api.pexels.com/v1/search')
  destino.searchParams.set('query', termo)
  destino.searchParams.set('per_page', String(POR_PAGINA))
  destino.searchParams.set('page', String(pagina))
  destino.searchParams.set('locale', 'pt-PT')

  let resposta: Response
  try {
    resposta = await fetch(destino, { headers: { Authorization: chave }, signal: AbortSignal.timeout(8000), cache: 'no-store' })
  } catch {
    return NextResponse.json({ error: 'Não foi possível pesquisar imagens agora. Tenta outra vez.' }, { status: 502 })
  }
  if (!resposta.ok) {
    console.error('[imagens-web] Pexels respondeu', resposta.status)
    return NextResponse.json({ error: 'Não foi possível pesquisar imagens agora. Tenta outra vez.' }, { status: 502 })
  }

  const corpo = (await resposta.json().catch(() => null)) as { photos?: FotoPexels[]; next_page?: string } | null
  const imagens: ImagemWeb[] = []
  for (const foto of corpo?.photos ?? []) {
    const miniatura = urlImagemWebPermitida(foto.src?.medium)
    const grande = urlImagemWebPermitida(foto.src?.large)
    if (!foto.id || !miniatura || !grande) continue
    imagens.push({
      id: String(foto.id),
      miniatura: miniatura.toString(),
      url: grande.toString(),
      autor: String(foto.photographer || '').slice(0, 100),
      autorUrl: typeof foto.photographer_url === 'string' && foto.photographer_url.startsWith('https://www.pexels.com/') ? foto.photographer_url : '',
      paginaUrl: typeof foto.url === 'string' && foto.url.startsWith('https://www.pexels.com/') ? foto.url : '',
      descricao: String(foto.alt || '').slice(0, 200),
    })
  }

  return NextResponse.json(
    { imagens, haMais: !!corpo?.next_page },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
}
