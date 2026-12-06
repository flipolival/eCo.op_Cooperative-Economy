'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import type { Categoria, Comunidade } from '@/lib/supabase'
import { enviarFotosPublicacao } from '@/lib/fotoPublicacao'
import { enviarNotificacaoNovidade } from '@/lib/notificacoes'
import { listarMinhasComunidades } from '@/lib/comunidades'
import { ordenarCategorias, filtrarCategoriasPorTipo, type TipoProduto } from '@/lib/categorias'
import GestorFotosPublicacao from '@/components/GestorFotosPublicacao'
import NovaCategoriaGenerica from '@/components/NovaCategoriaGenerica'
import { useLocale } from '@/lib/i18n'
import { useRouter } from 'next/navigation'

export default function NovoProdutoPage() {
  const router = useRouter()
  const { t } = useLocale()
  const [userId, setUserId] = useState<string | null>(null)
  const [produtorId, setProdutorId] = useState<string | null>(null)
  const [minhaCooperativa, setMinhaCooperativa] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tipoPublicacao, setTipoPublicacao] = useState<TipoProduto>('produtos')
  const [todasCategorias, setTodasCategorias] = useState<Categoria[]>([])
  const [comunidades, setComunidades] = useState<Comunidade[]>([])

  const [titulo, setTitulo] = useState('')
  const [preco, setPreco] = useState('')
  const [aceitaDinheiro, setAceitaDinheiro] = useState(true)
  const [aceitaBoletos, setAceitaBoletos] = useState(false)
  const [ehDoacao, setEhDoacao] = useState(false)
  const [unidade, setUnidade] = useState('unidade')
  const [quantidade, setQuantidade] = useState('')
  const [infoEntrega, setInfoEntrega] = useState('')
  const [encomendaMin, setEncomendaMin] = useState('')
  const [encomendaMax, setEncomendaMax] = useState('')
  const [visivelConsumidor, setVisivelConsumidor] = useState(true)
  const [visivelNegocio, setVisivelNegocio] = useState(true)
  const [todoOMundo, setTodoOMundo] = useState(true)
  const [apenasCooperativa, setApenasCooperativa] = useState(false)
  const [comunidadesSelecionadas, setComunidadesSelecionadas] = useState<string[]>([])
  const [frequenciaEncomenda, setFrequenciaEncomenda] = useState('')
  const [descricao, setDescricao] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [categoriaSelecionada, setCategoriaSelecionada] = useState<string>('')
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState('')

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      router.push('/login')
      return
    }
    setUserId(userData.user.id)

    const { data: produtor } = await supabase
      .from('produtores')
      .select('id')
      .eq('user_id', userData.user.id)
      .maybeSingle()
    setProdutorId(produtor?.id || null)

    const { data: perfil } = await supabase
      .from('perfis')
      .select('cooperativa_nome, cooperativa_confirmada')
      .eq('user_id', userData.user.id)
      .maybeSingle()
    if (perfil?.cooperativa_nome && perfil?.cooperativa_confirmada) {
      setMinhaCooperativa(perfil.cooperativa_nome)
    }

    setComunidades(await listarMinhasComunidades(supabase, userData.user.id))

    const { data: listaCategorias } = await supabase.from('categorias').select('*').order('nome')
    const categoriasOrdenadas = ordenarCategorias((listaCategorias as Categoria[]) || [])
    setTodasCategorias(categoriasOrdenadas)

    const tipoInicial: TipoProduto = produtor ? 'produtos' : 'segunda-mao'
    setTipoPublicacao(tipoInicial)

    setLoading(false)
  }

  const categoriasExibidas = filtrarCategoriasPorTipo(todasCategorias, tipoPublicacao)

  // Um produtor pode publicar como produtor (produto ou serviço) ou, na aba
  // "2ª mão", como pessoa singular — tal como um consumidor.
  const publicarComoProdutor = !!produtorId && tipoPublicacao !== 'segunda-mao'

  function mudarTipoPublicacao(tipo: TipoProduto) {
    setTipoPublicacao(tipo)
    setCategoriaSelecionada('')
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // "Todo o mundo" e as restantes opções de visibilidade anulam-se
  // mutuamente: marcar "todo o mundo" implica que toda a gente
  // consegue ver, por isso desliga logo consumidores/negócios
  // restritos, cooperativa e comunidades; e marcar qualquer uma
  // dessas desliga sempre "todo o mundo".
  function alternarTodoOMundo(marcado: boolean) {
    setTodoOMundo(marcado)
    if (marcado) {
      setVisivelConsumidor(true)
      setVisivelNegocio(true)
      setApenasCooperativa(false)
      setComunidadesSelecionadas([])
    }
  }

  function alternarVisivelConsumidor(marcado: boolean) {
    setVisivelConsumidor(marcado)
    setTodoOMundo(false)
  }

  function alternarVisivelNegocio(marcado: boolean) {
    setVisivelNegocio(marcado)
    setTodoOMundo(false)
  }

  function alternarApenasCooperativa(marcado: boolean) {
    setApenasCooperativa(marcado)
    if (marcado) setTodoOMundo(false)
  }

  function alternarComunidade(comunidadeId: string, marcado: boolean) {
    if (marcado) {
      setComunidadesSelecionadas((atuais) => [...atuais, comunidadeId])
      setTodoOMundo(false)
    } else {
      setComunidadesSelecionadas((atuais) => atuais.filter((id) => id !== comunidadeId))
    }
  }

  async function publicar(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) return

    if (!visivelConsumidor && !visivelNegocio) {
      setErro(t('prod.erroVisivelPara'))
      return
    }

    if (!categoriaSelecionada) {
      setErro(t('prod.erroCategoria'))
      return
    }

    setAEnviar(true)
    setErro('')
    const supabase = createClient()

    let urlsFotos: string[] = []
    if (fotos.length > 0) {
      if (publicarComoProdutor) {
        for (const ficheiro of fotos) {
          const extensao = ficheiro.name.split('.').pop()
          const nomeFicheiro = `${produtorId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extensao}`

          const { error: erroUploadFoto } = await supabase.storage
            .from('produtos-fotos')
            .upload(nomeFicheiro, ficheiro)

          if (erroUploadFoto) {
            setErro(t('erro.fotos') + ' ' + erroUploadFoto.message)
            setAEnviar(false)
            return
          }

          const { data: urlPublica } = supabase.storage
            .from('produtos-fotos')
            .getPublicUrl(nomeFicheiro)

          urlsFotos.push(urlPublica.publicUrl)
        }
      } else {
        const resultado = await enviarFotosPublicacao(fotos, userId)
        if ('erro' in resultado) {
          setErro(resultado.erro)
          setAEnviar(false)
          return
        }
        urlsFotos = resultado.urls
      }
    }

    const { data, error } = await supabase
      .from('produtos')
      .insert({
        produtor_id: publicarComoProdutor ? produtorId : null,
        user_id: publicarComoProdutor ? null : userId,
        segunda_mao: !publicarComoProdutor,
        titulo,
        preco: ehDoacao ? null : preco ? parseFloat(preco) : null,
        meio_troca: ehDoacao ? 'oferta' : aceitaBoletos && !aceitaDinheiro ? 'boletos' : 'dinheiro',
        preco_boletos: ehDoacao ? null : aceitaBoletos && preco ? parseFloat(preco) : null,
        aceita_dinheiro: ehDoacao ? false : aceitaDinheiro,
        aceita_boletos: ehDoacao ? false : aceitaBoletos,
        eh_doacao: ehDoacao,
        unidade,
        quantidade_disponivel: quantidade ? parseFloat(quantidade) : null,
        info_entrega: infoEntrega || null,
        encomenda_min_kg: encomendaMin ? parseFloat(encomendaMin) : null,
        encomenda_max_kg: encomendaMax ? parseFloat(encomendaMax) : null,
        encomenda_unidade: unidade,
        visivel_consumidor: visivelConsumidor,
        visivel_negocio: visivelNegocio,
        visivel_apenas_cooperativa: apenasCooperativa,
        partilha_mundo: todoOMundo,
        partilha_comunidades: todoOMundo ? [] : comunidadesSelecionadas,
        frequencia_encomenda: publicarComoProdutor ? (frequenciaEncomenda || null) : null,
        descricao,
        fotos: urlsFotos,
        categoria_id: categoriaSelecionada || null,
      })
      .select()
      .single()

    if (error || !data) {
      setErro(t('prod.erroGuardarProduto') + (error?.message || ''))
      setAEnviar(false)
      return
    }

    if (categoriaSelecionada) {
      await supabase.from('produto_categorias').insert({ produto_id: data.id, categoria_id: categoriaSelecionada })
    }

    await enviarNotificacaoNovidade({
      categoria: 'novos_produtos',
      excluirUserId: userId,
      tipo: 'novo_produto_mercado',
      titulo: t('segmao.notifTitulo'),
      mensagem: `"${data.titulo}" ${t('segmao.notifMensagem')}`,
      link: `/produtos/${data.id}`,
    })

    if (publicarComoProdutor) {
      router.push('/produtor/dashboard')
      return
    }

    // Artigo pessoal em 2ª mão: um produtor vê-o listado junto com os
    // seus produtos/serviços, um consumidor no seu painel de encomendas.
    window.location.href = produtorId ? '/produtor/produtos' : '/minhas-encomendas'
  }

  if (loading) return <p>{t('segmao.aCarregar')}</p>

  return (
    <section className="form-page">
      <h1>
        {tipoPublicacao !== 'segunda-mao' ? (
          t('novop.titulo')
        ) : (
          <>
            {t('novop.tituloSegundaMaoLinha1')}
            <br />
            {t('novop.tituloSegundaMaoLinha2')}
          </>
        )}
      </h1>

      <div style={{ display: 'flex', gap: '1.5rem', borderBottom: '2px solid var(--borda)', marginBottom: '1rem' }}>
        {(['produtos', 'servicos', 'segunda-mao'] as const).map((tipo) => {
          const ativo = tipoPublicacao === tipo
          return (
            <button
              key={tipo}
              type="button"
              onClick={() => mudarTipoPublicacao(tipo)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '0.5rem 0.1rem',
                fontWeight: 600,
                fontSize: '1rem',
                color: ativo ? 'var(--verde-oliva)' : 'var(--texto-suave)',
                borderBottom: ativo ? '2px solid var(--verde-oliva)' : '2px solid transparent',
                marginBottom: '-2px',
              }}
            >
              {tipo === 'produtos' ? t('produtos.abaProdutos') : tipo === 'servicos' ? t('produtos.abaServicos') : t('produtos.abaSegundaMao')}
            </button>
          )
        })}
      </div>

      {tipoPublicacao !== 'segunda-mao' && !produtorId ? (
        <p>
          {t('novop.subtituloConsumidor')}
          <a href="/produtor/registo">{t('novop.linkRegistoProdutor')}</a>.
        </p>
      ) : (
        <>
          <p>
            {tipoPublicacao !== 'segunda-mao' ? (
              t('novop.subtitulo')
            ) : !produtorId ? (
              <>
                {t('novop.subtituloSegundaMaoConsumidor')}
                <a href="/produtor/registo">{t('novop.linkRegistoProdutor')}</a>.
              </>
            ) : (
              t('novop.subtituloSegundaMao')
            )}
          </p>

          <form onSubmit={publicar} className="form">
        <label>
          {t('prod.tituloProduto')}
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
        </label>
        <label>
          {t('prod.descricao')}
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </label>
        <div className="form-row">
          <label>
            {t('prod.formasPagamento')}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.4rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
                <input
                  type="checkbox"
                  checked={aceitaDinheiro}
                  onChange={(e) => {
                    setAceitaDinheiro(e.target.checked)
                    if (e.target.checked) setEhDoacao(false)
                  }}
                />
                {t('prod.dinheiro')}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal' }}>
                <input
                  type="checkbox"
                  checked={aceitaBoletos}
                  onChange={(e) => {
                    setAceitaBoletos(e.target.checked)
                    if (e.target.checked) setEhDoacao(false)
                  }}
                />
                {t('prod.boletosTaxa')}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexDirection: 'row', fontWeight: 'normal', flexBasis: '100%' }}>
                <input
                  type="checkbox"
                  checked={ehDoacao}
                  onChange={(e) => {
                    setEhDoacao(e.target.checked)
                    if (e.target.checked) {
                      setAceitaDinheiro(false)
                      setAceitaBoletos(false)
                    } else {
                      setAceitaDinheiro(true)
                    }
                  }}
                />
                {t('prod.ehDoacao')}
              </label>
            </div>
          </label>
        </div>
        {!ehDoacao && (
          <div className="form-row">
            <label>
              {t('prod.preco')}
              <input type="number" step="0.01" value={preco} onChange={(e) => setPreco(e.target.value)} />
            </label>
          </div>
        )}
        <div className="form-row">
          <label>
            {t('prod.quantidadeDisponivel')}
            <input type="number" step="0.01" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            <small style={{ color: 'var(--texto-suave)' }}>{t('prod.ajudaQuantidade')}</small>
          </label>
          <label>
            {t('prod.unidade')}
            <select value={unidade} onChange={(e) => setUnidade(e.target.value)}>
              <option value="kg">{t('prod.unidadeKg')}</option>
              <option value="g">{t('prod.unidadeG')}</option>
              <option value="unidade">{t('prod.unidadeUnidade')}</option>
              <option value="litro">{t('prod.unidadeLitro')}</option>
              <option value="duzia">{t('prod.unidadeDuzia')}</option>
              <option value="caixa">{t('prod.unidadeCaixa')}</option>
              <option value="hora">{t('prod.unidadeHora')}</option>
              <option value="minutos">{t('prod.unidadeMinutos')}</option>
            </select>
          </label>
        </div>
        {publicarComoProdutor && (
          <div className="form-row">
            <label>
              {t('prod.volumeMin')}
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="Ex: 1"
                value={encomendaMin}
                onChange={(e) => setEncomendaMin(e.target.value)}
              />
            </label>
            <label>
              {t('prod.volumeMax')}
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="Ex: 20"
                value={encomendaMax}
                onChange={(e) => setEncomendaMax(e.target.value)}
              />
            </label>
          </div>
        )}
        <label>
          {t('prod.visivelPara')}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.4rem' }}>
            <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.35rem', fontWeight: 'normal' }}>
              <input
                type="checkbox"
                checked={todoOMundo}
                onChange={(e) => alternarTodoOMundo(e.target.checked)}
              />
              🌐 {t('prod.todoOMundo')}
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.35rem', fontWeight: 'normal' }}>
                <input
                  type="checkbox"
                  checked={visivelNegocio}
                  onChange={(e) => alternarVisivelNegocio(e.target.checked)}
                />
                {t('prod.negocios')}
              </label>
              <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.35rem', fontWeight: 'normal' }}>
                <input
                  type="checkbox"
                  checked={visivelConsumidor}
                  onChange={(e) => alternarVisivelConsumidor(e.target.checked)}
                />
                {t('prod.consumidores')}
              </label>
            </div>
          </div>
        </label>
        {(minhaCooperativa || comunidades.length > 0) && (
          <label>
            {t('prod.visivelApenas')}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.4rem' }}>
              {minhaCooperativa && (
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', flexDirection: 'row', fontWeight: 'normal' }}>
                  <input
                    type="checkbox"
                    checked={apenasCooperativa}
                    onChange={(e) => alternarApenasCooperativa(e.target.checked)}
                    style={{ width: 'auto', marginTop: '0.2rem' }}
                  />
                  <span>
                    {t('coop.apenasCooperativa')}
                    <br />
                    <small style={{ color: 'var(--texto-suave)' }}>
                      {t('coop.apenasCooperativaDesc')} {minhaCooperativa} {t('coop.apenasCooperativaDesc2')}
                    </small>
                  </span>
                </label>
              )}
              {comunidades.length > 0 && (
                <div>
                  <span style={{ fontWeight: 'normal' }}>{t('prod.comunidades')}</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.3rem' }}>
                    {comunidades.map((c) => (
                      <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 'normal' }}>
                        <input
                          type="checkbox"
                          checked={comunidadesSelecionadas.includes(c.id)}
                          onChange={(e) => alternarComunidade(c.id, e.target.checked)}
                        />
                        {c.nome}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </label>
        )}
        {publicarComoProdutor && (
          <label>
            {t('prod.frequenciaEsperada')}
            <select value={frequenciaEncomenda} onChange={(e) => setFrequenciaEncomenda(e.target.value)}>
              <option value="">{t('prod.naoEspecificada')}</option>
              <option value="pontual">{t('prod.pontual')}</option>
              <option value="semanal">{t('prod.semanal')}</option>
              <option value="quinzenal">{t('prod.quinzenal')}</option>
              <option value="mensal">{t('prod.mensal')}</option>
              <option value="sazonal">{t('prod.sazonal')}</option>
            </select>
          </label>
        )}
        <label>
          {t('prod.categorias')}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
            <select value={categoriaSelecionada} onChange={(e) => setCategoriaSelecionada(e.target.value)} style={{ flex: '1 1 200px' }}>
              <option value="">{t('prod.escolherCategoria')}</option>
              {categoriasExibidas.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.nome}</option>
              ))}
            </select>
            {publicarComoProdutor && (
              <NovaCategoriaGenerica
                tabela="categorias"
                colunaValor="slug"
                pequeno
                tipo={tipoPublicacao === 'servicos' ? 'servicos' : 'produtos'}
                onCriada={async (categoria) => {
                  const supabase = createClient()
                  const { data: listaCategorias } = await supabase.from('categorias').select('*').order('nome')
                  const categoriasOrdenadas = ordenarCategorias((listaCategorias as Categoria[]) || [])
                  setTodasCategorias(categoriasOrdenadas)
                  if (categoria.id) {
                    setCategoriaSelecionada(categoria.id)
                  }
                }}
              />
            )}
          </div>
          {categoriasExibidas.length === 0 && <p className="form-mensagem">{t('prod.semCategorias')}</p>}
        </label>
        <label>
          {t('prod.infoEntrega')}
          <input
            placeholder={t('ph.exRecolha')}
            value={infoEntrega}
            onChange={(e) => setInfoEntrega(e.target.value)}
          />
        </label>
        <label>
          {t('prod.fotosProduto')}
          <GestorFotosPublicacao
            fotosExistentes={[]}
            onRemoverExistente={() => {}}
            ficheirosNovos={fotos}
            onChangeFicheirosNovos={setFotos}
            pesquisaWeb
            termoPesquisa={titulo}
          />
        </label>

        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
        <button type="submit" className="btn btn-primary" disabled={aEnviar}>
          {aEnviar ? t('prod.aPublicar') : t('prod.publicarProduto')}
        </button>
          </form>
        </>
      )}
    </section>
  )
}
