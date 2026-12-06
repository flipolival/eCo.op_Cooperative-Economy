'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { enviarNotificacao } from '@/lib/notificacoes'
import type { ComentarioUtilizador } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'

export default function ComentarioCliente({
  produtorId,
  utilizadorId,
}: {
  produtorId: string
  utilizadorId: string
}) {
  const { t } = useLocale()
  const [comentario, setComentario] = useState<ComentarioUtilizador | null>(null)
  const [loading, setLoading] = useState(true)
  const [aEditar, setAEditar] = useState(false)
  const [texto, setTexto] = useState('')
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  async function carregar() {
    const supabase = createClient()
    const { data } = await supabase
      .from('comentarios_utilizador')
      .select('*')
      .eq('autor_produtor_id', produtorId)
      .eq('utilizador_id', utilizadorId)
      .maybeSingle()

    setComentario((data as unknown as ComentarioUtilizador) || null)
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produtorId, utilizadorId])

  function iniciarEdicao() {
    setTexto(comentario?.comentario || '')
    setErro('')
    setAEditar(true)
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setAGuardar(true)
    setErro('')

    const supabase = createClient()
    const { error } = await supabase.from('comentarios_utilizador').upsert(
      {
        autor_produtor_id: produtorId,
        utilizador_id: utilizadorId,
        comentario: texto,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'autor_produtor_id,utilizador_id' }
    )

    if (error) {
      setErro(error.message)
      setAGuardar(false)
      return
    }

    // Notifica o cliente apenas quando é um comentário novo (não uma edição)
    if (!comentario) {
      const { data: produtorDados } = await supabase
        .from('produtores')
        .select('nome_negocio, nome')
        .eq('id', produtorId)
        .maybeSingle()

      await enviarNotificacao({
        userId: utilizadorId,
        tipo: 'comentario_cliente',
        titulo: t('comc.notifTitulo'),
        mensagem: `${produtorDados?.nome_negocio || produtorDados?.nome || t('comc.notifUmProdutor')} ${t('comc.notifMensagem')}`,
        link: '/perfil',
      })
    }

    setAGuardar(false)
    setAEditar(false)
    await carregar()
  }

  async function eliminar() {
    const confirmar = window.confirm(t('comc.confirmarEliminar'))
    if (!confirmar) return

    const supabase = createClient()
    await supabase
      .from('comentarios_utilizador')
      .delete()
      .eq('autor_produtor_id', produtorId)
      .eq('utilizador_id', utilizadorId)

    setComentario(null)
  }

  if (loading) return null

  if (aEditar) {
    return (
      <form onSubmit={guardar} className="form" style={{ marginTop: '0.5rem' }}>
        <textarea
          rows={2}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={t('comc.placeholder')}
          required
        />
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="submit" className="btn btn-primary" disabled={aGuardar}>
            {aGuardar ? t('comc.aGuardar') : t('comc.guardar')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setAEditar(false)} disabled={aGuardar}>
            {t('comc.cancelar')}
          </button>
        </div>
        {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      </form>
    )
  }

  if (comentario) {
    return (
      <div style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
        <p style={{ margin: 0, color: 'var(--texto-suave)' }}>{t('comc.teuComentario')}</p>
        <p style={{ margin: '0.2rem 0' }}>{comentario.comentario}</p>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={iniciarEdicao}>
            {t('comc.editar')}
          </button>
          <button
            className="btn btn-secondary"
            style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }}
            onClick={eliminar}
          >
            {t('comc.eliminar')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', marginTop: '0.5rem' }} onClick={iniciarEdicao}>
      {t('comc.comentarCliente')}
    </button>
  )
}
