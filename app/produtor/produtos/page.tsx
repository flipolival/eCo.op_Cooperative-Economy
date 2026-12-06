'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import type { Produto, Categoria } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import NovaCategoriaGenerica from '@/components/NovaCategoriaGenerica'
import PesquisaImagensWeb from '@/components/PesquisaImagensWeb'
import { ordenarCategorias } from '@/lib/categorias'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

// Fora do componente: gera um nome de ficheiro único para o upload de uma foto.
// Mantido fora do corpo do componente porque usa Date.now()/Math.random(),
// que são impuras e não devem ser chamadas durante a renderização.
function gerarNomeFicheiroFoto(produtorId: string, nomeOriginal: string) {
  const extensao = nomeOriginal.split('.').pop()
  return `${produtorId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extensao}`
}

export default function ProdutosProdutorPage() {
  const router = useRouter()
  const { t } = useLocale()
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [produtorId, setProdutorId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [edApenasCooperativa, setEdApenasCooperativa] = useState(false)
  const [minhaCooperativa, setMinhaCooperativa] = useState<string | null>(null)
  const [categorias, setCategorias] = useState<Categoria[]>([])

  // Edição de um produto já existente
  const [idEmEdicao, setIdEmEdicao] = useState<string | null>(null)
  const [edTitulo, setEdTitulo] = useState('')
  const [edPreco, setEdPreco] = useState('')
  const [edAceitaDinheiro, setEdAceitaDinheiro] = useState(true)
  const [edAceitaBoletos, setEdAceitaBoletos] = useState(false)
  const [edEhDoacao, setEdEhDoacao] = useState(false)
  const [edUnidade, setEdUnidade] = useState('kg')
  const [edQuantidade, setEdQuantidade] = useState('')
  const [edInfoEntrega, setEdInfoEntrega] = useState('')
  const [edEncomendaMin, setEdEncomendaMin] = useState('')
  const [edEncomendaMax, setEdEncomendaMax] = useState('')
  const [edVisivelConsumidor, setEdVisivelConsumidor] = useState(true)
  const [edVisivelNegocio, setEdVisivelNegocio] = useState(true)
  const [edFrequenciaEncomenda, setEdFrequenciaEncomenda] = useState('')
  const [edDescricao, setEdDescricao] = useState('')
  const [edCategoriaSelecionada, setEdCategoriaSelecionada] = useState<string>('')
  const [edFotosExistentes, setEdFotosExistentes] = useState<string[]>([])
  const [edFotosNovas, setEdFotosNovas] = useState<File[]>([])
  const [aGuardarEdicao, setAGuardarEdicao] = useState(false)
  const [erroEdicao, setErroEdicao] = useState('')

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        router.push('/produtor/login')
        return
      }

      const { data: perfil } = await supabase
        .from('perfis')
        .select('cooperativa_nome, cooperativa_confirmada')
        .eq('user_id', userData.user.id)
        .maybeSingle()
      if (perfil?.cooperativa_nome && perfil?.cooperativa_confirmada) {
        setMinhaCooperativa(perfil.cooperativa_nome)
      }

      const { data: produtor } = await supabase
        .from('produtores')
        .select('id')
        .eq('user_id', userData.user.id)
        .single()

      if (produtor) {
        setProdutorId(produtor.id)
      }

      // Junta os produtos/serviços do catálogo do produtor com os seus
      // artigos pessoais em 2ª mão (publicados com a identidade pessoal),
      // numa única lista ordenada pela data de publicação.
      const [{ data: listaProdutos }, { data: listaArtigos }] = await Promise.all([
        produtor
          ? supabase
              .from('produtos')
              .select('*, produto_categorias(categoria_id)')
              .eq('produtor_id', produtor.id)
              .order('criado_em', { ascending: false })
          : Promise.resolve({ data: [] as Produto[] }),
        supabase
          .from('produtos')
          .select('*, produto_categorias(categoria_id)')
          .eq('user_id', userData.user.id)
          .order('criado_em', { ascending: false }),
      ])
      const todosOsMeus = [...((listaProdutos as Produto[]) || []), ...((listaArtigos as Produto[]) || [])].sort(
        (a, b) => new Date(b.criado_em ?? 0).getTime() - new Date(a.criado_em ?? 0).getTime()
      )
      setProdutos(todosOsMeus)

      const { data: listaCategorias } = await supabase
        .from('categorias')
        .select('*')
        .order('nome')
      const categoriasOrdenadas = ordenarCategorias((listaCategorias as Categoria[]) || [])
      setCategorias(categoriasOrdenadas)

      setLoading(false)
    }
    carregar()
  }, [router])

  async function removerProduto(id: string) {
    const supabase = createClient()
    const fotos = produtos.find((p) => p.id === id)?.fotos ?? []
    const { error } = await supabase.from('produtos').delete().eq('id', id)
    if (!error) await removerFicheirosPorUrl(supabase, fotos)
    setProdutos(produtos.filter((p) => p.id !== id))
  }

  function iniciarEdicao(produto: Produto) {
    setIdEmEdicao(produto.id)
    setEdTitulo(produto.titulo)
    setEdPreco(produto.preco != null ? String(produto.preco) : '')
    setEdAceitaDinheiro(produto.eh_doacao ? false : produto.aceita_dinheiro ?? (produto.meio_troca === 'dinheiro'))
    setEdAceitaBoletos(produto.eh_doacao ? false : produto.aceita_boletos ?? (produto.meio_troca === 'boletos'))
    setEdEhDoacao(produto.eh_doacao ?? (produto.meio_troca === 'oferta'))
    setEdUnidade(produto.unidade || 'kg')
    setEdQuantidade(produto.quantidade_disponivel != null ? String(produto.quantidade_disponivel) : '')
    setEdInfoEntrega(produto.info_entrega || '')
    setEdEncomendaMin(produto.encomenda_min_kg != null ? String(produto.encomenda_min_kg) : '')
    setEdEncomendaMax(produto.encomenda_max_kg != null ? String(produto.encomenda_max_kg) : '')
    setEdVisivelConsumidor(produto.visivel_consumidor !== false)
    setEdVisivelNegocio(produto.visivel_negocio !== false)
    setEdFrequenciaEncomenda(produto.frequencia_encomenda || '')
    setEdDescricao(produto.descricao || '')
    setEdFotosExistentes(produto.fotos || [])
    setEdFotosNovas([])
    setErroEdicao('')
    // produto_categorias vem da query inicial como [{categoria_id: '...'}, ...]
    const categoriaAtual = produto.produto_categorias?.[0]?.categoria_id || produto.categoria_id || ''
    setEdCategoriaSelecionada(categoriaAtual)
  }

  function cancelarEdicao() {
    setIdEmEdicao(null)
    setErroEdicao('')
  }

  function removerFotoExistente(url: string) {
    setEdFotosExistentes((atuais) => atuais.filter((f) => f !== url))
  }

  async function guardarEdicao(e: React.FormEvent, id: string) {
    e.preventDefault()
    if (!produtorId) return

    if (!edVisivelConsumidor && !edVisivelNegocio) {
      setErroEdicao('Escolhe pelo menos um grupo para quem o produto deve aparecer.')
      return
    }

    setAGuardarEdicao(true)
    setErroEdicao('')
    const supabase = createClient()

    // 1. Fazer upload das fotos novas escolhidas
    const urlsNovas: string[] = []
    for (const ficheiro of edFotosNovas) {
      const nomeFicheiro = gerarNomeFicheiroFoto(produtorId, ficheiro.name)

      const { error: erroUploadFoto } = await supabase.storage
        .from('produtos-fotos')
        .upload(nomeFicheiro, ficheiro)

      if (erroUploadFoto) {
        setErroEdicao(t('erro.fotos') + ' ' + erroUploadFoto.message)
        setAGuardarEdicao(false)
        return
      }

      const { data: urlPublica } = supabase.storage
        .from('produtos-fotos')
        .getPublicUrl(nomeFicheiro)

      urlsNovas.push(urlPublica.publicUrl)
    }

    const fotosFinais = [...edFotosExistentes, ...urlsNovas]

    // 2. Atualizar os dados do produto
    const { data, error } = await supabase
      .from('produtos')
      .update({
        titulo: edTitulo,
        preco: edEhDoacao ? null : edPreco ? parseFloat(edPreco) : null,
        meio_troca: edEhDoacao ? 'oferta' : edAceitaBoletos && !edAceitaDinheiro ? 'boletos' : 'dinheiro',
        preco_boletos: edEhDoacao ? null : edAceitaBoletos && edPreco ? parseFloat(edPreco) : null,
        aceita_dinheiro: edEhDoacao ? false : edAceitaDinheiro,
        aceita_boletos: edEhDoacao ? false : edAceitaBoletos,
        eh_doacao: edEhDoacao,
        unidade: edUnidade,
        quantidade_disponivel: edQuantidade ? parseFloat(edQuantidade) : null,
        info_entrega: edInfoEntrega,
        encomenda_min_kg: edEncomendaMin ? parseFloat(edEncomendaMin) : null,
        encomenda_max_kg: edEncomendaMax ? parseFloat(edEncomendaMax) : null,
        encomenda_unidade: edUnidade,
        visivel_consumidor: edVisivelConsumidor,
        visivel_negocio: edVisivelNegocio,
        frequencia_encomenda: edFrequenciaEncomenda || null,
        descricao: edDescricao,
        fotos: fotosFinais,
        categoria_id: edCategoriaSelecionada || null,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      setErroEdicao(t('erro.guardarAlteracoes') + ' ' + error.message)
      setAGuardarEdicao(false)
      return
    }

    // As fotos retiradas nesta edição deixam de ser usadas: apaga-as do storage.
    const fotosAntes = produtos.find((p) => p.id === id)?.fotos ?? []
    await removerFicheirosPorUrl(supabase, fotosAntes.filter((u) => !fotosFinais.includes(u)))

    // 3. Substituir a categoria associada: apaga a antiga e insere a nova
    await supabase.from('produto_categorias').delete().eq('produto_id', id)
    if (edCategoriaSelecionada) {
      const { error: erroCategorias } = await supabase
        .from('produto_categorias')
        .insert({ produto_id: id, categoria_id: edCategoriaSelecionada })
      if (erroCategorias) {
        setErroEdicao('Produto atualizado, mas houve um erro ao guardar a categoria: ' + erroCategorias.message)
      }
    }

    // 4. Atualizar a lista local, mantendo a relação produto_categorias em memória
    setProdutos(
      produtos.map((p) =>
        p.id === id
          ? ({
              ...(data as Produto),
              produto_categorias: edCategoriaSelecionada ? [{ categoria_id: edCategoriaSelecionada }] : [],
            } as Produto)
          : p
      )
    )
    setAGuardarEdicao(false)
    setIdEmEdicao(null)
  }

  if (loading) return <p>{t('segmao.aCarregar')}</p>

  return (
    <section className="dashboard">
      <h1>{t('prod.meusProdutosCompleto')}</h1>

      <div className="dashboard-novo-produto">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <Link href="/produtos/novo" className="btn btn-primary">
            + {t('prod.adicionarProduto')}
          </Link>
        </div>
        {produtos.length === 0 && <p>{t('prod.aindaNaoTens')}</p>}
        <ul className="dashboard-produtos-lista">
          {produtos.map((produto) => (
            <li key={produto.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              {idEmEdicao === produto.id ? (
                <form onSubmit={(e) => guardarEdicao(e, produto.id)} className="form">
                  <label>
                    {t('prod.tituloProduto')}
                    <input value={edTitulo} onChange={(e) => setEdTitulo(e.target.value)} required />
                  </label>
                  <label>
                    {t('prod.descricao')}
                    <textarea value={edDescricao} onChange={(e) => setEdDescricao(e.target.value)} />
                  </label>
                  <div className="form-row">
                    <label>
                      {t('prod.formasPagamento')}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.4rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
                          <input
                            type="checkbox"
                            checked={edAceitaDinheiro}
                            onChange={(e) => {
                              setEdAceitaDinheiro(e.target.checked)
                              if (e.target.checked) setEdEhDoacao(false)
                            }}
                          />
                          {t('prod.dinheiro')}
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
                          <input
                            type="checkbox"
                            checked={edAceitaBoletos}
                            onChange={(e) => {
                              setEdAceitaBoletos(e.target.checked)
                              if (e.target.checked) setEdEhDoacao(false)
                            }}
                          />
                          {t('prod.boletosTaxa')}
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal', flexBasis: '100%' }}>
                          <input
                            type="checkbox"
                            checked={edEhDoacao}
                            onChange={(e) => {
                              setEdEhDoacao(e.target.checked)
                              if (e.target.checked) {
                                setEdAceitaDinheiro(false)
                                setEdAceitaBoletos(false)
                              } else {
                                setEdAceitaDinheiro(true)
                              }
                            }}
                          />
                          {t('prod.ehDoacao')}
                        </label>
                      </div>
                    </label>
                  </div>
                  {!edEhDoacao && (
                    <div className="form-row">
                      <label>
                        {t('prod.preco')}
                        <input type="number" step="0.01" value={edPreco} onChange={(e) => setEdPreco(e.target.value)} />
                      </label>
                    </div>
                  )}
                  <div className="form-row">
                    <label>
                      {t('prod.quantidadeDisponivel')}
                      <input type="number" step="0.01" value={edQuantidade} onChange={(e) => setEdQuantidade(e.target.value)} />
                      <small style={{ color: 'var(--texto-suave)' }}>{t('prod.ajudaQuantidade')}</small>
                    </label>
                    <label>
                      {t('prod.unidade')}
                      <select value={edUnidade} onChange={(e) => setEdUnidade(e.target.value)}>
                        <option value="kg">{t('prod.unidadeKg')}</option>
                        <option value="g">{t('prod.unidadeG')}</option>
                        <option value="unidade">{t('prod.unidadeUnidade')}</option>
                        <option value="litro">{t('prod.unidadeLitro')}</option>
                        <option value="duzia">{t('prod.unidadeDuzia')}</option>
                        <option value="caixa">{t('prod.unidadeCaixa')}</option>
                        <option value="hora">{t('prod.unidadeHora')}</option>
                      </select>
                    </label>
                  </div>
                  <div className="form-row">
                    <label>
                      {t('prod.volumeMin')}
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="Ex: 1"
                        value={edEncomendaMin}
                        onChange={(e) => setEdEncomendaMin(e.target.value)}
                      />
                    </label>
                    <label>
                      {t('prod.volumeMax')}
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="Ex: 20"
                        value={edEncomendaMax}
                        onChange={(e) => setEdEncomendaMax(e.target.value)}
                      />
                    </label>
                  </div>
                  <label>
                    {t('prod.visivelPara')}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.4rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 'normal' }}>
                        <input
                          type="checkbox"
                          checked={edVisivelNegocio}
                          onChange={(e) => setEdVisivelNegocio(e.target.checked)}
                        />
                        {t('prod.negocios')}
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 'normal' }}>
                        <input
                          type="checkbox"
                          checked={edVisivelConsumidor}
                          onChange={(e) => setEdVisivelConsumidor(e.target.checked)}
                        />
                        {t('prod.consumidores')}
                      </label>
                    </div>
                  </label>
                  <label>
                    {t('prod.frequenciaEsperada')}
                    <select value={edFrequenciaEncomenda} onChange={(e) => setEdFrequenciaEncomenda(e.target.value)}>
                      <option value="">{t('prod.naoEspecificada')}</option>
                      <option value="pontual">{t('prod.pontual')}</option>
                      <option value="semanal">{t('prod.semanal')}</option>
                      <option value="quinzenal">{t('prod.quinzenal')}</option>
                      <option value="mensal">{t('prod.mensal')}</option>
                      <option value="sazonal">{t('prod.sazonal')}</option>
                    </select>
                  </label>
                  <label>
                    {t('prod.categorias')}
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                      <select value={edCategoriaSelecionada} onChange={(e) => setEdCategoriaSelecionada(e.target.value)} style={{ flex: '1 1 200px' }}>
                        <option value="">{t('prod.escolherCategoria')}</option>
                        {categorias.map((cat) => (
                          <option key={cat.id} value={cat.id}>{cat.nome}</option>
                        ))}
                      </select>
                      <NovaCategoriaGenerica
                        tabela="categorias"
                        colunaValor="slug"
                        pequeno
                        onCriada={async (categoria) => {
                          const supabase = createClient()
                          const { data: listaCategorias } = await supabase.from('categorias').select('*').order('nome')
                          setCategorias(ordenarCategorias((listaCategorias as Categoria[]) || []))
                          if (categoria.id) {
                            setEdCategoriaSelecionada(categoria.id)
                          }
                        }}
                      />
                    </div>
                  </label>
                  <label>
                    {t('prod.infoEntrega')}
                    <input
                      value={edInfoEntrega}
                      onChange={(e) => setEdInfoEntrega(e.target.value)}
                    />
                  </label>
                  <label>
                    {t('prod.fotosAtuais')}
                    {edFotosExistentes.length === 0 && <p className="form-mensagem">{t('prod.semFotos')}</p>}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.4rem' }}>
                      {edFotosExistentes.map((url) => (
                        <div key={url} style={{ position: 'relative' }}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
                          <img src={url} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 4 }} />
                          <button
                            type="button"
                            onClick={() => removerFotoExistente(url)}
                            className="btn btn-secondary"
                            style={{ position: 'absolute', top: -8, right: -8, padding: '0 6px', lineHeight: '1.4rem' }}
                            title={t('prod.removerFoto')}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </label>
                  <label>
                    {t('prod.adicionarNovasFotos')}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => setEdFotosNovas(e.target.files ? Array.from(e.target.files) : [])}
                    />
                  </label>
                  <PesquisaImagensWeb
                    termoInicial={edTitulo}
                    onEscolher={(ficheiro) => setEdFotosNovas((fs) => [...fs, ficheiro])}
                  />
                  {erroEdicao && <p className="form-mensagem form-mensagem--erro">{erroEdicao}</p>}
                  <div className="form-row">
                    <button type="submit" className="btn btn-primary" disabled={aGuardarEdicao}>
                      {aGuardarEdicao ? t('prod.aGuardar') : t('prod.guardarAlteracoes')}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={cancelarEdicao} disabled={aGuardarEdicao}>
                      {t('prod.cancelar')}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {produto.fotos && produto.fotos.length > 0 && (
                      // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                      <img
                        src={produto.fotos[0]}
                        alt={produto.titulo}
                        style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 4 }}
                      />
                    )}
                    <div>
                      <strong>{produto.titulo}</strong> —{' '}
                      {produto.quantidade_disponivel != null
                        ? `${produto.quantidade_disponivel} ${produto.unidade} ${t('prod.disponiveis')}`
                        : t('prod.semLimite')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-secondary" onClick={() => iniciarEdicao(produto)}>
                      {t('prod.editar')}
                    </button>
                    <button className="btn btn-secondary" onClick={() => removerProduto(produto.id)}>
                      {t('prod.remover')}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
