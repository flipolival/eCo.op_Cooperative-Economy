'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import { transferirBoletos } from '@/lib/boletos'
import type { Encomenda, Produto } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import Link from 'next/link'
import { formatarDataHora } from '@/lib/formatarData'
import { mensagemDeErro } from '@/lib/erros'
import { useRouter } from 'next/navigation'

const NOMES_ESTADO: Record<string, string> = {
  pendente: 'Pendente',
  confirmada: 'Confirmada',
  entregue: 'Aguarda confirmação de entrega',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}

export default function MinhasEncomendasPage() {
  const router = useRouter()
  const { t, idioma } = useLocale()
  const NOMES_ESTADO_T: Record<string, string> = { pendente: t('enc.pendente'), confirmada: t('enc.confirmada'), entregue: t('enc.entregue'), concluida: t('enc.concluida'), cancelada: t('enc.cancelada') }
  const [encomendas, setEncomendas] = useState<Encomenda[]>([])
  const [meusArtigos, setMeusArtigos] = useState<Produto[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [aConfirmar, setAConfirmar] = useState<string | null>(null)

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()

      if (!userData.user) {
        router.push('/login')
        return
      }

      const { data, error } = await supabase
        .from('encomendas')
        .select('*, produtos(*), produtores(*)')
        .eq('comprador_id', userData.user.id)
        .order('criado_em', { ascending: false })

      if (error) {
        console.error(error)
        setLoading(false)
        return
      }

      setEncomendas((data as unknown as Encomenda[]) || [])

      const { data: listaArtigos } = await supabase
        .from('produtos')
        .select('*')
        .eq('user_id', userData.user.id)
        .order('criado_em', { ascending: false })
      setMeusArtigos((listaArtigos as Produto[]) || [])

      setLoading(false)
    }
    carregar()
  }, [router])

  async function alternarAtivoArtigo(artigo: Produto) {
    const supabase = createClient()
    await supabase.from('produtos').update({ ativo: !artigo.ativo }).eq('id', artigo.id)
    setMeusArtigos((prev) => prev.map((a) => (a.id === artigo.id ? { ...a, ativo: !a.ativo } : a)))
  }

  async function eliminarArtigo(id: string) {
    const confirmar = window.confirm(t('segmao.confirmarEliminar'))
    if (!confirmar) return
    const supabase = createClient()
    const fotos = meusArtigos.find((a) => a.id === id)?.fotos ?? []
    const { error } = await supabase.from('produtos').delete().eq('id', id)
    if (!error) await removerFicheirosPorUrl(supabase, fotos)
    setMeusArtigos((prev) => prev.filter((a) => a.id !== id))
  }

  async function cancelar(encomenda: Encomenda) {
    const confirmar = window.confirm('Tens a certeza que queres cancelar esta encomenda?')
    if (!confirmar) return

    const supabase = createClient()
    const { error } = await supabase.rpc('atualizar_estado_encomenda', {
      p_encomenda_id: encomenda.id,
      p_novo_estado: 'cancelada',
    })

    if (!error) {
      setEncomendas((prev) =>
        prev.map((e) => (e.id === encomenda.id ? { ...e, estado: 'cancelada' } : e))
      )
    } else {
      setErro(error.message)
    }
  }

  async function confirmarRececao(encomenda: Encomenda) {
    setErro('')
    setAConfirmar(encomenda.id)
    const supabase = createClient()

    if (encomenda.metodo_pagamento === 'boletos') {
      const produtorUserId = encomenda.produtores?.user_id
      if (produtorUserId && encomenda.produtos?.preco) {
        try {
          await transferirBoletos(
            produtorUserId,
            encomenda.produtos.preco * encomenda.quantidade,
            encomenda.id,
            `Compra: ${encomenda.produtos?.titulo || 'produto'}`
          )
        } catch (e) {
          setErro(mensagemDeErro(e, t('erro.confirmarRececao')))
          setAConfirmar(null)
          return
        }
      }
    }

    const { error } = await supabase
      .from('encomendas')
      .update({ estado: 'concluida', atualizado_em: new Date().toISOString() })
      .eq('id', encomenda.id)

    if (!error) {
      setEncomendas((prev) =>
        prev.map((e) => (e.id === encomenda.id ? { ...e, estado: 'concluida' } : e))
      )
    } else {
      setErro(error.message)
    }
    setAConfirmar(null)
  }

  if (loading) return <p>{t('enc.aCarregar')}</p>

  return (
    <section className="dashboard">
      <h1>{t('enc.titulo')}</h1>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      {encomendas.length === 0 && (
        <div className="empty-state">
          <p style={{ margin: '0 0 1rem' }}>{t('enc.aindaNao')}</p>
          <Link href="/produtos" className="btn btn-primary">{t('enc.explorarProdutos')}</Link>
        </div>
      )}

      <ul className="dashboard-produtos-lista">
        {encomendas.map((encomenda) => (
          <li key={encomenda.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <a href={`/produtos/${encomenda.produto_id}`}>
                  <strong>{encomenda.produtos?.titulo || t('enc.produto')}</strong>
                </a>{' '}
                — {encomenda.quantidade} {encomenda.produtos?.unidade}
                {encomenda.metodo_pagamento && (
                  <> · <span style={{ fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                    {t('enc.pagamento')}: {encomenda.metodo_pagamento === 'boletos' ? t('enc.boletos') : encomenda.metodo_pagamento === 'doacao' ? t('enc.doacao') : t('enc.dinheiro')}
                  </span></>
                )}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('enc.de')}: <a href={`/produtores/${encomenda.produtor_id}`}>{encomenda.produtores?.nome_negocio || encomenda.produtores?.nome}</a> · {formatarDataHora(encomenda.criado_em, idioma)}
                </p>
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
            {(encomenda.estado === 'pendente' || encomenda.estado === 'confirmada') && (
              <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => cancelar(encomenda)}>
                {t('enc.cancelarEncomenda')}
              </button>
            )}
            {encomenda.estado === 'entregue' && (
              <button
                className="btn btn-primary"
                onClick={() => confirmarRececao(encomenda)}
                disabled={aConfirmar === encomenda.id}
              >
                {aConfirmar === encomenda.id ? t('enc.aConfirmar') : t('enc.confirmarRececao')}
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="dashboard-novo-produto">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={{ margin: 0 }}>{t('segmao.meusArtigos')}</h2>
          <Link href="/produtos/novo" className="btn btn-primary">
            + {t('segmao.adicionarArtigo')}
          </Link>
        </div>
        {meusArtigos.length === 0 ? (
          <p className="empty-state">{t('segmao.semArtigos')}</p>
        ) : (
          <ul className="dashboard-produtos-lista">
            {meusArtigos.map((artigo) => (
              <li key={artigo.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <a href={`/produtos/${artigo.id}`}>
                  {artigo.titulo}{!artigo.ativo && ` (${t('segmao.inativo')})`}
                </a>
                <div className="botoes-acao-grupo">
                  <button type="button" className="btn btn-secondary" onClick={() => alternarAtivoArtigo(artigo)}>
                    {artigo.ativo ? t('segmao.marcarVendido') : t('segmao.reativar')}
                  </button>
                  <button type="button" className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => eliminarArtigo(artigo.id)}>
                    {t('segmao.eliminar')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
