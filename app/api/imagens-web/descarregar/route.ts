import { NextRequest, NextResponse } from 'next/server'
import { exigirUtilizador } from '@/lib/sessao'
import { dentroDoLimite, respostaLimite } from '@/lib/limiteTaxa'
import { erroServidor } from '@/lib/erroServidor'

const MAX_BYTES = 10 * 1024 * 1024
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
// Os endereços da API vêm ora de cdn.pixabay.com, ora de pixabay.com/get/...
// (que redireciona para o CDN). Só estes dois servidores são aceites.
const HOSTS = ['cdn.pixabay.com', 'pixabay.com']
const MAX_REDIRECIONAMENTOS = 3

function urlPermitido(u: URL): boolean {
  return u.protocol === 'https:' && HOSTS.includes(u.hostname) && !u.port && !u.username && !u.password
}

// GET /api/imagens-web/descarregar?url=https://cdn.pixabay.com/...
// Descarrega a imagem escolhida e devolve-a ao browser, que a trata como uma
// foto normal (o Pixabay não permite usar as imagens diretamente nos
// anúncios, têm de ser guardadas no nosso armazenamento). Só aceita o
// servidores de imagens do Pixabay e valida cada redirecionamento (evita SSRF).
export async function GET(request: NextRequest) {
  const auth = await exigirUtilizador()
  if ('erro' in auth) return auth.erro

  let alvo: URL
  try {
    alvo = new URL(new URL(request.url).searchParams.get('url') || '')
  } catch {
    return NextResponse.json({ error: 'Endereço inválido.' }, { status: 400 })
  }
  if (!urlPermitido(alvo)) {
    return NextResponse.json({ error: 'Só se aceitam imagens do Pixabay.' }, { status: 400 })
  }

  if (!(await dentroDoLimite(auth.servico, `imagens-web-dl:user:${auth.user.id}`, 120, 3600, { falharFechado: true }))) {
    return respostaLimite()
  }

  try {
    let resposta = await fetch(alvo, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
    for (let i = 0; resposta.status >= 300 && resposta.status < 400; i++) {
      const destino = resposta.headers.get('location')
      let proximo: URL | null = null
      try {
        proximo = destino ? new URL(destino, alvo) : null
      } catch {
        proximo = null
      }
      if (i >= MAX_REDIRECIONAMENTOS || !proximo || !urlPermitido(proximo)) {
        return NextResponse.json({ error: 'Só se aceitam imagens do Pixabay.' }, { status: 400 })
      }
      alvo = proximo
      resposta = await fetch(alvo, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
    }
    if (!resposta.ok) {
      return erroServidor('imagens-web-dl', `Pixabay respondeu ${resposta.status}`, 'Não foi possível obter a imagem.', 502)
    }
    const tipo = (resposta.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!TIPOS.includes(tipo)) {
      return NextResponse.json({ error: 'Tipo de imagem não suportado.' }, { status: 415 })
    }
    const declarado = Number(resposta.headers.get('content-length') || 0)
    if (declarado > MAX_BYTES) {
      return NextResponse.json({ error: 'A imagem é demasiado grande.' }, { status: 413 })
    }
    const bytes = await resposta.arrayBuffer()
    if (bytes.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: 'A imagem é demasiado grande.' }, { status: 413 })
    }
    return new NextResponse(bytes, {
      headers: { 'Content-Type': tipo, 'Cache-Control': 'private, no-store' },
    })
  } catch (e) {
    return erroServidor('imagens-web-dl', e, 'Não foi possível obter a imagem.', 502)
  }
}
