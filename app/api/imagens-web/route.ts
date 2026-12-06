import { NextRequest, NextResponse } from 'next/server'
import { exigirUtilizador } from '@/lib/sessao'
import { dentroDoLimite, respostaLimite } from '@/lib/limiteTaxa'
import { lerEnv } from '@/lib/env'
import { erroServidor } from '@/lib/erroServidor'

type HitPixabay = {
  id: number
  previewURL: string
  webformatURL: string
  user: string
  pageURL: string
  tags: string
}

// GET /api/imagens-web?q=tomates
// Procura fotos no Pixabay (licença que permite uso comercial, sem atribuição
// obrigatória). A chave fica só no servidor. Exige sessão e limita os pedidos
// por pessoa. Os resultados ficam em cache 24 h, como os termos da API pedem.
export async function GET(request: NextRequest) {
  const auth = await exigirUtilizador()
  if ('erro' in auth) return auth.erro

  const chave = lerEnv('PIXABAY_API_KEY')
  if (!chave) {
    return NextResponse.json({ error: 'A pesquisa de imagens ainda não está disponível.' }, { status: 503 })
  }

  const termo = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 100)
  if (!termo) return NextResponse.json({ imagens: [] })

  if (!(await dentroDoLimite(auth.servico, `imagens-web:user:${auth.user.id}`, 60, 3600, { falharFechado: true }))) {
    return respostaLimite()
  }

  const url = new URL('https://pixabay.com/api/')
  url.searchParams.set('key', chave)
  url.searchParams.set('q', termo)
  url.searchParams.set('image_type', 'photo')
  url.searchParams.set('safesearch', 'true')
  url.searchParams.set('per_page', '18')

  try {
    const resposta = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) })
    if (!resposta.ok) {
      return erroServidor('imagens-web', `Pixabay respondeu ${resposta.status}`, 'Não foi possível pesquisar imagens agora.', 502)
    }
    const dados = (await resposta.json()) as { hits?: HitPixabay[] }
    const imagens = (dados.hits || [])
      .filter((h) => h.previewURL && h.webformatURL)
      .map((h) => ({
        id: h.id,
        miniatura: h.previewURL,
        url: h.webformatURL,
        autor: h.user,
        pagina: h.pageURL,
        descricao: h.tags,
      }))
    return NextResponse.json({ imagens })
  } catch (e) {
    return erroServidor('imagens-web', e, 'Não foi possível pesquisar imagens agora.', 502)
  }
}
