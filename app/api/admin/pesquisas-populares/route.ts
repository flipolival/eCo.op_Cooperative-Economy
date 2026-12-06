import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminSessao'
import { erroServidor } from '@/lib/erroServidor'

/** Termos mais pesquisados no Mercado. Só administradores, identificados pela sessão (cookies). */
export async function GET() {
  const autorizacao = await exigirAdmin()
  if (autorizacao.erro) return autorizacao.erro
  const { supabase } = autorizacao

  const { data, error } = await supabase
    .from('pesquisas_populares')
    .select('termo, tipo, contagem, atualizado_em')
    .order('contagem', { ascending: false })
    .limit(300)

  if (error) return erroServidor('admin/pesquisas-populares', error, 'Não foi possível carregar as pesquisas.', 500)

  return NextResponse.json({ pesquisas: data || [] })
}
