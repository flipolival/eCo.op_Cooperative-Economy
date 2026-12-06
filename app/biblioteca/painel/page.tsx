'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import { confirmarEmprestimo } from '@/lib/boletos'
import type { EmprestimoBiblioteca, ItemBiblioteca } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { formatarDataHora } from '@/lib/formatarData'
import { mensagemDeErro } from '@/lib/erros'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

const CATEGORIAS: Record<string, string> = {
  ferramentas: 'Ferramentas',
  jardim: 'Jardim',
  cozinha: 'Cozinha',
  eletronica: 'Eletrónica',
  desporto: 'Desporto',
  'casa-quarto': 'Casa / quarto',
  outro: 'Outro',
}

export default function PainelBibliotecaPage() {
  const router = useRouter()
  const { t, tt, idioma } = useLocale()
  const NOMES_ESTADO_T: Record<string, string> = { pendente: t('bibe.pendente'), aceite: t('bibe.aceite'), aguarda_confirmacao: t('bibe.aguardaConfirmacao'), emprestado: t('bibe.emprestado'), devolvido: t('bibe.devolvido'), cancelada: t('bibe.cancelada') }

  const [userId, setUserId] = useState<string | null>(null)
  const [recebidos, setRecebidos] = useState<EmprestimoBiblioteca[]>([])
  const [enviados, setEnviados] = useState<EmprestimoBiblioteca[]>([])
  const [itens, setItens] = useState<ItemBiblioteca[]>([])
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

    const { data: dataRecebidos } = await supabase
      .from('biblioteca_emprestimos')
      .select('*, biblioteca_itens(*)')
      .eq('dono_id', userData.user.id)
      .order('criado_em', { ascending: false })

    const { data: dataEnviados } = await supabase
      .from('biblioteca_emprestimos')
      .select('*, biblioteca_itens(*)')
      .eq('requisitante_id', userData.user.id)
      .order('criado_em', { ascending: false })

    let listaRecebidos = (dataRecebidos as unknown as EmprestimoBiblioteca[]) || []
    let listaEnviados = (dataEnviados as unknown as EmprestimoBiblioteca[]) || []

    const idsRecebidos = [...new Set(listaRecebidos.map((e) => e.requisitante_id))]
    const idsEnviados = [...new Set(listaEnviados.map((e) => e.dono_id))]
    const todosIds = [...new Set([...idsRecebidos, ...idsEnviados])]

    if (todosIds.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', todosIds)
      const mapa = indexarPorUserId(perfis)
      listaRecebidos = listaRecebidos.map((e) => ({ ...e, perfilRequisitante: mapa.get(e.requisitante_id) }))
      listaEnviados = listaEnviados.map((e) => ({ ...e, perfilDono: mapa.get(e.dono_id) }))
    }

    setRecebidos(listaRecebidos)
    setEnviados(listaEnviados)

    const { data: dataItens } = await supabase
      .from('biblioteca_itens')
      .select('*')
      .eq('user_id', userData.user.id)
      .order('criado_em', { ascending: false })
    setItens((dataItens as unknown as ItemBiblioteca[]) || [])

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function atualizarEstado(emprestimo: EmprestimoBiblioteca, novoEstado: string) {
    const supabase = createClient()
    setErro('')

    if (novoEstado === 'emprestado' && emprestimo.estado === 'aguarda_confirmacao') {
      // Confirmar a receção cobra a taxa e muda o estado numa só transação,
      // no servidor: o browser já não escolhe o valor nem o estado final.
      try {
        await confirmarEmprestimo(emprestimo.id)
      } catch (e) {
        setErro(mensagemDeErro(e, t('erro.confirmarEmprestimo')))
        return
      }
    } else {
      const { error } = await supabase
        .from('biblioteca_emprestimos')
        .update({ estado: novoEstado, atualizado_em: new Date().toISOString() })
        .eq('id', emprestimo.id)

      if (error) {
        setErro(mensagemDeErro(error, t('erro.confirmarEmprestimo')))
        return
      }

      // Só depois de o estado ter mudado é que o item muda de disponibilidade.
      // Ao aceitar, fica indisponível (reservado); ao devolver, volta a estar disponível.
      if (novoEstado === 'aceite') {
        await supabase.from('biblioteca_itens').update({ disponivel: false }).eq('id', emprestimo.item_id)
      }
      if (novoEstado === 'devolvido') {
        await supabase.from('biblioteca_itens').update({ disponivel: true }).eq('id', emprestimo.item_id)
      }
    }

    const outroUserId = userId === emprestimo.dono_id ? emprestimo.requisitante_id : emprestimo.dono_id
    await enviarNotificacao({
      userId: outroUserId,
      tipo: 'estado_emprestimo',
      titulo: 'Atualização de um empréstimo',
      mensagem: `O empréstimo de "${emprestimo.biblioteca_itens?.titulo || 'item'}" está agora: ${NOMES_ESTADO_T[novoEstado] || novoEstado}.`,
      link: '/biblioteca/painel',
    })

    await carregar()
  }

  if (loading) return <p>{t('bibe.aCarregar')}</p>

  return (
    <section className="dashboard">
      <div className="forum-header">
        <h1>{t('painel.tituloPagina')}</h1>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      <h2>{t('bibe.pedidosRecebidos')}</h2>
      {recebidos.length === 0 && <p className="empty-state">{t('bibe.aindaNaoRecebeste')}</p>}
      <ul className="dashboard-produtos-lista">
        {recebidos.map((emprestimo) => (
          <li key={emprestimo.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{emprestimo.biblioteca_itens?.titulo}</strong>
                {emprestimo.taxa_desgaste > 0 && <> — {emprestimo.taxa_desgaste}β</>}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('bibe.de')}: <a href={`/utilizadores/${emprestimo.requisitante_id}`}>{emprestimo.perfilRequisitante?.nome_exibicao || t('bibe.utilizador')}</a> · {formatarDataHora(emprestimo.criado_em, idioma)}
                  {emprestimo.data_prevista_devolucao && <> · {t('bibe.devolucaoPrevista')}: {emprestimo.data_prevista_devolucao}</>}
                </p>
                {emprestimo.mensagem && <p style={{ margin: '0.2rem 0', fontSize: '0.9rem' }}>&quot;{emprestimo.mensagem}&quot;</p>}
              </div>
              <span className="forum-categoria-badge">{NOMES_ESTADO_T[emprestimo.estado] || emprestimo.estado}</span>
            </div>
            {emprestimo.estado === 'pendente' && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" onClick={() => atualizarEstado(emprestimo, 'aceite')}>{t('bibe.aceitar')}</button>
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(emprestimo, 'cancelada')}>{t('bibe.recusar')}</button>
              </div>
            )}
            {emprestimo.estado === 'aceite' && (
              <button className="btn btn-primary" onClick={() => atualizarEstado(emprestimo, 'aguarda_confirmacao')}>{t('bibe.marcarEntregue')}</button>
            )}
            {emprestimo.estado === 'aguarda_confirmacao' && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                {t('bibe.aguardaRececao')}
              </p>
            )}
            {emprestimo.estado === 'emprestado' && (
              <button className="btn btn-primary" onClick={() => atualizarEstado(emprestimo, 'devolvido')}>{t('bibe.marcarDevolvido')}</button>
            )}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: '2rem' }}>{t('bibe.pedidosFeitos')}</h2>
      {enviados.length === 0 && <p className="empty-state">{t('bibe.aindaNaoPediste')}</p>}
      <ul className="dashboard-produtos-lista">
        {enviados.map((emprestimo) => (
          <li key={emprestimo.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <div>
                <strong>{emprestimo.biblioteca_itens?.titulo}</strong>
                {emprestimo.taxa_desgaste > 0 && <> — {emprestimo.taxa_desgaste}β</>}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {t('bibe.de')}: <a href={`/utilizadores/${emprestimo.dono_id}`}>{emprestimo.perfilDono?.nome_exibicao || t('bibe.utilizador')}</a> · {formatarDataHora(emprestimo.criado_em, idioma)}
                </p>
              </div>
              <span className="forum-categoria-badge">{NOMES_ESTADO_T[emprestimo.estado] || emprestimo.estado}</span>
            </div>
            {(emprestimo.estado === 'pendente' || emprestimo.estado === 'aceite' || emprestimo.estado === 'aguarda_confirmacao') && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {emprestimo.estado === 'aguarda_confirmacao' && (
                  <button className="btn btn-primary" onClick={() => atualizarEstado(emprestimo, 'emprestado')}>
                    {t('bibe.confirmarRecebi')}
                  </button>
                )}
                <button className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => atualizarEstado(emprestimo, 'cancelada')}>
                  {t('bibe.cancelar')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: '2rem' }}>{t('bibmi.titulo')}</h2>
      {itens.length === 0 && (
        <p className="empty-state">{t('bibmi.aindaNao')}</p>
      )}
      <ul className="dashboard-produtos-lista">
        {itens.map((item) => (
          <li key={item.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {item.foto_url && (
                // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                <img
                  src={item.foto_url}
                  alt=""
                  style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 'var(--radius-sm)', flexShrink: 0 }}
                />
              )}
              <div>
                <strong>{item.titulo}</strong> · {tt(CATEGORIAS[item.categoria] || item.categoria)}
                <p style={{ margin: '0.2rem 0', color: 'var(--texto-suave)', fontSize: '0.85rem' }}>
                  {item.taxa_desgaste > 0 ? `${item.taxa_desgaste}β/${t('bibmi.emprestimo')}` : t('bibmi.gratis')} ·{' '}
                  {item.disponivel ? t('bibmi.disponivel') : t('bibmi.indisponivel')}
                </p>
              </div>
            </div>
            <a href={`/biblioteca/${item.id}/editar`} className="btn btn-secondary">
              {t('bibmi.editar')}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
