'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import { obterSaldoAtual, SALDO_MINIMO } from '@/lib/boletos'
import type { ServicoBoleto, DisponibilidadeServico } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import BotaoPartilhar from '@/components/BotaoPartilhar'
import { formatarData } from '@/lib/formatarData'
import FotosAnuncioAdmin from '@/components/FotosAnuncioAdmin'

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export default function ServicoDetalhePage() {
  const router = useRouter()
  const { t } = useLocale()
  const DIAS_T = [t('bsd.domingo'), t('bsd.segunda'), t('bsd.terca'), t('bsd.quarta'), t('bsd.quinta'), t('bsd.sexta'), t('bsd.sabado')]
  const params = useParams<{ id: string }>()
  const [servico, setServico] = useState<ServicoBoleto | null>(null)
  const [disponibilidade, setDisponibilidade] = useState<DisponibilidadeServico[]>([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  const [horas, setHoras] = useState('1')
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
        .from('boletos_servicos')
        .select('*')
        .eq('id', params.id)
        .maybeSingle()

      if (data) {
        const { data: perfil } = await supabase
          .from('perfis')
          .select('*')
          .eq('user_id', data.user_id)
          .maybeSingle()
        setServico({ ...(data as unknown as ServicoBoleto), perfis: perfil || undefined })

        const { data: slots } = await supabase
          .from('boletos_disponibilidade')
          .select('*')
          .eq('servico_id', params.id)
          .order('dia_semana')
        setDisponibilidade((slots as unknown as DisponibilidadeServico[]) || [])
      }
      setLoading(false)
    }
    carregar()
  }, [params.id])

  async function pedirTroca(e: React.FormEvent) {
    e.preventDefault()
    if (!servico) return

    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      router.push('/login')
      return
    }

    setAEnviar(true)
    setErro('')

    const horasPedido = servico.categoria === 'boleias' ? 1 : parseFloat(horas)
    const custoPedido = horasPedido * servico.boletos_por_hora
    const saldoAtual = await obterSaldoAtual(userData.user.id)

    if (saldoAtual - custoPedido < SALDO_MINIMO) {
      setErro(
        `Este pedido deixaria o teu saldo em ${(saldoAtual - custoPedido).toFixed(2)}β, abaixo do limite mínimo de ${SALDO_MINIMO}β.` +
          (servico.categoria === 'boleias' ? '' : ' Pede menos horas ou espera que o teu saldo suba.')
      )
      setAEnviar(false)
      return
    }

    const { error } = await supabase.from('boletos_trocas').insert({
      servico_id: servico.id,
      prestador_id: servico.user_id,
      solicitante_id: userData.user.id,
      horas: horasPedido,
      mensagem: mensagem || null,
    })

    if (error) {
      setErro(error.message)
      setAEnviar(false)
      return
    }

    await enviarNotificacao({
      userId: servico.user_id,
      tipo: 'pedido_troca_boletos',
      titulo: 'Novo pedido de troca no Banco de Serviços',
      mensagem:
        servico.categoria === 'boleias'
          ? `Alguém pediu uma vaga na tua boleia "${servico.titulo}".`
          : `Alguém pediu ${horas}h do teu serviço "${servico.titulo}".`,
      link: '/banco-servicos/trocas',
    })

    setEnviado(true)
    setAEnviar(false)
  }

  if (loading) return <p>{t('bsd.aCarregar')}</p>
  if (!servico) return <p>{t('bsd.naoEncontrado')}</p>

  const custoTotal = servico.categoria === 'boleias' ? servico.boletos_por_hora : (parseFloat(horas) || 0) * servico.boletos_por_hora

  return (
    <section className={servico.foto_url ? 'produto-detalhe' : 'produto-detalhe-pagina'}>
      {servico.foto_url && (
        <div className="produto-detalhe-imagem">
          <div className="produto-detalhe-imagem-foto">
            {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
            <img src={servico.foto_url} alt={servico.titulo} />
          </div>
        </div>
      )}
      <div className="produto-detalhe-info">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <h1>{servico.titulo}</h1>
          <div style={{ marginTop: '2.75rem' }}>
            <BotaoPartilhar titulo={servico.titulo} />
          </div>
        </div>
        <p className="produto-local">
          {t('bsd.por')}: <a href={`/utilizadores/${servico.user_id}`}>{servico.perfis?.nome_exibicao || t('bsd.utilizador')}</a>
        </p>
        {servico.perfis?.cooperativa_nome && servico.perfis?.cooperativa_confirmada && (
          <p style={{ fontSize: '0.85rem', color: 'var(--verde-oliva)' }}>{t('coop.rotulo')}: {servico.perfis.cooperativa_nome}</p>
        )}
        {servico.categoria === 'boleias' && (servico.origem || servico.destino) && (
          <p className="produto-quantidade">
            {t('banco.origem')}: {servico.origem} · {t('banco.destino')}: {servico.destino}
          </p>
        )}
        {servico.categoria === 'boleias' && (servico.data_viagem || servico.hora_partida || servico.hora_chegada) && (
          <p className="produto-quantidade">
            {servico.data_viagem ? formatarData(servico.data_viagem) : ''}
            {servico.data_viagem && servico.hora_partida ? ' · ' : ''}
            {servico.hora_partida ? servico.hora_partida.slice(0, 5) : ''}
            {servico.hora_chegada ? ` → ${servico.hora_chegada.slice(0, 5)}` : ''}
          </p>
        )}
        {servico.categoria === 'boleias' && servico.lugares_disponiveis != null && (
          <p className="produto-quantidade">{t('banco.lugaresDisponiveis')}: {servico.lugares_disponiveis}</p>
        )}
        {servico.categoria === 'boleias' && servico.custo_a_dividir != null && (
          <p className="produto-quantidade">{t('banco.custoADividirCurto')}: {servico.custo_a_dividir.toFixed(2)}€</p>
        )}
        <p className="produto-preco">{servico.boletos_por_hora}β {t('bsd.porHora')}</p>
        <p className="produto-quantidade">
          {t('bsd.disponibilidadeTotal')}: {servico.disponibilidade_flexivel
            ? t('flex.label')
            : `${servico.disponibilidade_horas}h ${servico.disponibilidade_minutos}min ${t('bsd.semanaAbrev')}`}
        </p>
        {servico.descricao && <p>{servico.descricao}</p>}

        {!servico.disponibilidade_flexivel && disponibilidade.length > 0 && (
          <div className="produtor-box">
            <h2>{t('bsd.horarioDisponivel')}</h2>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {disponibilidade.map((slot) => (
                <li key={slot.id} style={{ padding: '0.3rem 0' }}>
                  <strong>{DIAS_T[slot.dia_semana]}</strong>: {slot.hora_inicio.slice(0, 5)} - {slot.hora_fim.slice(0, 5)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {userId === servico.user_id ? (
          <p className="form-mensagem">{t('bsd.proprioServico')}</p>
        ) : enviado ? (
          <p className="form-mensagem">
            {t('bsd.pedidoEnviado')}
          </p>
        ) : (
          <form onSubmit={pedirTroca} className="form produtor-box">
            <h2>{t('bsd.pedirServico')}</h2>
            {servico.categoria !== 'boleias' && (
              <label>
                {t('bsd.quantasHoras')}
                <input type="number" step="0.5" min="0.5" value={horas} onChange={(e) => setHoras(e.target.value)} required />
              </label>
            )}
            <p>{t('bsd.custoTotal')}: <strong>{custoTotal.toFixed(2)}β</strong></p>
            <label>
              {t('bsd.mensagemOpcional')}
              <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder={t('bsd.placeholderMensagem')} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={aEnviar}>
              {aEnviar ? t('bsd.aEnviar') : t('bsd.pedirTroca')}
            </button>
            {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
          </form>
        )}
        <FotosAnuncioAdmin
          tabela="boletos_servicos"
          id={servico.id}
          titulo={servico.titulo}
          fotos={servico.fotos_urls?.length ? servico.fotos_urls : servico.foto_url ? [servico.foto_url] : []}
          aoGuardar={(fotos) => setServico({ ...servico, fotos_urls: fotos, foto_url: fotos[0] || null })}
        />
      </div>
    </section>
  )
}
