'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import { confirmarTrocaCircular } from '@/lib/boletos'
import type { TrocaCircular } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { formatarDataHora } from '@/lib/formatarData'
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

const NOMES_METODO: Record<string, string> = {
  dinheiro: 'Dinheiro',
  boletos: 'Boletos',
  doacao: 'Doação',
}

export default function TrocasCadeiaCircularPage() {
  const router = useRouter()
  const { t, idioma } = useLocale()
  const NOMES_ESTADO_T: Record<string, string> = { pendente: t('rmt.pendente'), aceite: t('rmt.aceite'), aguarda_confirmacao: t('rmt.aguardaConfirmacao'), concluida: t('rmt.concluida'), cancelada: t('rmt.cancelada') }
  const NOMES_METODO_T: Record<string, string> = { dinheiro: t('rmt.dinheiro'), boletos: t('rmt.boletos'), doacao: t('rmt.doacao') }
  const [userId, setUserId] = useState<string | null>(null)
  const [recebidas, setRecebidas] = useState<TrocaCircular[]>([])
  const [enviadas, setEnviadas] = useState<TrocaCircular[]>([])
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
      .from('trocas_circulares')
      .select('*, materiais_circulares(*)')
      .eq('publicador_id', userData.user.id)
      .order('criado_em', { ascending: false })

    const { data: dataEnviadas } = await supabase
      .from('trocas_circulares')
      .select('*, materiais_circulares(*)')
      .eq('solicitante_id', userData.user.id)
      .order('criado_em', { ascending: false })

    let listaRecebidas = (dataRecebidas as unknown as TrocaCircular[]) || []
    let listaEnviadas = (dataEnviadas as unknown as TrocaCircular[]) || []

    const idsRecebidas = [...new Set(listaRecebidas.map((t) => t.solicitante_id))]
    const idsEnviadas = [...new Set(listaEnviadas.map((t) => t.publicador_id))]
    const todosIds = [...new Set([...idsRecebidas, ...idsEnviadas])]

    if (todosIds.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', todosIds)
      const mapa = indexarPorUserId(perfis)
      listaRecebidas = listaRecebidas.map((t) => ({ ...t, perfilSolicitante: mapa.get(t.solicitante_id) }))
      listaEnviadas = listaEnviadas.map((t) => ({ ...t, perfilPublicador: mapa.get(t.publicador_id) }))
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

  async function atualizarEstado(troca: TrocaCircular, novoEstado: string) {
    const supabase = createClient()
    setErro('')

    if (novoEstado === 'concluida' && troca.estado === 'aguarda_confirmacao') {
      // Confirmar a receção cobra o custo guardado na troca (só se o método
      // for boletos) e muda o estado numa só transação, no servidor.
      try {
        await confirmarTrocaCircular(troca.id)
      } catch (e) {
        setErro(mensagemDeErro(e, t('erro.confirmarTroca')))
        return
      }
    } else {
      const { error } = await supabase
        .from('trocas_circulares')
        .update({ estado: novoEstado, atualizado_em: new Date().toISOString() })
        .eq('id', troca.id)

      if (error) {
        setErro(mensagemDeErro(error, t('erro.confirmarTroca')))
        return
      }
    }

    const outroUserId = userId === troca.publicador_id ? troca.solicitante_id : troca.publicador_id
    await enviarNotificacao({
      userId: outroUserId,
      tipo: 'estado_troca_circular',
      titulo: 'Atualização de uma troca no Roteiro de Materiais',
      mensagem: `O pedido de "${troca.materiais_circulares?.titulo || 'material'}" está agora: ${NOMES_ESTADO_T[novoEstado] || novoEstado}.`,
      link: '/cadeia-circular/trocas',
    })

    await carregar()
  }

  if (loading) return <p>{t('rmt.aCarregar')}</p>

  return (
    <section className="dashboard">
      <div className="forum-header">
        <h1>{t('rmt.titulo')}</h1>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      <h2>{t('rmt.pedidosRecebidos')}</h2>
      {recebidas.length === 0 && <p className="empty-state">{t('rmt.aindaNaoRecebeste')}</p>}
      <ul className="dashboard-produtos-lista">
        {recebidas.map((troca) => (
          <li key={troca.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{troca.materiais_circulares?.titulo}</strong>
                {troca.quantidade != null && <> — {troca.quantidade} {troca.materiais_circulares?.unidade}</>}
                {' '}· {NOMES_METODO_T[troca.metodo_pagamento] || troca.metodo_pagamento}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('rmt.de')}: <a href={`/utilizadores/${troca.solicitante_id}`}>{troca.perfilSolicitante?.nome_exibicao || t('rmt.utilizador')}</a> · {formatarDataHora(troca.criado_em, idioma)}
                </p>
                {troca.mensagem && <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>&quot;{troca.mensagem}&quot;</p>}
              </div>
              <span className="forum-categoria-badge">{NOMES_ESTADO_T[troca.estado] || troca.estado}</span>
            </div>
            {troca.estado === 'pendente' && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" onClick={() => atualizarEstado(troca, 'aceite')}>{t('rmt.aceitar')}</button>
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(troca, 'cancelada')}>{t('rmt.recusar')}</button>
              </div>
            )}
            {troca.estado === 'aceite' && (
              <button className="btn btn-primary" onClick={() => atualizarEstado(troca, 'aguarda_confirmacao')}>{t('rmt.marcarEntregue')}</button>
            )}
            {troca.estado === 'aguarda_confirmacao' && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                {t('rmt.aguardaRececao')}
              </p>
            )}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: '2rem' }}>{t('rmt.pedidosFeitos')}</h2>
      {enviadas.length === 0 && <p className="empty-state">{t('rmt.aindaNaoPediste')}</p>}
      <ul className="dashboard-produtos-lista">
        {enviadas.map((troca) => (
          <li key={troca.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{troca.materiais_circulares?.titulo}</strong>
                {troca.quantidade != null && <> — {troca.quantidade} {troca.materiais_circulares?.unidade}</>}
                {' '}· {NOMES_METODO_T[troca.metodo_pagamento] || troca.metodo_pagamento}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('rmt.de')}: <a href={`/utilizadores/${troca.publicador_id}`}>{troca.perfilPublicador?.nome_exibicao || t('rmt.utilizador')}</a> · {formatarDataHora(troca.criado_em, idioma)}
                </p>
              </div>
              <span className="forum-categoria-badge">{NOMES_ESTADO_T[troca.estado] || troca.estado}</span>
            </div>
            {(troca.estado === 'pendente' || troca.estado === 'aceite' || troca.estado === 'aguarda_confirmacao') && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {troca.estado === 'aguarda_confirmacao' && (
                  <button className="btn btn-primary" onClick={() => atualizarEstado(troca, 'concluida')}>
                    {t('rmt.confirmarRecebi')}
                  </button>
                )}
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(troca, 'cancelada')}>
                  {t('rmt.cancelar')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
