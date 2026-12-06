/**
 * Pesquisa de imagens na web para as publicações (fornecedor: Pexels).
 *
 * O browser nunca fala com o Pexels: a CSP só deixa o browser ligar-se a
 * 'self'/Supabase e a chave da API tem de ficar no servidor. Por isso há duas
 * rotas: /api/imagens-web (pesquisa) e /api/imagens-web/descarregar (devolve
 * os bytes de UMA imagem, para o browser a juntar às fotos como um File normal
 * e a enviar para o storage da app, como qualquer foto carregada à mão).
 */

// Único servidor de imagens que a rota de descarga aceita (evita que a rota
// seja usada para ir buscar URLs arbitrários — SSRF).
export const HOST_IMAGENS_WEB = 'images.pexels.com'

// Mesmo limite do bucket "publicacoes-fotos" (ver mensagem em fotoPublicacao.ts).
export const MAX_BYTES_IMAGEM_WEB = 10 * 1024 * 1024

export const TIPOS_IMAGEM_WEB = ['image/jpeg', 'image/png', 'image/webp'] as const

export type ImagemWeb = {
  id: string
  miniatura: string
  url: string
  autor: string
  autorUrl: string
  paginaUrl: string
  descricao: string
}

/** Devolve o URL se for https, do servidor de imagens permitido e sem credenciais/porta; senão null. */
export function urlImagemWebPermitida(valor: unknown): URL | null {
  if (typeof valor !== 'string' || valor.length > 2000) return null
  let url: URL
  try {
    url = new URL(valor)
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null
  if (url.hostname !== HOST_IMAGENS_WEB) return null
  if (url.username || url.password || url.port) return null
  return url
}

/** Termo de pesquisa limpo (2 a 80 caracteres, espaços normalizados) ou null. */
export function limparTermoImagens(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const termo = valor.replace(/\s+/g, ' ').trim()
  return termo.length >= 2 && termo.length <= 80 ? termo : null
}
