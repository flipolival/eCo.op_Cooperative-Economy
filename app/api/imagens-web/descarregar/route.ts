import { NextRequest, NextResponse } from 'next/server'
import { exigirUtilizador } from '@/lib/sessao'
import { dentroDoLimite, respostaLimite } from '@/lib/limiteTaxa'
import { MAX_BYTES_IMAGEM_WEB, TIPOS_IMAGEM_WEB, urlImagemWebPermitida } from '@/lib/imagensWeb'

/**
 * Devolve os bytes de uma imagem escolhida na pesquisa, para o browser a
 * transformar num File e a enviar para o storage da app. Só aceita URLs do
 * servidor de imagens do Pexels, sem seguir redireções, e só tipos de imagem
 * que o bucket aceita, até ao tamanho máximo do bucket.
 */
export async function GET(request: NextRequest) {
  const sessao = await exigirUtilizador()
  if (sessao.erro) return sessao.erro
  const { user, servico } = sessao

  const alvo = urlImagemWebPermitida(request.nextUrl.searchParams.get('url'))
  if (!alvo) return NextResponse.json({ error: 'Imagem inválida.' }, { status: 400 })

  if (!(await dentroDoLimite(servico, `imgweb-dl:u:${user.id}`, 40, 3600, { falharFechado: true }))) return respostaLimite()

  let resposta: Response
  try {
    resposta = await fetch(alvo, { redirect: 'error', signal: AbortSignal.timeout(10000), cache: 'no-store' })
  } catch {
    return NextResponse.json({ error: 'Não foi possível obter a imagem.' }, { status: 502 })
  }
  if (!resposta.ok) return NextResponse.json({ error: 'Não foi possível obter a imagem.' }, { status: 502 })

  const tipo = (resposta.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (!(TIPOS_IMAGEM_WEB as readonly string[]).includes(tipo)) {
    return NextResponse.json({ error: 'Tipo de imagem não suportado.' }, { status: 415 })
  }
  const declarado = Number(resposta.headers.get('content-length') || 0)
  if (declarado > MAX_BYTES_IMAGEM_WEB) return NextResponse.json({ error: 'A imagem é demasiado grande.' }, { status: 413 })

  const bytes = await resposta.arrayBuffer()
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES_IMAGEM_WEB) {
    return NextResponse.json({ error: 'A imagem é demasiado grande.' }, { status: 413 })
  }

  return new NextResponse(bytes, {
    headers: {
      'Content-Type': tipo,
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
