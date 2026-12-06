'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import type { ComentarioProdutor, Perfil } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { formatarData } from '@/lib/formatarData'
import { indexarPorUserId } from '@/lib/relacoes'

export default function ComentariosProdutor({ produtorId }: { produtorId: string }) {
  const { t } = useLocale()
  const [comentarios, setComentarios] = useState<ComentarioProdutor[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  // Formulário de novo comentário / edição do comentário do próprio utilizador
  const [aEditar, setAEditar] = useState(false)
  const [texto, setTexto] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  async function carregar() {
    const supabase = createClient()

    const { data: userData } = await supabase.auth.getUser()
    setUserId(userData.user?.id || null)

    const { data: comentariosData, error: erroComentarios } = await supabase
      .from('comentarios_produtor')
      .select('*')
      .eq('produtor_id', produtorId)
      .order('criado_em', { ascending: false })

    if (erroComentarios) {
      console.error(erroComentarios)
      setLoading(false)
      return
    }

    // Vai buscar os perfis (nomes/fotos) dos autores separadamente,
    // já que não há uma foreign key direta entre comentarios_produtor e perfis.
    const listaComentarios = (comentariosData ?? []) as unknown as ComentarioProdutor[]
    const idsAutores = [...new Set(listaComentarios.map((c) => c.user_id))]
    let perfisPorId = new Map<string, Perfil>()
    if (idsAutores.length > 0) {
      const { data: perfis } = await supabase.from('perfis').select('*').in('user_id', idsAutores)
      perfisPorId = indexarPorUserId(perfis as unknown as Perfil[])
    }

    const completos = listaComentarios.map((c) => ({
      ...c,
      perfis: perfisPorId.get(c.user_id),
    }))

    setComentarios(completos as unknown as ComentarioProdutor[])
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produtorId])

  const meuComentario = comentarios.find((c) => c.user_id === userId)
  const outrosComentarios = comentarios.filter((c) => c.user_id !== userId)

  function iniciarEdicao() {
    setTexto(meuComentario?.comentario || '')
    setErro(null)
    setAEditar(true)
  }

  async function guardarComentario(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) {
      setErro(t('avp.precisaSessao'))
      return
    }

    setAGuardar(true)
    setErro(null)
    const supabase = createClient()

    // upsert: cria o comentário se ainda não existir, ou atualiza o já existente
    // (há uma restrição única por produtor+utilizador na base de dados)
    const { error } = await supabase.from('comentarios_produtor').upsert(
      {
        produtor_id: produtorId,
        user_id: userId,
        comentario: texto,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'produtor_id,user_id' }
    )

    if (error) {
      setErro(error.message)
      setAGuardar(false)
      return
    }

    // Notifica o produtor quando é um comentário novo (não uma edição)
    if (!meuComentario) {
      const { data: produtorDados } = await supabase
        .from('produtores')
        .select('user_id, nome_negocio, nome')
        .eq('id', produtorId)
        .maybeSingle()

      if (produtorDados && produtorDados.user_id !== userId) {
        const { data: perfilAutor } = await supabase
          .from('perfis')
          .select('nome_exibicao')
          .eq('user_id', userId)
          .maybeSingle()

        await enviarNotificacao({
          userId: produtorDados.user_id,
          tipo: 'comentario_produtor',
          titulo: t('avp.novoComentarioTitulo'),
          mensagem: `${perfilAutor?.nome_exibicao || t('avp.alguem')} ${t('avp.novoComentarioMensagem')}`,
          link: `/produtos`,
        })
      }
    }

    setAGuardar(false)
    setAEditar(false)
    await carregar()
  }

  async function eliminarComentario() {
    const confirmar = window.confirm(t('avp.confirmarEliminar'))
    if (!confirmar) return

    const supabase = createClient()
    const { error } = await supabase
      .from('comentarios_produtor')
      .delete()
      .eq('produtor_id', produtorId)
      .eq('user_id', userId as string)

    if (error) {
      setErro(error.message)
      return
    }

    await carregar()
  }

  if (loading) return <p>{t('avp.aCarregar')}</p>

  return (
    <div className="comentarios-produtor">
      <p style={{ marginBottom: '1rem' }}>
        {comentarios.length > 0
          ? `${comentarios.length} ${comentarios.length === 1 ? t('avp.comentario') : t('avp.comentarios')}`
          : t('avp.aindaSem')}
      </p>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}

      {/* O meu comentário */}
      {userId && (
        <div className="produtor-box" style={{ marginBottom: '1.5rem' }}>
          {aEditar ? (
            <form onSubmit={guardarComentario} className="form">
              <label>
                {t('avp.teuComentario')}
                <textarea
                  rows={3}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={t('avp.placeholderComentario')}
                  required
                />
              </label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="submit" className="btn btn-primary" disabled={aGuardar}>
                  {aGuardar ? t('avp.aGuardar') : t('avp.guardarComentario')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setAEditar(false)} disabled={aGuardar}>
                  {t('avp.cancelar')}
                </button>
              </div>
            </form>
          ) : meuComentario ? (
            <>
              <p style={{ margin: 0, fontWeight: 700 }}>{t('avp.teuComentario')}</p>
              <p>{meuComentario.comentario}</p>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button className="btn btn-secondary" onClick={iniciarEdicao}>{t('avp.editar')}</button>
                <button
                  className="btn btn-secondary"
                  style={{ borderColor: 'var(--cor-botao)', color: 'var(--cor-botao)' }}
                  onClick={eliminarComentario}
                >
                  {t('avp.eliminar')}
                </button>
              </div>
            </>
          ) : (
            <button className="btn btn-primary" onClick={iniciarEdicao}>
              {t('avp.comentarEsteProdutor')}
            </button>
          )}
        </div>
      )}

      {!userId && (
        <p className="form-mensagem">
          <a href="/login">{t('avp.iniciaSessao')}</a> {t('avp.paraDeixares')}
        </p>
      )}

      {/* Comentários de outras pessoas */}
      <ul className="forum-lista-respostas">
        {outrosComentarios.map((c) => (
          <li key={c.id} className="forum-resposta">
            <p className="forum-resposta-autor">
              {c.perfis?.nome_exibicao || t('avp.utilizador')} · {formatarData(c.criado_em)}
            </p>
            <p>{c.comentario}</p>
          </li>
        ))}
        {outrosComentarios.length === 0 && !meuComentario && (
          <p className="empty-state">{t('avp.aindaSemSeprimeiro')}</p>
        )}
      </ul>
    </div>
  )
}
