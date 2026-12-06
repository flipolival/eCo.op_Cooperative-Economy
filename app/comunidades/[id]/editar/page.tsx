'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import { useLocale } from '@/lib/i18n'
import RecortarFoto from '@/components/RecortarFoto'
import { apagarComunidade, atualizarComunidade, obterComunidade, souAdminDaComunidade } from '@/lib/comunidades'

export default function EditarComunidadePage() {
  const router = useRouter()
  const { t } = useLocale()
  const params = useParams<{ id: string }>()

  const [userId, setUserId] = useState<string | null>(null)
  const [podeEditar, setPodeEditar] = useState<boolean | null>(null)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [novaFoto, setNovaFoto] = useState<File | null>(null)
  const [previaFoto, setPreviaFoto] = useState<string | null>(null)
  const [ficheiroParaRecortar, setFicheiroParaRecortar] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState(false)
  const [aEliminar, setAEliminar] = useState(false)

  useEffect(() => {
    async function carregar() {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        router.push('/login')
        return
      }
      setUserId(userData.user.id)

      const comunidade = await obterComunidade(supabase, params.id)
      if (comunidade) {
        setPodeEditar(await souAdminDaComunidade(supabase, comunidade.id, userData.user.id))
        setNome(comunidade.nome)
        setDescricao(comunidade.descricao || '')
        setFotoUrl(comunidade.foto_url || null)
      } else {
        setPodeEditar(false)
      }

      setLoading(false)
    }
    carregar()
  }, [params.id, router])

  function aoEscolherFoto(ficheiro: File | null) {
    if (ficheiro) setFicheiroParaRecortar(ficheiro)
  }

  function aoConfirmarRecorte(ficheiroFinal: File) {
    setNovaFoto(ficheiroFinal)
    setPreviaFoto(URL.createObjectURL(ficheiroFinal))
    setFicheiroParaRecortar(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) return

    setAGuardar(true)
    setErro('')
    setSucesso(false)

    const supabase = createClient()

    let novoFotoUrl = fotoUrl
    if (novaFoto) {
      const nomeFicheiro = `comunidades/${params.id}/${Date.now()}.jpg`
      const { error: erroUploadFoto } = await supabase.storage.from('avatares').upload(nomeFicheiro, novaFoto)

      if (erroUploadFoto) {
        setErro(t('editcomu.erroEnviarFoto') + erroUploadFoto.message)
        setAGuardar(false)
        return
      }

      const { data: urlPublica } = supabase.storage.from('avatares').getPublicUrl(nomeFicheiro)
      novoFotoUrl = urlPublica.publicUrl
    }

    const resultado = await atualizarComunidade(supabase, params.id, { nome, descricao, fotoUrl: novoFotoUrl })

    if (resultado.erro) {
      if (novaFoto) await removerFicheirosPorUrl(supabase, [novoFotoUrl])
      setErro(resultado.erro)
      setAGuardar(false)
      return
    }

    if (novaFoto) await removerFicheirosPorUrl(supabase, [fotoUrl], [novoFotoUrl])
    setFotoUrl(novoFotoUrl)
    setNovaFoto(null)
    setSucesso(true)
    setAGuardar(false)
  }

  async function eliminar() {
    if (!window.confirm(t('editcomu.confirmarEliminar', { nome }))) return
    setAEliminar(true)
    setErro('')
    const supabase = createClient()
    const resultado = await apagarComunidade(supabase, params.id)
    if (resultado.erro) {
      setErro(resultado.erro)
      setAEliminar(false)
      return
    }
    router.push('/comunidades')
  }

  if (loading) return <p>{t('comu.aCarregar')}</p>
  if (!podeEditar) return <p>{t('editcomu.semAcesso')}</p>

  return (
    <section className="form-page">
      <h1>{t('editcomu.titulo')}{nome ? ` — ${nome}` : ''}</h1>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      {sucesso && <p className="form-mensagem">{t('editcomu.guardado')}</p>}

      <form onSubmit={handleSubmit} className="form">
        {ficheiroParaRecortar && (
          <RecortarFoto
            ficheiro={ficheiroParaRecortar}
            onConfirmar={aoConfirmarRecorte}
            onCancelar={() => setFicheiroParaRecortar(null)}
          />
        )}
        {!ficheiroParaRecortar && (previaFoto || fotoUrl) && (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
            <img
              src={previaFoto || fotoUrl || ''}
              alt={t('editcomu.foto')}
              style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: '50%' }}
            />
          </div>
        )}
        <label>
          {t('editcomu.foto')}
          <input type="file" accept="image/*" onChange={(e) => aoEscolherFoto(e.target.files?.[0] || null)} />
        </label>
        <label>
          {t('editcomu.nome')}
          <input value={nome} onChange={(e) => setNome(e.target.value)} required />
        </label>
        <label>
          {t('editcomu.descricao')}
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={4} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={aGuardar}>
          {aGuardar ? t('editcomu.aGuardar') : t('editcomu.guardar')}
        </button>
      </form>

      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
        <a href={`/comunidades/${params.id}`} className="btn btn-secondary" style={{ flex: '1 1 0', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', margin: 0 }}>
          {t('editcomu.verPerfil')}
        </a>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ ...{ flex: '1 1 0', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', margin: 0 }, color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }}
          onClick={eliminar}
          disabled={aEliminar}
        >
          {aEliminar ? t('editcomu.aEliminar') : t('editcomu.eliminar')}
        </button>
      </div>
    </section>
  )
}
