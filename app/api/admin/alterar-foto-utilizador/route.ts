import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminSessao'
import { erroServidor } from '@/lib/erroServidor'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'

const TIPOS_PERMITIDOS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const TAMANHO_MAXIMO = 5 * 1024 * 1024 // igual ao limite do bucket "avatares"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Um administrador muda ou remove a foto de perfil de outro utilizador.
 * Corpo: multipart/form-data com `user_id` e, para mudar, `foto` (imagem).
 * Sem `foto`, a foto atual é removida. Só administradores (perfis.eh_admin).
 *
 * A RLS de "perfis" só deixa cada pessoa alterar a sua linha, por isso a escrita
 * é feita aqui, com o cliente de serviço, depois de confirmar o administrador.
 */
export async function POST(request: NextRequest) {
  const autorizacao = await exigirAdmin()
  if (autorizacao.erro) return autorizacao.erro
  const { supabase } = autorizacao

  let formulario: FormData
  try {
    formulario = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  const userId = formulario.get('user_id')
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    return NextResponse.json({ error: 'Utilizador em falta.' }, { status: 400 })
  }

  const foto = formulario.get('foto')
  const ficheiro = foto instanceof File && foto.size > 0 ? foto : null
  if (ficheiro) {
    if (!TIPOS_PERMITIDOS[ficheiro.type]) {
      return NextResponse.json({ error: 'Formato de imagem não suportado (JPG, PNG, WebP ou GIF).' }, { status: 400 })
    }
    if (ficheiro.size > TAMANHO_MAXIMO) {
      return NextResponse.json({ error: 'A imagem tem mais de 5 MB.' }, { status: 400 })
    }
  }

  const { data: perfil } = await supabase.from('perfis').select('foto_url').eq('user_id', userId).maybeSingle()
  if (!perfil) return NextResponse.json({ error: 'O utilizador não existe.' }, { status: 404 })

  const { data: produtor } = await supabase.from('produtores').select('foto_url').eq('user_id', userId).maybeSingle()

  let novoUrl: string | null = null
  if (ficheiro) {
    const caminho = `${userId}/${Date.now()}.${TIPOS_PERMITIDOS[ficheiro.type]}`
    const { error: erroUpload } = await supabase.storage
      .from('avatares')
      .upload(caminho, ficheiro, { contentType: ficheiro.type })
    if (erroUpload) return erroServidor('admin/alterar-foto-utilizador/upload', erroUpload, 'Não foi possível enviar a foto.')
    novoUrl = supabase.storage.from('avatares').getPublicUrl(caminho).data.publicUrl
  }

  const { error: erroPerfil } = await supabase.from('perfis').update({ foto_url: novoUrl }).eq('user_id', userId)
  if (erroPerfil) {
    // O ficheiro novo já foi enviado: não o deixar órfão.
    await removerFicheirosPorUrl(supabase, [novoUrl])
    return erroServidor('admin/alterar-foto-utilizador/perfil', erroPerfil, 'Não foi possível guardar a foto.')
  }

  // A foto do produtor/prestador acompanha a do perfil (como em "Editar perfil").
  if (produtor) await supabase.from('produtores').update({ foto_url: novoUrl }).eq('user_id', userId)

  // As fotos anteriores deixam de ser usadas.
  await removerFicheirosPorUrl(supabase, [perfil.foto_url, produtor?.foto_url], [novoUrl])

  return NextResponse.json({ ok: true, foto_url: novoUrl })
}
