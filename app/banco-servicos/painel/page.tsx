'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import { confirmarTrocaBoletos } from '@/lib/boletos'
import type { ServicoBoleto, TrocaBoleto } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { formatarDataHora } from '@/lib/formatarData'
import { mensagemDeErro } from '@/lib/erros'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

export default function PainelBancoServicosPage() {
  const router = useRouter()
  const { t, idioma } = useLocale()
  const NOMES_ESTADO_T: Record<string, string> = { pendente: t('bst.pendente'), aceite: t('bst.aceite'), aguarda_confirmacao: t('bst.aguardaConfirmacao'), concluida: t('bst.concluida'), cancelada: t('bst.cancelada') }
  const CATEGORIAS_T: Record<string, string> = {
    criancas: t('ms.cuidarCriancas'), idosos: t('ms.cuidarIdosos'), animais: t('ms.cuidarAnimais'),
    aulas: t('ms.aulas'), jardinagem: t('ms.jardinagem'), informatica: t('ms.informatica'), outro: t('ms.outro'),
  }

  const [userId, setUserId] = useState<string | null>(null)
  const [recebidas, setRecebidas] = useState<TrocaBoleto[]>([])
  const [enviadas, setEnviadas] = useState<TrocaBoleto[]>([])
  const [servicos, setServicos] = useState<ServicoBoleto[]>([])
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

    const idsRecebidas = [...new Set(listaRecebidas.map((tc) => tc.solicitante_id))]
    const idsEnviadas = [...new Set(listaEnviadas.map((tc) => tc.prestador_id))]
    const todosIds = [...new Set([...idsRecebidas, ...idsEnviadas])]

    if (todosIds.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', todosIds)
      const mapa = indexarPorUserId(perfis)
      listaRecebidas = listaRecebidas.map((tc) => ({ ...tc, perfilSolicitante: mapa.get(tc.solicitante_id) }))
      listaEnviadas = listaEnviadas.map((tc) => ({ ...tc, perfilPrestador: mapa.get(tc.prestador_id) }))
    }

    setRecebidas(listaRecebidas)
    setEnviadas(listaEnviadas)

    const { data: dataServicos } = await supabase
      .from('boletos_servicos')
      .select('*')
      .eq('user_id', userData.user.id)
      .order('criado_em', { ascending: false })
    setServicos((dataServicos as unknown as ServicoBoleto[]) || [])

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
      titulo: 'Atualização de uma troca no Banco de Serviços',
      mensagem: `A troca de "${troca.boletos_servicos?.titulo || 'serviço'}" está agora: ${NOMES_ESTADO_T[novoEstado] || novoEstado}.`,
      link: '/banco-servicos/painel',
    })

    await carregar()
  }

  if (loading) return <p>{t('bst.aCarregar')}</p>

  return (
    <section className="dashboard">
      <div className="forum-header">
        <h1>{t('painel.tituloPagina')}</h1>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      <h2>{t('bst.pedidosRecebidos')}</h2>
      {recebidas.length === 0 && <p className="empty-state">{t('bst.aindaNaoRecebeste')}</p>}
      <ul className="dashboard-produtos-lista">
        {recebidas.map((troca) => (
          <li key={troca.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{troca.boletos_servicos?.titulo}</strong>{troca.boletos_servicos?.categoria !== 'boleias' && <> — {troca.horas}h</>}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('bst.de')}: <a href={`/utilizadores/${troca.solicitante_id}`}>{troca.perfilSolicitante?.nome_exibicao || t('bst.utilizador')}</a> · {formatarDataHora(troca.criado_em, idioma)}
                </p>
                {troca.mensagem && <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>&quot;{troca.mensagem}&quot;</p>}
              </div>
              <span className="forum-categoria-badge" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{NOMES_ESTADO_T[troca.estado] || troca.estado}</span>
            </div>
            {troca.estado === 'pendente' && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" onClick={() => atualizarEstado(troca, 'aceite')}>{t('bst.aceitar')}</button>
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(troca, 'cancelada')}>{t('bst.recusar')}</button>
              </div>
            )}
            {troca.estado === 'aceite' && (
              <button className="btn btn-primary" onClick={() => atualizarEstado(troca, 'aguarda_confirmacao')}>{t('bst.marcarConcluida')}</button>
            )}
            {troca.estado === 'aguarda_confirmacao' && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                {t('bst.aguardaRececao')}
              </p>
            )}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: '2rem' }}>{t('bst.pedidosFeitos')}</h2>
      {enviadas.length === 0 && <p className="empty-state">{t('bst.aindaNaoPediste')}</p>}
      <ul className="dashboard-produtos-lista">
        {enviadas.map((troca) => (
          <li key={troca.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{troca.boletos_servicos?.titulo}</strong>{troca.boletos_servicos?.categoria !== 'boleias' && <> — {troca.horas}h</>}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('bst.de')}: <a href={`/utilizadores/${troca.prestador_id}`}>{troca.perfilPrestador?.nome_exibicao || t('bst.utilizador')}</a> · {formatarDataHora(troca.criado_em, idioma)}
                </p>
              </div>
              <span className="forum-categoria-badge" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{NOMES_ESTADO_T[troca.estado] || troca.estado}</span>
            </div>
            {(troca.estado === 'pendente' || troca.estado === 'aceite' || troca.estado === 'aguarda_confirmacao') && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {troca.estado === 'aguarda_confirmacao' && (
                  <button className="btn btn-primary" onClick={() => atualizarEstado(troca, 'concluida')}>
                    {t('bst.confirmarRecebi')}
                  </button>
                )}
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(troca, 'cancelada')}>
                  {t('bst.cancelar')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: '2rem' }}>{t('ms.titulo')}</h2>
      {servicos.length === 0 && (
        <p className="empty-state">{t('ms.aindaNao')}</p>
      )}
      <ul className="dashboard-produtos-lista">
        {servicos.map((servico) => (
          <li key={servico.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {servico.foto_url && (
                // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                <img
                  src={servico.foto_url}
                  alt=""
                  style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 'var(--radius-sm)', flexShrink: 0 }}
                />
              )}
              <div>
                <strong>{servico.titulo}</strong> · {CATEGORIAS_T[servico.categoria] || servico.categoria}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {servico.disponibilidade_flexivel
                    ? t('flex.label')
                    : `${servico.disponibilidade_horas}h ${servico.disponibilidade_minutos}min ${t('ms.semana')}`} ·{' '}
                  {servico.ativo ? t('ms.ativo') : t('ms.inativo')}
                </p>
              </div>
            </div>
            <a href={`/banco-servicos/${servico.id}/editar`} className="btn btn-secondary">
              {t('ms.editar')}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
