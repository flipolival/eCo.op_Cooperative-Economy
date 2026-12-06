'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import type { ComentarioProdutor, ComentarioUtilizador, Perfil } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'
import { formatarData } from '@/lib/formatarData'
import { useRouter } from 'next/navigation'
import { indexarPorUserId } from '@/lib/relacoes'

export default function ComentariosPage() {
  const router = useRouter()
  const { t } = useLocale()
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [tipo, setTipo] = useState('consumidor')
  const [produtorId, setProdutorId] = useState<string | null>(null)

  // Comentários recebidos (produtor: via comentarios_produtor; consumidor/negócio: via comentarios_utilizador)
  const [recebidosProdutor, setRecebidosProdutor] = useState<ComentarioProdutor[]>([])
  const [recebidosUtilizador, setRecebidosUtilizador] = useState<ComentarioUtilizador[]>([])

  // Comentários feitos por mim (produtor: sobre clientes; consumidor/negócio: sobre produtores)
  const [feitosSobreClientes, setFeitosSobreClientes] = useState<(ComentarioUtilizador & { perfilCliente?: Perfil })[]>([])
  const [feitosSobreProdutores, setFeitosSobreProdutores] = useState<ComentarioProdutor[]>([])

  const [aEditarId, setAEditarId] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  async function carregar() {
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      router.push('/login')
      return
    }
    setUserId(userData.user.id)

    const { data: perfil } = await supabase
      .from('perfis')
      .select('*')
      .eq('user_id', userData.user.id)
      .maybeSingle()

    const tipoAtual = perfil?.tipo || 'consumidor'
    setTipo(tipoAtual)

    if (tipoAtual === 'produtor') {
      const { data: produtor } = await supabase
        .from('produtores')
        .select('id')
        .eq('user_id', userData.user.id)
        .maybeSingle()

      if (produtor) {
        setProdutorId(produtor.id)

        // Recebidos: comentários de consumidores sobre este produtor
        const { data: recebidos } = await supabase
          .from('comentarios_produtor')
          .select('*')
          .eq('produtor_id', produtor.id)
          .order('criado_em', { ascending: false })
        let listaRecebidos = (recebidos as unknown as ComentarioProdutor[]) || []
        const idsAutoresRecebidos = [...new Set(listaRecebidos.map((c) => c.user_id))]
        if (idsAutoresRecebidos.length > 0) {
          const { data: perfisAutores } = await supabase.from('perfis').select('*').in('user_id', idsAutoresRecebidos)
          const mapa = indexarPorUserId(perfisAutores)
          listaRecebidos = listaRecebidos.map((c) => ({ ...c, perfis: mapa.get(c.user_id) }))
        }
        setRecebidosProdutor(listaRecebidos)

        // Feitos: comentários deste produtor sobre clientes
        const { data: feitos } = await supabase
          .from('comentarios_utilizador')
          .select('*')
          .eq('autor_produtor_id', produtor.id)
          .order('criado_em', { ascending: false })
        let listaFeitos = (feitos as unknown as ComentarioUtilizador[]) || []
        const idsClientes = [...new Set(listaFeitos.map((c) => c.utilizador_id))]
        if (idsClientes.length > 0) {
          const { data: perfisClientes } = await supabase.from('perfis').select('*').in('user_id', idsClientes)
          const mapa = indexarPorUserId(perfisClientes)
          listaFeitos = listaFeitos.map((c) => ({ ...c, perfilCliente: mapa.get(c.utilizador_id) }))
        }
        setFeitosSobreClientes(listaFeitos)
      }
    } else {
      // Recebidos: comentários de produtores sobre este consumidor/negócio
      const { data: recebidos } = await supabase
        .from('comentarios_utilizador')
        .select('*, produtores(*)')
        .eq('utilizador_id', userData.user.id)
        .order('criado_em', { ascending: false })
      setRecebidosUtilizador((recebidos as unknown as ComentarioUtilizador[]) || [])

      // Feitos: comentários deste consumidor/negócio sobre produtores
      const { data: feitos } = await supabase
        .from('comentarios_produtor')
        .select('*, produtores(*)')
        .eq('user_id', userData.user.id)
        .order('criado_em', { ascending: false })
      setFeitosSobreProdutores((feitos as unknown as ComentarioProdutor[]) || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, setState only runs after the await resolves
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function iniciarEdicao(id: string, comentarioAtual: string) {
    setAEditarId(id)
    setTexto(comentarioAtual)
  }

  async function guardarClientes(id: string) {
    setAGuardar(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('comentarios_utilizador')
      .update({ comentario: texto, atualizado_em: new Date().toISOString() })
      .eq('id', id)
    if (!error) {
      setFeitosSobreClientes((prev) => prev.map((c) => (c.id === id ? { ...c, comentario: texto } : c)))
      setAEditarId(null)
    }
    setAGuardar(false)
  }

  async function eliminarClientes(id: string) {
    if (!window.confirm(t('com.confirmarEliminar'))) return
    const supabase = createClient()
    await supabase.from('comentarios_utilizador').delete().eq('id', id)
    setFeitosSobreClientes((prev) => prev.filter((c) => c.id !== id))
  }

  async function guardarProdutores(id: string) {
    setAGuardar(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('comentarios_produtor')
      .update({ comentario: texto, atualizado_em: new Date().toISOString() })
      .eq('id', id)
    if (!error) {
      setFeitosSobreProdutores((prev) => prev.map((c) => (c.id === id ? { ...c, comentario: texto } : c)))
      setAEditarId(null)
    }
    setAGuardar(false)
  }

  async function eliminarProdutores(id: string) {
    if (!window.confirm(t('coment.eliminarConfirmar'))) return
    const supabase = createClient()
    await supabase.from('comentarios_produtor').delete().eq('id', id)
    setFeitosSobreProdutores((prev) => prev.filter((c) => c.id !== id))
  }

  if (loading) return <p>{t('com.aCarregar')}</p>

  return (
    <section className="form-page" style={{ maxWidth: '650px' }}>
      <h1>{t('com.titulo')}</h1>

      {/* --- RECEBIDOS --- */}
      <div className="produtor-box">
        <h2>{t('com.recebidos')}</h2>

        {tipo === 'produtor' ? (
          recebidosProdutor.length === 0 ? (
            <p className="empty-state">{t('com.aindaNaoRecebesteClientes')}</p>
          ) : (
            <ul className="forum-lista-respostas">
              {recebidosProdutor.map((c) => (
                <li key={c.id} className="forum-resposta">
                  <p className="forum-resposta-autor">
                    <a href={`/utilizadores/${c.user_id}`}>{c.perfis?.nome_exibicao || t('com.cliente')}</a> ·{' '}
                    {formatarData(c.criado_em)}
                  </p>
                  <p>{c.comentario}</p>
                </li>
              ))}
            </ul>
          )
        ) : recebidosUtilizador.length === 0 ? (
          <p className="empty-state">{t('com.aindaNaoTensProdutores')}</p>
        ) : (
          <ul className="forum-lista-respostas">
            {recebidosUtilizador.map((c) => (
              <li key={c.id} className="forum-resposta">
                <p className="forum-resposta-autor">
                  <a href={`/produtores/${c.autor_produtor_id}`}>
                    {c.produtores?.nome_negocio || c.produtores?.nome || t('com.produtor')}
                  </a>{' '}
                  · {formatarData(c.criado_em)}
                </p>
                <p>{c.comentario}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* --- FEITOS POR MIM --- */}
      <div className="produtor-box">
        <h2>{t('com.feitos')}</h2>

        {tipo === 'produtor' ? (
          feitosSobreClientes.length === 0 ? (
            <p className="empty-state">
              {t('com.aindaNaoComentasteCliente')}
            </p>
          ) : (
            <ul className="forum-lista-respostas">
              {feitosSobreClientes.map((c) => (
                <li key={c.id} className="forum-resposta">
                  <p className="forum-resposta-autor">
                    <a href={`/utilizadores/${c.utilizador_id}`}>{c.perfilCliente?.nome_exibicao || t('com.cliente')}</a> ·{' '}
                    {formatarData(c.criado_em)}
                  </p>
                  {aEditarId === c.id ? (
                    <div className="form">
                      <textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} />
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button className="btn btn-primary" onClick={() => guardarClientes(c.id)} disabled={aGuardar}>
                          {aGuardar ? t('com.aGuardar') : t('com.guardar')}
                        </button>
                        <button className="btn btn-secondary" onClick={() => setAEditarId(null)} disabled={aGuardar}>
                          {t('com.cancelar')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p>{c.comentario}</p>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={() => iniciarEdicao(c.id, c.comentario)}>
                          {t('com.editar')}
                        </button>
                        <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => eliminarClientes(c.id)}>
                          {t('com.eliminar')}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : feitosSobreProdutores.length === 0 ? (
          <p className="empty-state">
            {t('com.aindaNaoComentasteProdutor')}
          </p>
        ) : (
          <ul className="forum-lista-respostas">
            {feitosSobreProdutores.map((c) => (
              <li key={c.id} className="forum-resposta">
                <p className="forum-resposta-autor">
                  <a href={`/produtores/${c.produtor_id}`}>
                    {c.produtores?.nome_negocio || c.produtores?.nome || t('com.produtor')}
                  </a>{' '}
                  · {formatarData(c.criado_em)}
                </p>
                {aEditarId === c.id ? (
                  <div className="form">
                    <textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} />
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button className="btn btn-primary" onClick={() => guardarProdutores(c.id)} disabled={aGuardar}>
                        {aGuardar ? t('com.aGuardar') : t('com.guardar')}
                      </button>
                      <button className="btn btn-secondary" onClick={() => setAEditarId(null)} disabled={aGuardar}>
                        {t('com.cancelar')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p>{c.comentario}</p>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={() => iniciarEdicao(c.id, c.comentario)}>
                        {t('com.editar')}
                      </button>
                      <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }} onClick={() => eliminarProdutores(c.id)}>
                        {t('com.eliminar')}
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

    </section>
  )
}
