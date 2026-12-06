import type { Metadata } from 'next'
import { cache } from 'react'
import { createClient } from '@/lib/supabase-server'
import { metadadosDePartilha, resumir } from '@/lib/metadados'
import type { Produto } from '@/lib/supabase'
import FormularioEncomenda from '@/components/FormularioEncomenda'
import GaleriaFotosProduto from '@/components/GaleriaFotosProduto'
import T from '@/components/T'
import BotaoPartilhar from '@/components/BotaoPartilhar'
import { getCooperativaConfirmada } from '@/lib/cooperativa'
import { achatarCategorias } from '@/lib/relacoes'
import FotosAnuncioAdmin from '@/components/FotosAnuncioAdmin'

export const dynamic = 'force-dynamic'

const UNIDADE_ABREVIADA: Record<string, string> = {
  kg: 'kg',
  litro: 'L',
  unidade: ' un.',
  hora: 'h',
}

async function lerProduto(id: string): Promise<Produto | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('produtos')
    .select('*, produtores(*), produto_categorias(categorias(*))')
    .eq('id', id)
    .single()

  if (error) {
    console.error(error)
    return null
  }
  const produto = data as unknown as Produto
  return {
    ...produto,
    categorias: achatarCategorias(produto.produto_categorias),
  }
}

// Dedupe: a página e o generateMetadata pedem o mesmo produto no mesmo pedido.
const getProduto = cache(lerProduto)

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const produto = await getProduto(id)
  if (!produto) return { title: 'Produto não encontrado', robots: { index: false } }

  const preco = produto.eh_doacao
    ? 'Oferta'
    : produto.preco
    ? `${produto.preco.toFixed(2)}${produto.aceita_boletos && !produto.aceita_dinheiro ? 'β' : '€'} / ${produto.unidade}`
    : 'Preço a combinar'
  const produtor = produto.produtores?.nome_negocio || produto.produtores?.nome
  const descricao = resumir(
    [preco, produtor ? `por ${produtor}` : null, resumir(produto.descricao, 140)].filter(Boolean).join(' · ')
  )

  return {
    ...metadadosDePartilha({
      titulo: produto.titulo,
      descricao,
      imagem: produto.fotos?.[0],
      caminho: `/produtos/${id}`,
    }),
    // Um produto desativado deixa de interessar aos motores de busca.
    ...(produto.ativo === false ? { robots: { index: false } } : {}),
  }
}

async function estaAutenticado(): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return !!data.user
}

async function getVendedor(userId: string | null | undefined) {
  if (!userId) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('perfis')
    .select('user_id, nome_exibicao, foto_url, localidade')
    .eq('user_id', userId)
    .maybeSingle()
  return data
}

export default async function ProdutoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const produto = await getProduto(id)

  if (!produto) {
    return <p>Produto não encontrado.</p>
  }

  const produtor = produto.produtores
  const cooperativa = await getCooperativaConfirmada(produtor?.user_id)
  const autenticado = await estaAutenticado()
  const vendedor = produto.segunda_mao ? await getVendedor(produto.user_id) : null

  return (
    <section className="produto-detalhe">
      <div className="produto-detalhe-imagem">
        <GaleriaFotosProduto fotos={produto.fotos || []} titulo={produto.titulo} />

        {produto.segunda_mao ? (
          autenticado ? (
            <a className="btn btn-primary" href={`/mensagens/${produto.user_id}`} style={{ display: 'block', textAlign: 'center' }}>
              <T k="segmao.enviarMensagem" />
            </a>
          ) : (
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
              <a href="/login"><T k="pubp.iniciarSessaoContactarProdutor" /></a>
            </p>
          )
        ) : (
          <FormularioEncomenda
            produtoId={produto.id}
            produtorId={produtor?.id || ''}
            donoUserId={produtor?.user_id}
            unidade={produto.unidade}
            quantidadeDisponivel={produto.quantidade_disponivel}
            aceitaDinheiro={produto.aceita_dinheiro}
            aceitaBoletos={produto.aceita_boletos}
            ehDoacao={produto.eh_doacao}
            preco={produto.preco}
          />
        )}
      </div>

      <div className="produto-detalhe-info">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <h1>{produto.titulo}</h1>
          <div style={{ marginTop: '2.75rem' }}>
            <BotaoPartilhar titulo={produto.titulo} />
          </div>
        </div>
        {produto.categorias && produto.categorias.length > 0 && (
          <div className="forum-categorias" style={{ margin: '0.5rem 0' }}>
            {produto.categorias.map((cat) => (
              <span key={cat.id} className="forum-categoria-badge">{cat.nome}</span>
            ))}
          </div>
        )}
        <p className="produto-preco">
          {produto.eh_doacao
            ? <T k="produtos.oferta" />
            : produto.preco
            ? produto.aceita_dinheiro && produto.aceita_boletos
              ? `${produto.preco.toFixed(2)}€ ou ${produto.preco.toFixed(2)}β / ${produto.unidade}`
              : produto.aceita_boletos
              ? `${produto.preco.toFixed(2)}β / ${produto.unidade}`
              : `${produto.preco.toFixed(2)}€ / ${produto.unidade}`
            : <T k="produtos.precoCombinar" />}
        </p>
        {produto.quantidade_disponivel != null && (
          <p className="produto-quantidade">
            <T k="produtos.quantidadeDisponivel" />: {produto.quantidade_disponivel} {produto.unidade}
          </p>
        )}
        {(produto.encomenda_min_kg != null || produto.encomenda_max_kg != null) && (
          <p className="produto-quantidade">
            Volume de encomenda:
            <br />
            {produto.encomenda_min_kg != null ? `mínimo ${produto.encomenda_min_kg}${UNIDADE_ABREVIADA[produto.encomenda_unidade || 'kg']}` : ''}
            {produto.encomenda_min_kg != null && produto.encomenda_max_kg != null ? ' · ' : ''}
            {produto.encomenda_max_kg != null ? `máximo ${produto.encomenda_max_kg}${UNIDADE_ABREVIADA[produto.encomenda_unidade || 'kg']}` : ''}
          </p>
        )}
        {produto.frequencia_encomenda && (
          <p className="produto-quantidade">
            Frequência esperada: {
              { pontual: 'Pontual', semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal', sazonal: 'Sazonal' }[produto.frequencia_encomenda]
              || produto.frequencia_encomenda
            }
          </p>
        )}

        <h2><T k="produtos.descricao" /></h2>
        <p>{produto.descricao}</p>

        <h2><T k="produtos.entregaRecolha" /></h2>
        <p>{produto.info_entrega || <T k="produtos.entregaCombinar" />}</p>

        {produto.segunda_mao ? (
          <div className="produtor-box">
            <h2><T k="segmao.vendidoPor" /></h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {vendedor?.foto_url && (
                // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                <img
                  src={vendedor.foto_url}
                  alt={vendedor.nome_exibicao || ''}
                  style={{ width: '3.5rem', height: '3.5rem', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
              )}
              <p style={{ margin: 0 }}>
                <strong>
                  {autenticado && vendedor ? (
                    <a href={`/utilizadores/${vendedor.user_id}`}>{vendedor.nome_exibicao}</a>
                  ) : (
                    vendedor?.nome_exibicao
                  )}
                </strong>
              </p>
            </div>
            {vendedor?.localidade && <p>{vendedor.localidade}</p>}
            {!autenticado && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                <a href="/login"><T k="pubp.iniciarSessaoContactarProdutor" /></a>
              </p>
            )}
          </div>
        ) : (
          <div className="produtor-box">
            <h2><T k="produtos.produtor" /></h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {produtor?.foto_url && (
                // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                <img
                  src={produtor.foto_url}
                  alt={produtor?.nome_negocio || produtor?.nome || ''}
                  style={{ width: '3.5rem', height: '3.5rem', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
              )}
              <p style={{ margin: 0 }}>
                <strong>
                  {produtor?.id ? (
                    <a href={`/produtores/${produtor.id}`}>{produtor?.nome_negocio || produtor?.nome}</a>
                  ) : (
                    produtor?.nome_negocio || produtor?.nome
                  )}
                </strong>
              </p>
            </div>
            <p>{produtor?.localidade}</p>
            {cooperativa && (
              <p style={{ fontSize: '0.85rem' }}>
                <a href={`/produtos/cooperativa/${encodeURIComponent(cooperativa)}`} style={{ color: 'var(--verde-oliva)' }}>
                  <T k="coop.rotulo" />: {cooperativa}
                </a>
              </p>
            )}
            {autenticado ? (
              <>
                {produtor?.id && (
                  <a className="btn btn-secondary" href={`/produtores/${produtor.id}`}>
                    <T k="produtos.verPerfil" />
                  </a>
                )}
                {produtor?.telefone && (
                  <a className="btn btn-primary" href={`tel:${produtor.telefone}`}>
                    <T k="produtos.ligar" />: {produtor.telefone}
                  </a>
                )}
              </>
            ) : (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--texto-suave)' }}>
                <a href="/login"><T k="pubp.iniciarSessaoContactarProdutor" /></a>
              </p>
            )}
          </div>
        )}

        <p className="aviso-legal">
          O pagamento e a entrega são combinados diretamente entre o produtor e o
          consumidor. A plataforma não intervém nem se responsabiliza pela transação.
        </p>
        <FotosAnuncioAdmin tabela="produtos" id={produto.id} titulo={produto.titulo} fotos={produto.fotos || []} />
      </div>
    </section>
  )
}
