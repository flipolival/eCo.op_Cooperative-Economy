import { notFound } from 'next/navigation'
import { exigirAdmin } from '@/lib/adminSessao'

/**
 * Para páginas (componentes de servidor) ainda só para administradores:
 * quem não tiver sessão de administrador recebe "página não encontrada",
 * como se a página não existisse, e o conteúdo nem sequer é enviado.
 */
export async function exigirAdminPagina() {
  const autorizacao = await exigirAdmin()
  if (autorizacao.erro) notFound()
}
