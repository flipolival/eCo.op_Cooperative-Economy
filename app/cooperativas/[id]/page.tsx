import type { Metadata } from 'next'
import { cache } from 'react'
import { createClient } from '@/lib/supabase'
import { metadadosDePartilha, resumir } from '@/lib/metadados'
import { createClient as createClientServer } from '@/lib/supabase-server'
import T from '@/components/T'
import { hrefDoSite } from '@/lib/urlSite'
import BotaoConvidarMembro from '@/components/BotaoConvidarMembro'

export const dynamic = 'force-dynamic'

type Cooperativa = {
  id: string
  nome: string
  descricao: string | null
  localidade: string | null
  email_publico: string | null
  site: string | null
  telefone: string | null
  foto_url: string | null
  ramos: string[] | null
  ponto: { lat: number; lng: number } | null
}

async function lerCooperativa(id: string): Promise<Cooperativa | null> {
  const supabase = createClient()
  const { data } = await supabase
    .from('cooperativas')
    .select('id, nome, descricao, localidade, email_publico, site, telefone, foto_url, ramos, ponto')
    .eq('id', id)
    .maybeSingle()
  return data as Cooperativa | null
}

// Dedupe: a página e o generateMetadata pedem a mesma cooperativa no mesmo pedido.
const getCooperativa = cache(lerCooperativa)

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const cooperativa = await getCooperativa(id)
  if (!cooperativa) return { title: 'Cooperativa não encontrada', robots: { index: false } }

  const descricao = resumir([cooperativa.localidade, resumir(cooperativa.descricao, 160)].filter(Boolean).join(' · '))
  return metadadosDePartilha({
    titulo: cooperativa.nome,
    descricao,
    imagem: cooperativa.foto_url,
    caminho: `/cooperativas/${id}`,
  })
}

type Estado = { userId: string | null; membroDaqui: boolean; membroDeAlguma: boolean }

async function estadoDeMembro(cooperativaId: string): Promise<Estado> {
  const supabase = await createClientServer()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { userId: null, membroDaqui: false, membroDeAlguma: false }

  const { data } = await supabase
    .from('cooperativa_membros')
    .select('cooperativa_id')
    .eq('user_id', user.id)

  const ids = (data || []).map((l: { cooperativa_id: string }) => l.cooperativa_id)
  return { userId: user.id, membroDaqui: ids.includes(cooperativaId), membroDeAlguma: ids.length > 0 }
}

type Membro = { user_id: string; nome_exibicao: string; foto_url: string | null }

async function listarMembros(cooperativaId: string): Promise<Membro[]> {
  const supabase = await createClientServer()
  const { data: linhas } = await supabase
    .from('cooperativa_membros')
    .select('user_id, criado_em')
    .eq('cooperativa_id', cooperativaId)
    .order('criado_em', { ascending: true })

  const ids = (linhas || []).map((l: { user_id: string }) => l.user_id)
  if (ids.length === 0) return []

  const { data: perfis } = await supabase
    .from('perfis')
    .select('user_id, nome_exibicao, foto_url')
    .in('user_id', ids)
  const mapa = new Map((perfis || []).map((p: { user_id: string; nome_exibicao: string | null; foto_url: string | null }) => [p.user_id, p]))

  return ids.map((uid: string) => ({
    user_id: uid,
    nome_exibicao: mapa.get(uid)?.nome_exibicao || 'Utilizador',
    foto_url: mapa.get(uid)?.foto_url || null,
  }))
}

const botaoGrelha: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  width: '100%',
  minHeight: '3rem',
  boxSizing: 'border-box',
  margin: 0,
}

export default async function CooperativaPublicaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const cooperativa = await getCooperativa(id)

  if (!cooperativa) return <p><T k="pubcoop.naoEncontrada" /></p>

  const { userId, membroDaqui, membroDeAlguma } = await estadoDeMembro(id)
  const podeEditar = membroDaqui

  // A lista de membros é mostrada a membros confirmados de qualquer cooperativa,
  // para poderem contactar os membros de outras cooperativas.
  const verMembros = membroDeAlguma
  const membros = verMembros ? await listarMembros(id) : []

  return (
    <section className="form-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', minWidth: 0, flex: '1 1 14rem' }}>
          {cooperativa.foto_url && (
            // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
            <img
              src={cooperativa.foto_url}
              alt=""
              style={{ width: 72, height: 72, flexShrink: 0, objectFit: 'contain', background: '#fff', borderRadius: 12 }}
            />
          )}
          <h1 style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{cooperativa.nome}</h1>
        </div>
      </div>

      {cooperativa.descricao && <p style={{ whiteSpace: 'pre-wrap' }}>{cooperativa.descricao}</p>}

      {cooperativa.ramos && cooperativa.ramos.length > 0 && (
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', margin: '0.5rem 0' }}>
          {cooperativa.ramos.map((ramo) => (
            <span key={ramo} style={{ background: 'var(--creme-escuro)', borderRadius: 999, padding: '0.15rem 0.7rem', fontSize: '0.85rem' }}>
              <T k={`ramo.${ramo}`} />
            </span>
          ))}
        </p>
      )}

      {(cooperativa.localidade || cooperativa.email_publico || cooperativa.telefone || cooperativa.site) && (
        <>
          <h2 style={{ marginTop: '1.5rem' }}><T k="coop.infoTitulo" /></h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0 1rem' }}>
            {cooperativa.email_publico && (
              <li>✉️ <strong><T k="coop.labelEmail" />:</strong> <a href={`mailto:${cooperativa.email_publico}`}>{cooperativa.email_publico}</a></li>
            )}
            {cooperativa.telefone && (
              <li>📞 <strong><T k="coop.labelContacto" />:</strong> <a href={`tel:${cooperativa.telefone}`}>{cooperativa.telefone}</a></li>
            )}
            {cooperativa.localidade && (
              <li>
                📍 <strong><T k="coop.labelLocalizacao" />:</strong> {cooperativa.localidade}
                {cooperativa.ponto && Number.isFinite(cooperativa.ponto.lat) && Number.isFinite(cooperativa.ponto.lng) && (
                  <>
                    {' '}
                    (<a
                      href={`https://www.openstreetmap.org/?mlat=${cooperativa.ponto.lat}&mlon=${cooperativa.ponto.lng}#map=15/${cooperativa.ponto.lat}/${cooperativa.ponto.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    ><T k="coop.verNoMapa" /></a>)
                  </>
                )}
              </li>
            )}
            {cooperativa.site && (
              <li>🔗 <strong><T k="coop.labelSite" />:</strong> {hrefDoSite(cooperativa.site) ? <a href={hrefDoSite(cooperativa.site)!} target="_blank" rel="noopener noreferrer">{cooperativa.site}</a> : cooperativa.site}</li>
            )}
          </ul>
        </>
      )}

      {/* Botões em grelha de 2 colunas: todos com a mesma largura e altura. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem', marginTop: '0.5rem' }}>
        <a href={`/produtos/cooperativa/${encodeURIComponent(cooperativa.nome)}`} className="btn btn-primary" style={botaoGrelha}>
          <T k="coop.verProdutos" />
        </a>

        {podeEditar && (
          <>
            <a
              href={`/cooperativas/${id}/economia`}
              className="btn btn-secondary"
              style={{ ...botaoGrelha, background: '#fff', borderColor: 'var(--verde-oliva)', color: 'var(--verde-oliva)' }}
            >
              <T k="coopeco.botao" />
            </a>
            <BotaoConvidarMembro caminho={`/perfil/cooperativa/entrar?cooperativa=${id}`} />
            <a
              href={`/perfil/cooperativa/mensagens?cooperativa=${id}`}
              className="btn btn-primary"
              style={{ ...botaoGrelha, background: 'var(--verde-oliva)', borderColor: 'var(--verde-oliva)' }}
            >
              <T k="coopmsg.falarComCooperativa" />
            </a>
            <a
              href={`/perfil/cooperativa/produtores?cooperativa=${id}`}
              className="btn btn-secondary"
              style={{ ...botaoGrelha, background: '#fff', borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
            >
              <T k="coop.botaoMensalidade" />
            </a>
            <a
              href={`/cooperativas/${id}/editar`}
              className="btn btn-secondary"
              style={{ ...botaoGrelha, background: '#fff', borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
            >
              <T k="coop.botaoEditar" />
            </a>
          </>
        )}
      </div>

      {verMembros && (
        <>
          <h2 style={{ marginTop: '2rem' }}>
            <T k="coop.membrosTitulo" /> ({membros.length})
          </h2>
          {membros.length === 0 ? (
            <p className="empty-state"><T k="coop.semMembros" /></p>
          ) : (
            <ul className="forum-lista-respostas">
              {membros.map((m) => (
                <li key={m.user_id} className="forum-resposta" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {m.foto_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
                    <img src={m.foto_url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '50%' }} />
                  ) : (
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        background: 'var(--creme-escuro)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {m.nome_exibicao[0].toUpperCase()}
                    </div>
                  )}
                  <a href={`/utilizadores/${m.user_id}`}>{m.nome_exibicao}</a>
                  {m.user_id !== userId && (
                    <a href={`/mensagens/${m.user_id}`} className="btn btn-secondary btn-mini" style={{ marginLeft: 'auto' }}>
                      <T k="coop.contactarMembro" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
