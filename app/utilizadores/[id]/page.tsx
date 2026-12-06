import { createClient } from '@/lib/supabase-server'
import type { Perfil } from '@/lib/supabase'
import T from '@/components/T'
import FotoUtilizadorAdmin from '@/components/FotoUtilizadorAdmin'

export const dynamic = 'force-dynamic'

async function estaAutenticado(): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return !!data.user
}

async function getPerfil(id: string): Promise<Perfil | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('perfis')
    .select('*')
    .eq('user_id', id)
    .maybeSingle()

  if (error) {
    console.error(error)
    return null
  }
  return data as unknown as Perfil
}

export default async function PerfilPublicoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  if (!(await estaAutenticado())) {
    return (
      <p>
        <T k="pubu.precisaLogin" /> <a href="/login"><T k="pubu.iniciarSessao" /></a>
      </p>
    )
  }

  const perfil = await getPerfil(id)

  if (!perfil) return <p><T k="pubu.naoEncontrado" /></p>

  return (
    <section className="form-page">
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', margin: '1.5rem 0' }}>
        {perfil.foto_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image
          <img
            src={perfil.foto_url}
            alt={perfil.nome_exibicao}
            style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: '50%' }}
          />
        ) : (
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: '50%',
              background: 'var(--creme-escuro)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2rem',
            }}
          >
            {perfil.nome_exibicao ? perfil.nome_exibicao[0].toUpperCase() : '?'}
          </div>
        )}
        <div>
          <h1 style={{ margin: 0 }}>{perfil.nome_exibicao}</h1>
          <p style={{ margin: 0, opacity: 0.7 }}>
            {perfil.tipo === 'negocio' ? <T k="pubu.negocio" /> : <T k="pubu.consumidor" />}
          </p>
          {perfil.localidade && (
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>
              <T k="pubu.localidade" />: {perfil.localidade}
            </p>
          )}
          {perfil.website && (
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>
              <T k="pubu.website" />: <a href={perfil.website.startsWith('http') ? perfil.website : `https://${perfil.website}`} target="_blank" rel="noopener noreferrer">{perfil.website}</a>
            </p>
          )}
          {perfil.cooperativa_nome && perfil.cooperativa_confirmada && (
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.85rem', color: 'var(--verde-oliva)', fontWeight: 600 }}>
              🤝 <T k="coop.badgeMembro" /> {perfil.cooperativa_nome}
            </p>
          )}
        </div>
      </div>

      <a href={`/mensagens/${id}`} className="btn btn-secondary"><T k="pubu.enviarMensagem" /></a>

      <FotoUtilizadorAdmin userId={id} temFoto={!!perfil.foto_url} />
    </section>
  )
}
