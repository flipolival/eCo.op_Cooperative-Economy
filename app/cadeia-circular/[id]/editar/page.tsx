'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl, lerUrlsDeFotos } from '@/lib/storageFicheiros'
import DesenharRegiaoMapa from '@/components/DesenharRegiaoMapa'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import SeletorOrigensMaterial from '@/components/SeletorOrigensMaterial'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import type { MaterialCircular, PontoMapa } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'

const NOMES_ETAPA: Record<string, string> = {
  materia_prima: 'Matéria-prima',
  transformacao: 'Transformação',
  reutilizacao: 'Resíduos',
}

const ETAPAS = Object.entries(NOMES_ETAPA).map(([valor, nome]) => ({ valor, nome }))

const CATEGORIAS = [
  'Madeira', 'Têxtil', 'Plástico', 'Metal', 'Vidro', 'Orgânico', 'Papel/Cartão', 'Eletrónica', 'Sementes', 'Outro',
]

export default function EditarMaterialPage() {
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [naoAutorizado, setNaoAutorizado] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [todosMateriais, setTodosMateriais] = useState<MaterialCircular[]>([])

  const [titulo, setTitulo] = useState('')
  const [categoria, setCategoria] = useState('')
  const [etapa, setEtapa] = useState('')
  const [aceitaDinheiro, setAceitaDinheiro] = useState(true)
  const [aceitaBoletos, setAceitaBoletos] = useState(false)
  const [ehDoacao, setEhDoacao] = useState(false)
  const [preco, setPreco] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [unidade, setUnidade] = useState('kg')
  const [descricao, setDescricao] = useState('')
  const [variedade, setVariedade] = useState('')
  const [epocaPlantio, setEpocaPlantio] = useState('')
  const [localidade, setLocalidade] = useState('')
  const [regiao, setRegiao] = useState<PontoMapa[]>([])
  const [origemIds, setOrigemIds] = useState<string[]>([])
  const [fotosExistentes, setFotosExistentes] = useState<string[]>([])
  const [fotosNovas, setFotosNovas] = useState<File[]>([])
  const [ativo, setAtivo] = useState(true)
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

      const { data: material } = await supabase
        .from('materiais_circulares')
        .select('*')
        .eq('id', params.id)
        .maybeSingle()

      if (!material || material.user_id !== userData.user.id) {
        setNaoAutorizado(true)
        setLoading(false)
        return
      }

      setUserId(userData.user.id)
      setTitulo(material.titulo)
      setCategoria(material.categoria)
      setEtapa(material.etapa)
      setEhDoacao(material.eh_doacao)
      setAceitaDinheiro(material.eh_doacao ? false : material.aceita_dinheiro)
      setAceitaBoletos(material.eh_doacao ? false : material.aceita_boletos)
      setPreco(material.preco != null ? String(material.preco) : '')
      setQuantidade(material.quantidade != null ? String(material.quantidade) : '')
      setUnidade(material.unidade || 'kg')
      setDescricao(material.descricao || '')
      setVariedade(material.variedade || '')
      setEpocaPlantio(material.epoca_plantio || '')
      setLocalidade(material.localidade || '')
      setRegiao((material.regiao as PontoMapa[]) || [])
      // Lista completa de origens; para publicações antigas, usa a origem única de origem_id.
      const { data: ligacoes } = await supabase
        .from('materiais_circulares_origens')
        .select('origem_id')
        .eq('material_id', params.id)
      const idsLigados = (ligacoes || []).map((l: { origem_id: string }) => l.origem_id)
      setOrigemIds(idsLigados.length > 0 ? idsLigados : material.origem_id ? [material.origem_id] : [])
      setFotosExistentes(material.fotos_urls?.length ? material.fotos_urls : (material.foto_url ? [material.foto_url] : []))
      setAtivo(material.ativo)

      const { data: todos } = await supabase
        .from('materiais_circulares')
        .select('*')
        .eq('ativo', true)
        .order('criado_em', { ascending: false })
      setTodosMateriais((todos as unknown as MaterialCircular[]) || [])

      setLoading(false)
    }
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  // "É uma doação" e as restantes formas de pagamento anulam-se
  // mutuamente: marcar uma desmarca sempre a outra.
  function alternarDinheiro(marcado: boolean) {
    setAceitaDinheiro(marcado)
    if (marcado) setEhDoacao(false)
  }

  function alternarBoletos(marcado: boolean) {
    setAceitaBoletos(marcado)
    if (marcado) setEhDoacao(false)
  }

  function alternarDoacao(marcado: boolean) {
    setEhDoacao(marcado)
    if (marcado) {
      setAceitaDinheiro(false)
      setAceitaBoletos(false)
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')

    if (!localidade.trim() && regiao.length < 3) {
      setErro('Indica a localidade, ou desenha a região no mapa, antes de guardar.')
      return
    }

    setAGuardar(true)
    const supabase = createClient()
    const fotosAntes = await lerUrlsDeFotos(supabase, 'materiais_circulares', params.id, ['foto_url', 'fotos_urls'])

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
      .from('materiais_circulares')
      .update({
        titulo: titulo.trim(),
        categoria,
        etapa,
        tipo_oferta: ehDoacao ? 'doacao' : 'venda',
        preco: ehDoacao ? null : preco ? parseFloat(preco) : null,
        aceita_dinheiro: ehDoacao ? false : aceitaDinheiro,
        aceita_boletos: ehDoacao ? false : aceitaBoletos,
        eh_doacao: ehDoacao,
        quantidade: quantidade ? parseFloat(quantidade) : null,
        unidade,
        descricao: descricao.trim() || null,
        localidade: localidade.trim() || null,
        regiao: regiao.length >= 3 ? regiao : null,
        origem_id: origemIds[0] || null,
        variedade: categoria === 'Sementes' ? variedade.trim() || null : null,
        epoca_plantio: categoria === 'Sementes' ? epocaPlantio.trim() || null : null,
        foto_url: fotosFinais[0] || null,
        fotos_urls: fotosFinais,
        ativo,
      })
      .eq('id', params.id)

    if (error) {
      setErro(t('erro.guardar') + ' ' + error.message)
      setAGuardar(false)
      return
    }

    // Substitui a lista de origens pela escolhida (apaga e volta a criar).
    const { error: erroApagar } = await supabase.from('materiais_circulares_origens').delete().eq('material_id', params.id)
    const { error: erroOrigens } = erroApagar
      ? { error: erroApagar }
      : origemIds.length > 0
      ? await supabase
          .from('materiais_circulares_origens')
          .insert(origemIds.map((origem) => ({ material_id: params.id, origem_id: origem })))
      : { error: null }
    if (erroOrigens) {
      setErro(t('orig.erroGuardar') + ' ' + erroOrigens.message)
      setAGuardar(false)
      return
    }

    await removerFicheirosPorUrl(supabase, fotosAntes, fotosFinais)
    setAGuardar(false)
    router.push(`/cadeia-circular/${params.id}`)
  }

  async function eliminar() {
    const confirmar = window.confirm(
      'Tens a certeza que queres eliminar esta publicação? Esta ação não pode ser desfeita e remove também qualquer pedido/troca associado.'
    )
    if (!confirmar) return

    const supabase = createClient()
    const fotos = await lerUrlsDeFotos(supabase, 'materiais_circulares', params.id, ['foto_url', 'fotos_urls'])
    const { error } = await supabase.from('materiais_circulares').delete().eq('id', params.id)

    if (error) {
      setErro(t('erro.eliminar') + ' ' + error.message)
      return
    }

    await removerFicheirosPorUrl(supabase, fotos)
    router.push('/cadeia-circular/minhas-publicacoes')
  }

  if (loading) return <p>{t('rmp.aCarregar')}</p>
  if (naoAutorizado) return <p>{t('rmp.naoAutorizado')}</p>

  return (
    <section className="form-page">
      <h1>{t('rmp.editarPublicacao')}</h1>

      <form onSubmit={guardar} className="form">
        <label>
          {t('rmp.tituloItem')}
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
        </label>

        <label>
          {t('rmp.descricao')}
          <textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </label>

        <div className="form-row">
          <label>
            {t('rmp.etapaCadeia')}
            <select value={etapa} onChange={(e) => setEtapa(e.target.value)}>
              {ETAPAS.map((e) => (
                <option key={e.valor} value={e.valor}>{e.nome}</option>
              ))}
            </select>
          </label>
          <label>
            {t('rmp.categoria')}
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {CATEGORIAS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        {categoria === 'Sementes' && (
          <div className="form-row">
            <label>
              {t('roteiro.variedade')}
              <input value={variedade} onChange={(e) => setVariedade(e.target.value)} placeholder={t('ph.exMilho')} />
            </label>
            <label>
              {t('roteiro.epocaPlantio')}
              <input value={epocaPlantio} onChange={(e) => setEpocaPlantio(e.target.value)} placeholder={t('ph.exOutono')} />
            </label>
          </div>
        )}

        <label>
          {t('rmp.formasPagamento')}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.4rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal', flexBasis: '100%' }}>
              <input
                type="checkbox"
                checked={ehDoacao}
                onChange={(e) => alternarDoacao(e.target.checked)}
              />
              {t('rmp.ehDoacao')}
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
              <input
                type="checkbox"
                checked={aceitaBoletos}
                onChange={(e) => alternarBoletos(e.target.checked)}
              />
              {t('rmp.boletosTaxa')}
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
              <input
                type="checkbox"
                checked={aceitaDinheiro}
                onChange={(e) => alternarDinheiro(e.target.checked)}
              />
              {t('rmp.dinheiro')}
            </label>
          </div>
        </label>

        {!ehDoacao && (
          <label>
            {t('rmp.preco')}
            <input type="number" step="0.01" min="0" value={preco} onChange={(e) => setPreco(e.target.value)} />
          </label>
        )}

        <div className="form-row">
          <label>
            {t('rmp.quantidade')}
            <input type="number" step="0.01" min="0" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
          </label>
          <label>
            {t('rmp.unidade')}
            <select value={unidade} onChange={(e) => setUnidade(e.target.value)}>
              <option value="kg">{t('rmp.unidadeKg')}</option>
              <option value="unidade">{t('rmp.unidadeUnidade')}</option>
              <option value="litro">{t('rmp.unidadeLitro')}</option>
              <option value="m3">{t('rmp.unidadeM3')}</option>
              <option value="caixa">{t('rmp.unidadeCaixa')}</option>
            </select>
          </label>
        </div>

        <SeletorOrigensMaterial
          opcoes={todosMateriais.filter((m) => m.id !== params.id)}
          selecionados={origemIds}
          onChange={setOrigemIds}
        />

        <label>
          {t('rmp.localizacaoObrigatoria')}
          <DesenharRegiaoMapa
            valorInicial={regiao}
            onChange={setRegiao}
            localidade={localidade}
            onLocalidadeChange={setLocalidade}
          />
        </label>

        <label>
          {t('roteiro.fotoOpcional')}
          <GestorFotosPublicacao
            fotosExistentes={fotosExistentes}
            onRemoverExistente={(url) => setFotosExistentes((fs) => fs.filter((f) => f !== url))}
            ficheirosNovos={fotosNovas}
            onChangeFicheirosNovos={setFotosNovas}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', fontWeight: 'normal' }}>
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          {t('rmp.publicacaoAtiva')}
        </label>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="submit" className="btn btn-primary" disabled={aGuardar}>
            {aGuardar ? t('rmp.aGuardar') : t('rmp.guardarAlteracoes')}
          </button>
          <button type="button" className="btn btn-secondary" style={{ color: '#662d91', borderColor: 'var(--cor-logo)' }} onClick={eliminar}>
            {t('rmp.eliminarPublicacao')}
          </button>
        </div>
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      </form>
    </section>
  )
}
