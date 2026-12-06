'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import type { ItemBiblioteca } from '@/lib/supabase'
import { calcularCustoEmprestimo, obterSaldoAtual, SALDO_MINIMO } from '@/lib/boletos'
import { useLocale } from '@/lib/i18n'
import BotaoPartilhar from '@/components/BotaoPartilhar'
import { formatarData } from '@/lib/formatarData'
import FotosAnuncioAdmin from '@/components/FotosAnuncioAdmin'

export default function ItemDetalhePage() {
  const router = useRouter()
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const [item, setItem] = useState<ItemBiblioteca | null>(null)
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  const [dataInicio, setDataInicio] = useState('')
  const [dataPrevista, setDataPrevista] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (userData.user) setUserId(userData.user.id)

      const { data } = await supabase
        .from('biblioteca_itens')
        .select('*')
        .eq('id', params.id)
        .maybeSingle()

      if (data) {
        const { data: perfil } = await supabase
          .from('perfis')
          .select('*')
          .eq('user_id', data.user_id)
          .maybeSingle()
        setItem({ ...(data as unknown as ItemBiblioteca), perfis: perfil || undefined })
      }
      setLoading(false)
    }
    carregar()
  }, [params.id])

  async function pedirEmprestimo(e: React.FormEvent) {
    e.preventDefault()
    if (!item) return

    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      router.push('/login')
      return
    }

    setAEnviar(true)
    setErro('')

    const custoTotal = calcularCustoEmprestimo(item.taxa_desgaste, item.tipo_taxa, dataInicio, dataPrevista)

    const saldoAtual = await obterSaldoAtual(userData.user.id)
    if (saldoAtual - custoTotal < SALDO_MINIMO) {
      setErro(
        `Este pedido deixaria o teu saldo em ${(saldoAtual - custoTotal).toFixed(2)}β, abaixo do limite mínimo de ${SALDO_MINIMO}β. Escolhe um período mais curto ou espera que o teu saldo suba.`
      )
      setAEnviar(false)
      return
    }

    const { error } = await supabase.from('biblioteca_emprestimos').insert({
      item_id: item.id,
      dono_id: item.user_id,
      requisitante_id: userData.user.id,
      data_inicio: dataInicio || null,
      data_prevista_devolucao: dataPrevista || null,
      mensagem: mensagem || null,
    })

    if (error) {
      setErro(error.message)
      setAEnviar(false)
      return
    }

    await enviarNotificacao({
      userId: item.user_id,
      tipo: 'pedido_emprestimo',
      titulo: 'Novo pedido de empréstimo',
      mensagem: `Alguém quer pedir emprestado "${item.titulo}".`,
      link: '/biblioteca/emprestimos',
    })

    setEnviado(true)
    setAEnviar(false)
  }

  if (loading) return <p>{t('bibd.aCarregar')}</p>
  if (!item) return <p>{t('bibd.naoEncontrado')}</p>

  return (
    <section className={item.foto_url ? 'produto-detalhe' : 'produto-detalhe-pagina'}>
      {item.foto_url && (
        <div className="produto-detalhe-imagem">
          <div className="produto-detalhe-imagem-foto">
            {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
            <img src={item.foto_url} alt={item.titulo} />
          </div>
        </div>
      )}
      <div className="produto-detalhe-info">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <h1>{item.titulo}</h1>
          <div style={{ marginTop: '2.75rem' }}>
            <BotaoPartilhar titulo={item.titulo} />
          </div>
        </div>
        <p className="produto-local">
          {t('bibd.por')}: <a href={`/utilizadores/${item.user_id}`}>{item.perfis?.nome_exibicao || t('bibd.utilizador')}</a>
        </p>
        {item.perfis?.cooperativa_nome && item.perfis?.cooperativa_confirmada && (
          <p style={{ fontSize: '0.85rem', color: 'var(--verde-oliva)' }}>{t('coop.rotulo')}: {item.perfis.cooperativa_nome}</p>
        )}
        <p className="produto-preco">
          {item.taxa_desgaste > 0
            ? `${item.taxa_desgaste}β ${item.tipo_taxa === 'total' ? t('bibd.porEmprestimo') : item.tipo_taxa === 'dia' ? t('bibd.porDia') : item.tipo_taxa === 'semana' ? t('bibd.porSemana') : t('bibd.porMes')} ${t('bibd.taxaDesgaste')}`
            : t('bibd.gratis')}
        </p>
        {item.descricao && <p>{item.descricao}</p>}
        {item.categoria === 'casa-quarto' && (
          <ul style={{ margin: '0 0 1rem', padding: 0, listStyle: 'none', color: 'var(--texto-suave)' }}>
            {item.localidade && <li>📍 {t('bib.localidade')}: {item.localidade}</li>}
            {item.capacidade_pessoas != null && <li>👥 {t('bib.capacidadePessoas')}: {item.capacidade_pessoas}</li>}
            {(item.disponivel_de || item.disponivel_ate) && (
              <li>
                🗓️ {t('bib.disponivelDe')}: {item.disponivel_de ? formatarData(item.disponivel_de) : '—'}
                {' · '}
                {t('bib.disponivelAte')}: {item.disponivel_ate ? formatarData(item.disponivel_ate) : '—'}
              </li>
            )}
          </ul>
        )}

        {userId === item.user_id ? (
          <p className="form-mensagem">{t('bibd.proprioItem')}</p>
        ) : !item.disponivel ? (
          <p className="form-mensagem">{t('bibd.naoDisponivel')}</p>
        ) : enviado ? (
          <p className="form-mensagem">
            {t('bibd.pedidoEnviado')}
          </p>
        ) : (
          <form onSubmit={pedirEmprestimo} className="form produtor-box">
            <h2>{t('bibd.pedirEmprestado')}</h2>
            {item.tipo_taxa !== 'total' || !(item.taxa_desgaste > 0) ? (
              <div className="form-row form-row--datas">
                <label>
                  {t('bibd.dataInicio')}
                  <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} required />
                </label>
                <label>
                  {t('bibd.dataDevolucao')}
                  <input type="date" value={dataPrevista} onChange={(e) => setDataPrevista(e.target.value)} required />
                </label>
              </div>
            ) : (
              <label>
                {t('bibd.dataDevolucaoOpcional')}
                <input type="date" value={dataPrevista} onChange={(e) => setDataPrevista(e.target.value)} />
              </label>
            )}
            {item.taxa_desgaste > 0 && (
              <p>
                {t('bibd.custo')}: <strong>{calcularCustoEmprestimo(item.taxa_desgaste, item.tipo_taxa, dataInicio, dataPrevista).toFixed(2)}β</strong>
                {' '}{t('bibd.taxaPagaAoAceitar')}
              </p>
            )}
            <label>
              {t('bibd.mensagemOpcional')}
              <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder={t('bibd.placeholderMensagem')} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={aEnviar}>
              {aEnviar ? t('bibd.aEnviar') : t('bibd.pedirEmprestado')}
            </button>
            {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
          </form>
        )}
        <FotosAnuncioAdmin
          tabela="biblioteca_itens"
          id={item.id}
          titulo={item.titulo}
          fotos={item.fotos_urls?.length ? item.fotos_urls : item.foto_url ? [item.foto_url] : []}
          aoGuardar={(fotos) => setItem({ ...item, fotos_urls: fotos, foto_url: fotos[0] || null })}
        />
      </div>
    </section>
  )
}
