'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl, lerUrlsDeFotos } from '@/lib/storageFicheiros'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import { useLocale } from '@/lib/i18n'

export default function EditarItemPage() {
  const { t } = useLocale()
  const CATEGORIAS = [
    { valor: 'ferramentas', nome: t('catbib.ferramentas') },
    { valor: 'jardim', nome: t('catbib.jardim') },
    { valor: 'cozinha', nome: t('catbib.cozinha') },
    { valor: 'eletronica', nome: t('catbib.eletronica') },
    { valor: 'desporto', nome: t('catbib.desporto') },
    { valor: 'casa-quarto', nome: t('catbib.casaQuarto') },
    { valor: 'outro', nome: t('catbib.outro') },
  ]
  const params = useParams<{ id: string }>()
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [naoAutorizado, setNaoAutorizado] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  const [titulo, setTitulo] = useState('')
  const [fotosExistentes, setFotosExistentes] = useState<string[]>([])
  const [fotosNovas, setFotosNovas] = useState<File[]>([])
  const [categoria, setCategoria] = useState('ferramentas')
  const [descricao, setDescricao] = useState('')
  const [taxaDesgaste, setTaxaDesgaste] = useState('0')
  const [tipoTaxa, setTipoTaxa] = useState('total')
  const [localidade, setLocalidade] = useState('')
  const [capacidadePessoas, setCapacidadePessoas] = useState('')
  const [disponivelDe, setDisponivelDe] = useState('')
  const [disponivelAte, setDisponivelAte] = useState('')
  const [disponivel, setDisponivel] = useState(true)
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

      const { data: item } = await supabase
        .from('biblioteca_itens')
        .select('*')
        .eq('id', params.id)
        .maybeSingle()

      if (!item || item.user_id !== userData.user.id) {
        setNaoAutorizado(true)
        setLoading(false)
        return
      }

      setUserId(userData.user.id)
      setFotosExistentes(item.fotos_urls?.length ? item.fotos_urls : (item.foto_url ? [item.foto_url] : []))
      setTitulo(item.titulo)
      setCategoria(item.categoria)
      setDescricao(item.descricao || '')
      setTaxaDesgaste(String(item.taxa_desgaste || 0))
      setTipoTaxa(item.tipo_taxa || 'total')
      setLocalidade(item.localidade || '')
      setCapacidadePessoas(item.capacidade_pessoas != null ? String(item.capacidade_pessoas) : '')
      setDisponivelDe(item.disponivel_de || '')
      setDisponivelAte(item.disponivel_ate || '')
      setDisponivel(item.disponivel)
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
    const fotosAntes = await lerUrlsDeFotos(supabase, 'biblioteca_itens', params.id, ['foto_url', 'fotos_urls'])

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
      .from('biblioteca_itens')
      .update({
        titulo,
        categoria,
        descricao,
        taxa_desgaste: parseFloat(taxaDesgaste) || 0,
        tipo_taxa: tipoTaxa,
        localidade: categoria === 'casa-quarto' ? (localidade || null) : null,
        capacidade_pessoas: categoria === 'casa-quarto' && capacidadePessoas ? parseInt(capacidadePessoas, 10) : null,
        disponivel_de: categoria === 'casa-quarto' ? (disponivelDe || null) : null,
        disponivel_ate: categoria === 'casa-quarto' ? (disponivelAte || null) : null,
        disponivel,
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

    await removerFicheirosPorUrl(supabase, fotosAntes, fotosFinais)
    setAGuardar(false)
    router.push(`/biblioteca/${params.id}`)
  }

  async function eliminarItem() {
    if (!window.confirm(t('bibe2.confirmarEliminar'))) return

    const supabase = createClient()
    const fotos = await lerUrlsDeFotos(supabase, 'biblioteca_itens', params.id, ['foto_url', 'fotos_urls'])
    const { error } = await supabase.from('biblioteca_itens').delete().eq('id', params.id)
    if (!error) await removerFicheirosPorUrl(supabase, fotos)
    router.push('/biblioteca')
  }

  if (loading) return <p>{t('bibe2.aCarregar')}</p>
  if (naoAutorizado) return <p>{t('bibe2.naoAutorizado')}</p>

  return (
    <section className="form-page">
      <h1>{t('bibe2.titulo')}</h1>

      <form onSubmit={guardar} className="form">
        <label>
          {t('bibe2.tituloItem')}
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
        </label>
        <label>
          {t('bibe2.descricao')}
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </label>
        <div className="form-row">
          <label>
            {t('bibe2.categoria')}
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {CATEGORIAS.map((c) => (
                <option key={c.valor} value={c.valor}>{c.nome}</option>
              ))}
            </select>
          </label>
          <label>
            {t('bibe2.taxaDesgaste')}
            <input type="number" step="0.5" min="0" value={taxaDesgaste} onChange={(e) => setTaxaDesgaste(e.target.value)} />
          </label>
          <label>
            {t('bibe2.tipoTaxa')}
            <select value={tipoTaxa} onChange={(e) => setTipoTaxa(e.target.value)}>
              <option value="total">{t('bibe2.valorTotalFixo')}</option>
              <option value="dia">{t('bibe2.porDia')}</option>
              <option value="semana">{t('bibe2.porSemana')}</option>
              <option value="mes">{t('bibe2.porMes')}</option>
            </select>
          </label>
        </div>
        {categoria === 'casa-quarto' && (
          <div className="form-row">
            <label>
              {t('bib.localidade')}
              <input value={localidade} onChange={(e) => setLocalidade(e.target.value)} placeholder={t('ph.exLisboa')} />
            </label>
            <label>
              {t('bib.capacidadePessoas')}
              <input type="number" min="1" step="1" value={capacidadePessoas} onChange={(e) => setCapacidadePessoas(e.target.value)} />
            </label>
          </div>
        )}
        {categoria === 'casa-quarto' && (
          <div className="form-row">
            <label>
              {t('bib.disponivelDe')}
              <input type="date" value={disponivelDe} onChange={(e) => setDisponivelDe(e.target.value)} />
            </label>
            <label>
              {t('bib.disponivelAte')}
              <input type="date" value={disponivelAte} onChange={(e) => setDisponivelAte(e.target.value)} />
            </label>
          </div>
        )}
        <label>
          {t('bib.fotoOpcional')}
          <GestorFotosPublicacao
            fotosExistentes={fotosExistentes}
            onRemoverExistente={(url) => setFotosExistentes((fs) => fs.filter((f) => f !== url))}
            ficheirosNovos={fotosNovas}
            onChangeFicheirosNovos={setFotosNovas}
            pesquisaWeb={{ termoInicial: titulo }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', fontWeight: 'normal' }}>
          <input type="checkbox" checked={disponivel} onChange={(e) => setDisponivel(e.target.checked)} />
          {t('bibe2.disponivelAgora')}
        </label>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="submit" className="btn btn-primary" disabled={aGuardar}>
            {aGuardar ? t('bibe2.aGuardar') : t('bibe2.guardarAlteracoes')}
          </button>
          <button type="button" className="btn btn-secondary" style={{ color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={eliminarItem}>
            {t('bibe2.eliminarItem')}
          </button>
        </div>
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      </form>
    </section>
  )
}
