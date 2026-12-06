'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl, lerUrlsDeFotos } from '@/lib/storageFicheiros'
import SeletorDisponibilidadeSemanal, {
  slotsSemanaVazios,
  type SlotsSemana,
} from '@/components/SeletorDisponibilidadeSemanal'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import { useLocale } from '@/lib/i18n'
import type { DisponibilidadeServico } from '@/lib/supabase'

export default function EditarServicoPage() {
  const { t } = useLocale()
  const CATEGORIAS = [
    { valor: 'criancas', nome: t('catbs.criancas') },
    { valor: 'idosos', nome: t('catbs.idosos') },
    { valor: 'animais', nome: t('catbs.animais') },
    { valor: 'aulas', nome: t('catbs.aulas') },
    { valor: 'jardinagem', nome: t('catbs.jardinagem') },
    { valor: 'informatica', nome: t('catbs.informatica') },
    { valor: 'boleias', nome: t('catbs.boleias') },
    { valor: 'outro', nome: t('catbs.outro') },
  ]
  const params = useParams<{ id: string }>()
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [naoAutorizado, setNaoAutorizado] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  const [titulo, setTitulo] = useState('')
  const [fotosExistentes, setFotosExistentes] = useState<string[]>([])
  const [fotosNovas, setFotosNovas] = useState<File[]>([])
  const [categoria, setCategoria] = useState('criancas')
  const [descricao, setDescricao] = useState('')
  const [origem, setOrigem] = useState('')
  const [destino, setDestino] = useState('')
  const [dataViagem, setDataViagem] = useState('')
  const [horaPartida, setHoraPartida] = useState('')
  const [horaChegada, setHoraChegada] = useState('')
  const [lugaresDisponiveis, setLugaresDisponiveis] = useState('')
  const [custoADividir, setCustoADividir] = useState('')
  const [horasSemana, setHorasSemana] = useState('0')
  const [minutosSemana, setMinutosSemana] = useState('0')
  const [disponibilidadeFlexivel, setDisponibilidadeFlexivel] = useState(false)
  const [ativo, setAtivo] = useState(true)
  const [slots, setSlots] = useState<SlotsSemana>(slotsSemanaVazios())
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()

      if (!userData.user) {
        router.push('/login')
        return
      }

      const { data: servico } = await supabase
        .from('boletos_servicos')
        .select('*')
        .eq('id', params.id)
        .maybeSingle()

      if (!servico || servico.user_id !== userData.user.id) {
        setNaoAutorizado(true)
        setLoading(false)
        return
      }

      setUserId(userData.user.id)
      setFotosExistentes(servico.fotos_urls?.length ? servico.fotos_urls : (servico.foto_url ? [servico.foto_url] : []))
      setTitulo(servico.titulo)
      setCategoria(servico.categoria)
      setDescricao(servico.descricao || '')
      setOrigem(servico.origem || '')
      setDestino(servico.destino || '')
      setDataViagem(servico.data_viagem || '')
      setHoraPartida(servico.hora_partida ? servico.hora_partida.slice(0, 5) : '')
      setHoraChegada(servico.hora_chegada ? servico.hora_chegada.slice(0, 5) : '')
      setLugaresDisponiveis(servico.lugares_disponiveis != null ? String(servico.lugares_disponiveis) : '')
      setCustoADividir(servico.custo_a_dividir != null ? String(servico.custo_a_dividir) : '')
      setHorasSemana(String(servico.disponibilidade_horas || 0))
      setMinutosSemana(String(servico.disponibilidade_minutos || 0))
      setDisponibilidadeFlexivel(!!servico.disponibilidade_flexivel)
      setAtivo(servico.ativo)

      const { data: slotsExistentes } = await supabase
        .from('boletos_disponibilidade')
        .select('*')
        .eq('servico_id', params.id)

      const novosSlots = slotsSemanaVazios()
      ;((slotsExistentes ?? []) as DisponibilidadeServico[]).forEach((s) => {
        novosSlots[s.dia_semana] = {
          ativo: true,
          horaInicio: s.hora_inicio.slice(0, 5),
          horaFim: s.hora_fim.slice(0, 5),
        }
      })
      setSlots(novosSlots)

      setLoading(false)
    }
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setAGuardar(true)
    setErro('')

    const supabase = createClient()
    const fotosAntes = await lerUrlsDeFotos(supabase, 'boletos_servicos', params.id, ['foto_url', 'fotos_urls'])

    let fotosFinais = fotosExistentes
    if (fotosNovas.length > 0 && userId) {
      const resultado = await enviarFotosPublicacao(fotosNovas, userId)
      if ('erro' in resultado) {
        setErro(resultado.erro)
        setAGuardar(false)
        return
      }
      fotosFinais = [...fotosExistentes, ...resultado.urls]
    }

    const { error } = await supabase
      .from('boletos_servicos')
      .update({
        titulo,
        categoria,
        descricao,
        disponibilidade_horas: disponibilidadeFlexivel ? 0 : parseInt(horasSemana) || 0,
        disponibilidade_minutos: disponibilidadeFlexivel ? 0 : parseInt(minutosSemana) || 0,
        disponibilidade_flexivel: disponibilidadeFlexivel,
        origem: categoria === 'boleias' ? origem.trim() || null : null,
        destino: categoria === 'boleias' ? destino.trim() || null : null,
        data_viagem: categoria === 'boleias' ? dataViagem || null : null,
        hora_partida: categoria === 'boleias' ? horaPartida || null : null,
        hora_chegada: categoria === 'boleias' ? horaChegada || null : null,
        lugares_disponiveis: categoria === 'boleias' && lugaresDisponiveis ? parseInt(lugaresDisponiveis) : null,
        custo_a_dividir: categoria === 'boleias' && custoADividir ? parseFloat(custoADividir) : null,
        ativo,
        foto_url: fotosFinais[0] || null,
        fotos_urls: fotosFinais,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', params.id)

    if (error) {
      setErro(error.message)
      setAGuardar(false)
      return
    }

    // Substitui todo o horário: apaga o antigo e insere o novo
    await supabase.from('boletos_disponibilidade').delete().eq('servico_id', params.id)

    const slotsAtivos = disponibilidadeFlexivel
      ? []
      : Object.entries(slots)
          .filter(([, s]) => s.ativo)
          .map(([dia, s]) => ({
            servico_id: params.id,
            dia_semana: parseInt(dia),
            hora_inicio: s.horaInicio,
            hora_fim: s.horaFim,
          }))

    if (slotsAtivos.length > 0) {
      await supabase.from('boletos_disponibilidade').insert(slotsAtivos)
    }

    await removerFicheirosPorUrl(supabase, fotosAntes, fotosFinais)
    setAGuardar(false)
    router.push(`/banco-servicos/${params.id}`)
  }

  async function eliminarServico() {
    if (!window.confirm(t('bse.confirmarEliminar'))) return

    const supabase = createClient()
    const fotos = await lerUrlsDeFotos(supabase, 'boletos_servicos', params.id, ['foto_url', 'fotos_urls'])
    const { error } = await supabase.from('boletos_servicos').delete().eq('id', params.id)
    if (!error) await removerFicheirosPorUrl(supabase, fotos)
    router.push('/banco-servicos')
  }

  if (loading) return <p>{t('bse.aCarregar')}</p>
  if (naoAutorizado) return <p>{t('bse.naoAutorizado')}</p>

  return (
    <section className="form-page">
      <h1>{t('bse.titulo')}</h1>

      <form onSubmit={guardar} className="form">
        <label>
          {t('bse.tituloServico')}
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
        </label>
        <label>
          {t('bse.descricao')}
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </label>
        <label>
          {t('bse.categoria')}
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATEGORIAS.map((c) => (
              <option key={c.valor} value={c.valor}>{c.nome}</option>
            ))}
          </select>
        </label>

        {categoria === 'boleias' && (
          <>
            <div className="form-row">
              <label>
                {t('banco.origem')}
                <input value={origem} onChange={(e) => setOrigem(e.target.value)} placeholder={t('ph.exBraga')} required />
              </label>
              <label>
                {t('banco.destino')}
                <input value={destino} onChange={(e) => setDestino(e.target.value)} placeholder={t('ph.exPorto')} required />
              </label>
            </div>
            <div className="form-row">
              <label>
                {t('banco.dataViagem')}
                <input type="date" value={dataViagem} onChange={(e) => setDataViagem(e.target.value)} />
              </label>
              <label>
                {t('banco.horaPartida')}
                <input type="time" value={horaPartida} onChange={(e) => setHoraPartida(e.target.value)} />
              </label>
              <label>
                {t('banco.horaChegada')}
                <input type="time" value={horaChegada} onChange={(e) => setHoraChegada(e.target.value)} />
              </label>
            </div>
            <small style={{ color: 'var(--texto-suave)', margin: '-0.5rem 0 0' }}>{t('banco.ajudaBoleias')}</small>
            <div className="form-row">
              <label>
                {t('banco.lugaresDisponiveis')}
                <input type="number" min="1" step="1" value={lugaresDisponiveis} onChange={(e) => setLugaresDisponiveis(e.target.value)} />
              </label>
              <label>
                {t('banco.custoADividir')}
                <input type="number" min="0" step="0.01" value={custoADividir} onChange={(e) => setCustoADividir(e.target.value)} />
              </label>
            </div>
          </>
        )}

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', flexDirection: 'row', fontWeight: 'normal' }}>
          <input
            type="checkbox"
            checked={disponibilidadeFlexivel}
            onChange={(e) => setDisponibilidadeFlexivel(e.target.checked)}
            style={{ width: 'auto', marginTop: '0.2rem' }}
          />
          <span>
            {t('flex.disponibilidadeFlexivel')}
            <br />
            <small style={{ color: 'var(--texto-suave)' }}>{t('flex.disponibilidadeFlexivelDesc')}</small>
          </span>
        </label>
        {!disponibilidadeFlexivel && (
          <div className="form-row">
            <label>
              {t('bse.disponivelHoras')}
              <input type="number" min="0" value={horasSemana} onChange={(e) => setHorasSemana(e.target.value)} />
            </label>
            <label>
              {t('bse.disponivelMinutos')}
              <input type="number" min="0" max="59" value={minutosSemana} onChange={(e) => setMinutosSemana(e.target.value)} />
            </label>
          </div>
        )}
        <label>
          {t('banco.fotoOpcional')}
          <GestorFotosPublicacao
            fotosExistentes={fotosExistentes}
            onRemoverExistente={(url) => setFotosExistentes((fs) => fs.filter((f) => f !== url))}
            ficheirosNovos={fotosNovas}
            onChangeFicheirosNovos={setFotosNovas}
            pesquisaWeb={{ termoInicial: titulo }}
          />
        </label>

        {!disponibilidadeFlexivel && <SeletorDisponibilidadeSemanal slots={slots} onChange={setSlots} />}

        <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', fontWeight: 'normal' }}>
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          {t('bse.servicoAtivo')}
        </label>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="submit" className="btn btn-primary" disabled={aGuardar}>
            {aGuardar ? t('bse.aGuardar') : t('bse.guardarAlteracoes')}
          </button>
          <button type="button" className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={eliminarServico}>
            {t('bse.eliminarServico')}
          </button>
        </div>
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      </form>
    </section>
  )
}
