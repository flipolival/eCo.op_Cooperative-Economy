'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import type { Encomenda } from '@/lib/supabase'
import ComentarioCliente from '@/components/ComentarioCliente'
import { useLocale } from '@/lib/i18n'
import { formatarDataHora } from '@/lib/formatarData'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

const NOMES_ESTADO: Record<string, string> = {
  pendente: 'Pendente',
  confirmada: 'Confirmada',
  entregue: 'Aguarda confirmação do cliente',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}

export default function EncomendasProdutorPage() {
  const router = useRouter()
  const { t, idioma } = useLocale()
  const NOMES_ESTADO_T: Record<string, string> = {
    pendente: t('encp.pendente'),
    confirmada: t('encp.confirmada'),
    entregue: t('encp.aguardaConfirmacao'),
    concluida: t('encp.concluida'),
    cancelada: t('encp.cancelada'),
  }
  const [encomendas, setEncomendas] = useState<Encomenda[]>([])
  const [produtorId, setProdutorId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [naoAutorizado, setNaoAutorizado] = useState(false)
  const [filtroEstado, setFiltroEstado] = useState('')
  const [erro, setErro] = useState('')

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      router.push('/produtor/login')
      return
    }

    const { data: produtor } = await supabase
      .from('produtores')
      .select('id')
      .eq('user_id', userData.user.id)
      .maybeSingle()

    if (!produtor) {
      setNaoAutorizado(true)
      setLoading(false)
      return
    }

    setProdutorId(produtor.id)

    const { data, error } = await supabase
      .from('encomendas')
      .select('*, produtos(*)')
      .eq('produtor_id', produtor.id)
      .order('criado_em', { ascending: false })

    if (error) {
      console.error(error)
      setLoading(false)
      return
    }

    let encomendasCompletas = (data as unknown as Encomenda[]) || []

    // Busca os perfis dos compradores separadamente
    const idsCompradores = [...new Set(encomendasCompletas.map((e) => e.comprador_id))]
    if (idsCompradores.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', idsCompradores)
      const perfisPorId = indexarPorUserId(perfis)
      encomendasCompletas = encomendasCompletas.map((e) => ({
        ...e,
        perfis: perfisPorId.get(e.comprador_id),
      }))
    }

    setEncomendas(encomendasCompletas)
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function atualizarEstado(encomenda: Encomenda, novoEstado: string) {
    const supabase = createClient()
    setErro('')
    const { error } = await supabase
      .from('encomendas')
      .update({ estado: novoEstado, atualizado_em: new Date().toISOString() })
      .eq('id', encomenda.id)

    if (!error) {
      // Ao confirmar uma encomenda pendente, reduz o stock disponível
      // proporcionalmente à quantidade encomendada, e cobra em boletos
      // se o produto tiver esse meio de troca.
      // Ao confirmar uma encomenda pendente, reduz o stock disponível
      // proporcionalmente à quantidade encomendada. A cobrança em boletos
      // só acontece mais tarde, quando o cliente confirmar a receção da
      // entrega (ver app/minhas-encomendas/page.tsx).
      if (novoEstado === 'confirmada' && encomenda.estado === 'pendente') {
        const { data: produtoAtual } = await supabase
          .from('produtos')
          .select('quantidade_disponivel')
          .eq('id', encomenda.produto_id)
          .maybeSingle()

        // quantidade_disponivel a null significa que o produto não tem
        // stock controlado (ex: um serviço) — fica sempre disponível,
        // sem verificação nem desconto de quantidade.
        if (produtoAtual && produtoAtual.quantidade_disponivel != null) {
          if (produtoAtual.quantidade_disponivel < encomenda.quantidade) {
            setErro(
              `Já não há stock suficiente para confirmar esta encomenda (disponível: ${produtoAtual.quantidade_disponivel}, pedido: ${encomenda.quantidade}).`
            )
            return
          }

          const novaQuantidade = Math.max(0, produtoAtual.quantidade_disponivel - encomenda.quantidade)
          await supabase
            .from('produtos')
            .update({ quantidade_disponivel: novaQuantidade })
            .eq('id', encomenda.produto_id)
        }
      }

      // Se uma encomenda já confirmada for cancelada, repõe o stock que tinha sido reservado.
      if (novoEstado === 'cancelada' && encomenda.estado === 'confirmada') {
        const { data: produtoAtual } = await supabase
          .from('produtos')
          .select('quantidade_disponivel')
          .eq('id', encomenda.produto_id)
          .maybeSingle()

        if (produtoAtual && produtoAtual.quantidade_disponivel != null) {
          const novaQuantidade = produtoAtual.quantidade_disponivel + encomenda.quantidade
          await supabase
            .from('produtos')
            .update({ quantidade_disponivel: novaQuantidade })
            .eq('id', encomenda.produto_id)
        }
      }

      setEncomendas((prev) =>
        prev.map((e) => (e.id === encomenda.id ? { ...e, estado: novoEstado } : e))
      )

      // Notifica o comprador da mudança de estado
      await enviarNotificacao({
        userId: encomenda.comprador_id,
        tipo: 'estado_encomenda',
        titulo: 'Atualização da tua encomenda',
        mensagem: `A tua encomenda de "${encomenda.produtos?.titulo || 'produto'}" está agora: ${NOMES_ESTADO_T[novoEstado] || novoEstado}.`,
        link: '/minhas-encomendas',
      })
    }
  }

  if (loading) return <p>{t('encp.aCarregar')}</p>
  if (naoAutorizado) return <p>Esta página é só para contas de produtor / prestador.</p>

  const encomendasFiltradas = filtroEstado
    ? encomendas.filter((e) => e.estado === filtroEstado)
    : encomendas

  return (
    <section className="dashboard">
      <div className="forum-header">
        <h1>{t('encp.titulo')}</h1>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      <div className="form" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: '1rem', maxWidth: '300px' }}>
        <label style={{ flex: 1 }}>
          {t('encp.filtrarPorEstado')}
          <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
            <option value="">{t('encp.todos')}</option>
            <option value="pendente">{t('encp.pendente')}</option>
            <option value="confirmada">{t('encp.confirmada')}</option>
            <option value="entregue">{t('encp.entregue')}</option>
            <option value="cancelada">{t('encp.cancelada')}</option>
          </select>
        </label>
      </div>

      {encomendasFiltradas.length === 0 && (
        <p className="empty-state">{t('encp.aindaNao')}{filtroEstado ? ' ' + t('encp.comEsteEstado') : ''}.</p>
      )}

      <ul className="dashboard-produtos-lista">
        {encomendasFiltradas.map((encomenda) => (
          <li key={encomenda.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{encomenda.produtos?.titulo || t('encp.produto')}</strong> — {encomenda.quantidade} {encomenda.produtos?.unidade}
                {encomenda.metodo_pagamento && (
                  <> · <span style={{ fontSize: '0.8rem', color: 'var(--texto-suave)' }}>
                    {t('encp.pagamento')}: {encomenda.metodo_pagamento === 'boletos' ? t('encp.boletos') : encomenda.metodo_pagamento === 'doacao' ? t('encp.doacao') : t('encp.dinheiro')}
                  </span></>
                )}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('encp.de')}: <a href={`/utilizadores/${encomenda.comprador_id}`}>{encomenda.perfis?.nome_exibicao || t('encp.utilizador')}</a>
                  {encomenda.perfis?.localidade && <> · {encomenda.perfis.localidade}</>}
                  {' · '}{formatarDataHora(encomenda.criado_em, idioma)}
                </p>
                {encomenda.mensagem && (
                  <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>&quot;{encomenda.mensagem}&quot;</p>
                )}
                <a href={`/mensagens/${encomenda.comprador_id}`} className="btn btn-secondary" style={{ display: 'inline-block', padding: '0.3rem 0.7rem', fontSize: '0.8rem', marginTop: '0.2rem' }}>
                  {t('encp.enviarMensagem')}
                </a>
              </div>
              <span
                className="forum-categoria-badge"
                style={{
                  height: 'fit-content',
                  background:
                    encomenda.estado === 'concluida' ? '#748276' :
                    encomenda.estado === 'entregue' ? '#949f95' :
                    encomenda.estado === 'cancelada' ? '#662d91' :
                    encomenda.estado === 'confirmada' ? '#4d5f4f' : undefined,
                  color: encomenda.estado !== 'pendente' ? 'white' : undefined,
                }}
              >
                {NOMES_ESTADO_T[encomenda.estado] || encomenda.estado}
              </span>
            </div>
            {encomenda.estado !== 'entregue' && encomenda.estado !== 'concluida' && encomenda.estado !== 'cancelada' && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {encomenda.estado === 'pendente' && (
                  <button className="btn btn-secondary" onClick={() => atualizarEstado(encomenda, 'confirmada')}>
                    {t('encp.confirmar')}
                  </button>
                )}
                {encomenda.estado === 'confirmada' && (
                  <button className="btn btn-secondary" onClick={() => atualizarEstado(encomenda, 'entregue')}>
                    {t('encp.marcarEntregue')}
                  </button>
                )}
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(encomenda, 'cancelada')}>
                  {t('encp.cancelar')}
                </button>
              </div>
            )}
            {encomenda.estado === 'entregue' && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                {t('encp.aguardaClienteConfirmar')}
              </p>
            )}
            {encomenda.estado === 'concluida' && produtorId && (
              <ComentarioCliente produtorId={produtorId} utilizadorId={encomenda.comprador_id} />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
