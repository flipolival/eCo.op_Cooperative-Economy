'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import { confirmarTrocaBoletos } from '@/lib/boletos'
import type { TrocaBoleto } from '@/lib/supabase'
import { formatarDataHora } from '@/lib/formatarData'
import { useLocale } from '@/lib/i18n'
import { mensagemDeErro } from '@/lib/erros'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

const NOMES_ESTADO: Record<string, string> = {
  pendente: 'Pendente',
  aceite: 'Aceite',
  aguarda_confirmacao: 'Aguarda confirmação',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}

export default function TrocasBoletosPage() {
  const router = useRouter()
  const { t } = useLocale()
  const { idioma } = useLocale()
  const [userId, setUserId] = useState<string | null>(null)
  const [recebidas, setRecebidas] = useState<TrocaBoleto[]>([])
  const [enviadas, setEnviadas] = useState<TrocaBoleto[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      router.push('/login')
      return
    }
    setUserId(userData.user.id)

    const { data: dataRecebidas } = await supabase
      .from('boletos_trocas')
      .select('*, boletos_servicos(*)')
      .eq('prestador_id', userData.user.id)
      .order('criado_em', { ascending: false })

    const { data: dataEnviadas } = await supabase
      .from('boletos_trocas')
      .select('*, boletos_servicos(*)')
      .eq('solicitante_id', userData.user.id)
      .order('criado_em', { ascending: false })

    let listaRecebidas = (dataRecebidas as unknown as TrocaBoleto[]) || []
    let listaEnviadas = (dataEnviadas as unknown as TrocaBoleto[]) || []

    const idsRecebidas = [...new Set(listaRecebidas.map((t) => t.solicitante_id))]
    const idsEnviadas = [...new Set(listaEnviadas.map((t) => t.prestador_id))]
    const todosIds = [...new Set([...idsRecebidas, ...idsEnviadas])]

    if (todosIds.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', todosIds)
      const mapa = indexarPorUserId(perfis)
      listaRecebidas = listaRecebidas.map((t) => ({ ...t, perfilSolicitante: mapa.get(t.solicitante_id) }))
      listaEnviadas = listaEnviadas.map((t) => ({ ...t, perfilPrestador: mapa.get(t.prestador_id) }))
    }

    setRecebidas(listaRecebidas)
    setEnviadas(listaEnviadas)
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function atualizarEstado(troca: TrocaBoleto, novoEstado: string) {
    const supabase = createClient()
    setErro('')

    if (novoEstado === 'concluida' && troca.estado === 'aguarda_confirmacao') {
      // Confirmar a receção cobra o custo guardado na troca e muda o estado
      // numa só transação, no servidor: o browser já não escolhe o valor.
      try {
        await confirmarTrocaBoletos(troca.id)
      } catch (e) {
        setErro(mensagemDeErro(e, t('erro.confirmarTroca')))
        return
      }
    } else {
      const { error } = await supabase
        .from('boletos_trocas')
        .update({ estado: novoEstado, atualizado_em: new Date().toISOString() })
        .eq('id', troca.id)

      if (error) {
        setErro(mensagemDeErro(error, t('erro.confirmarTroca')))
        return
      }
    }

    const outroUserId = userId === troca.prestador_id ? troca.solicitante_id : troca.prestador_id
    await enviarNotificacao({
      userId: outroUserId,
      tipo: 'estado_troca_boletos',
      titulo: 'Atualização de uma troca no Banco de Boletos',
      mensagem: `A troca de "${troca.boletos_servicos?.titulo || 'serviço'}" está agora: ${NOMES_ESTADO[novoEstado] || novoEstado}.`,
      link: '/banco-boletos/trocas',
    })

    await carregar()
  }

  if (loading) return <p>{t('segmao.aCarregar')}</p>

  return (
    <section className="dashboard">
      <div className="forum-header">
        <h1>{t('bst.titulo')}</h1>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      <h2>Pedidos recebidos (és o prestador)</h2>
      {recebidas.length === 0 && <p className="empty-state">{t('bibe.aindaNaoRecebeste')}</p>}
      <ul className="dashboard-produtos-lista">
        {recebidas.map((troca) => (
          <li key={troca.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{troca.boletos_servicos?.titulo}</strong> — {troca.horas}h
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  De: <a href={`/utilizadores/${troca.solicitante_id}`}>{troca.perfilSolicitante?.nome_exibicao || 'Utilizador'}</a> · {formatarDataHora(troca.criado_em, idioma)}
                </p>
                {troca.mensagem && <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>&quot;{troca.mensagem}&quot;</p>}
              </div>
              <span className="forum-categoria-badge">{NOMES_ESTADO[troca.estado] || troca.estado}</span>
            </div>
            {troca.estado === 'pendente' && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" onClick={() => atualizarEstado(troca, 'aceite')}>{t('jeira.aceitar')}</button>
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(troca, 'cancelada')}>{t('jeira.recusar')}</button>
              </div>
            )}
            {troca.estado === 'aceite' && (
              <button className="btn btn-primary" onClick={() => atualizarEstado(troca, 'aguarda_confirmacao')}>{t('bst.marcarConcluida')}</button>
            )}
            {troca.estado === 'aguarda_confirmacao' && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                {t('bibe.aguardaRececao')}
              </p>
            )}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: '2rem' }}>Pedidos que fizeste</h2>
      {enviadas.length === 0 && <p className="empty-state">{t('bst.aindaNaoPediste')}</p>}
      <ul className="dashboard-produtos-lista">
        {enviadas.map((troca) => (
          <li key={troca.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{troca.boletos_servicos?.titulo}</strong> — {troca.horas}h
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  De: <a href={`/utilizadores/${troca.prestador_id}`}>{troca.perfilPrestador?.nome_exibicao || 'Utilizador'}</a> · {formatarDataHora(troca.criado_em, idioma)}
                </p>
              </div>
              <span className="forum-categoria-badge">{NOMES_ESTADO[troca.estado] || troca.estado}</span>
            </div>
            {(troca.estado === 'pendente' || troca.estado === 'aceite' || troca.estado === 'aguarda_confirmacao') && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {troca.estado === 'aguarda_confirmacao' && (
                  <button className="btn btn-primary" onClick={() => atualizarEstado(troca, 'concluida')}>
                    {t('bst.confirmarRecebi')}
                  </button>
                )}
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(troca, 'cancelada')}>
                  {t('jeira.cancelar')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
