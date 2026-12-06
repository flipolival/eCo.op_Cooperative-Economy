'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { removerFicheirosPorUrl } from '@/lib/storageFicheiros'
import { useLocale } from '@/lib/i18n'
import { ehMembroConfirmado } from '@/lib/cooperativasMembro'
import RecortarFoto from '@/components/RecortarFoto'
import BotaoDesvincularCooperativa from '@/components/BotaoDesvincularCooperativa'
import { mensagemDeErro } from '@/lib/erros'
import { normalizarSite } from '@/lib/urlSite'

export default function EditarCooperativaPage() {
  const { t } = useLocale()
  const params = useParams<{ id: string }>()
  const router = useRouter()

  const [podeEditar, setPodeEditar] = useState<boolean | null>(null)
  const [eMembro, setEMembro] = useState(false)
  const [ehAdminEcoop, setEhAdminEcoop] = useState(false)
  const [ramos, setRamos] = useState<string[]>([])
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [localidade, setLocalidade] = useState('')
  const [emailPublico, setEmailPublico] = useState('')
  const [site, setSite] = useState('')
  const [telefone, setTelefone] = useState('')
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

      const membro = await ehMembroConfirmado(supabase, userData.user.id, params.id)
      // O administrador da eCo.op também pode editar, mesmo sem ser membro.
      const admin = await fetch('/api/admin/sou-admin')
        .then((r) => r.json())
        .then((d) => d.admin === true)
        .catch(() => false)
      setEhAdminEcoop(admin)
      setEMembro(membro)
      setPodeEditar(membro || admin)

      const { data: cooperativa } = await supabase
        .from('cooperativas')
        .select('nome, descricao, localidade, email_publico, site, telefone, foto_url, ramos')
        .eq('id', params.id)
        .maybeSingle()

      if (cooperativa) {
        setNome(cooperativa.nome)
        setRamos(Array.isArray(cooperativa.ramos) ? cooperativa.ramos : [])
        setDescricao(cooperativa.descricao || '')
        setLocalidade(cooperativa.localidade || '')
        setEmailPublico(cooperativa.email_publico || '')
        setSite(cooperativa.site || '')
        setTelefone(cooperativa.telefone || '')
        setFotoUrl(cooperativa.foto_url || null)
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
    setAGuardar(true)
    setErro('')
    setSucesso(false)

    // "www.x.pt" passa a "https://www.x.pt"; um valor sem forma de site é recusado antes de enviar fotos.
    const siteNormalizado = normalizarSite(site)
    if (!siteNormalizado.ok) {
      setErro(t('editcoop.erroSite'))
      setAGuardar(false)
      return
    }
    const siteFinal = siteNormalizado.url ?? ''

    const supabase = createClient()

    let novoFotoUrl = fotoUrl
    if (novaFoto) {
      const nomeFicheiro = `cooperativas/${params.id}/${Date.now()}.jpg`
      const { error: erroUploadFoto } = await supabase.storage.from('avatares').upload(nomeFicheiro, novaFoto)

      if (erroUploadFoto) {
        setErro(t('editcoop.erroEnviarFoto') + erroUploadFoto.message)
        setAGuardar(false)
        return
      }

      const { data: urlPublica } = supabase.storage.from('avatares').getPublicUrl(nomeFicheiro)
      novoFotoUrl = urlPublica.publicUrl
    }

    let mensagemErro = ''
    if (ehAdminEcoop) {
      // Administrador da eCo.op: grava com permissões de serviço (mantém o nome e os ramos).
      try {
        const resposta = await fetch('/api/admin/editar-cooperativa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: params.id,
            nome,
            descricao,
            localidade,
            email_publico: emailPublico,
            site: siteFinal,
            telefone,
            ramos,
            foto_url: novoFotoUrl,
          }),
        })
        const dados = await resposta.json()
        if (!resposta.ok) mensagemErro = dados.error || 'Erro.'
      } catch (e) {
        mensagemErro = mensagemDeErro(e, 'Erro.')
      }
    } else {
      const { error } = await supabase.rpc('atualizar_perfil_cooperativa', {
        p_cooperativa_id: params.id,
        p_descricao: descricao,
        p_localidade: localidade,
        p_email_publico: emailPublico,
        p_site: siteFinal,
        p_telefone: telefone,
        p_foto_url: novoFotoUrl,
      })
      if (error) mensagemErro = error.message
    }

    if (mensagemErro) {
      if (novaFoto) await removerFicheirosPorUrl(supabase, [novoFotoUrl])
      setErro(mensagemErro)
    } else {
      if (novaFoto) await removerFicheirosPorUrl(supabase, [fotoUrl], [novoFotoUrl])
      setFotoUrl(novoFotoUrl)
      setNovaFoto(null)
      setSucesso(true)
    }
    setAGuardar(false)
  }

  async function eliminar() {
    const supabase = createClient()
    const { count } = await supabase
      .from('cooperativa_membros')
      .select('user_id', { count: 'exact', head: true })
      .eq('cooperativa_id', params.id)
    if (!window.confirm(t('admincoop.confirmarEliminar', { nome, n: count ?? 0 }))) return
    setAEliminar(true)
    setErro('')
    try {
      const resposta = await fetch('/api/admin/eliminar-cooperativa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: params.id }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) {
        setErro(dados.error || 'Erro.')
        setAEliminar(false)
        return
      }
      router.push('/cooperativas')
    } catch (e) {
      setErro(mensagemDeErro(e, 'Erro.'))
      setAEliminar(false)
    }
  }

  if (loading) return <p>{t('perfil.aCarregar')}</p>
  if (!podeEditar) return <p>{t('editcoop.semAcesso')}</p>

  return (
    <section className="form-page">
      <h1>{t('editcoop.titulo')}{nome ? ` — ${nome}` : ''}</h1>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      {sucesso && <p className="form-mensagem">{t('editcoop.guardado')}</p>}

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
              alt={t('editcoop.foto')}
              style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: '50%' }}
            />
          </div>
        )}
        <label>
          {t('editcoop.foto')}
          <input type="file" accept="image/*" onChange={(e) => aoEscolherFoto(e.target.files?.[0] || null)} />
        </label>
        <label>
          {t('editcoop.descricao')}
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={4} />
        </label>
        <label>
          {t('editcoop.localidade')}
          <input type="text" value={localidade} onChange={(e) => setLocalidade(e.target.value)} />
        </label>
        <label>
          {t('editcoop.email')}
          <input type="email" value={emailPublico} onChange={(e) => setEmailPublico(e.target.value)} />
        </label>
        <label>
          {t('editcoop.site')}
          <input type="text" inputMode="url" autoCapitalize="none" value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://..." />
        </label>
        <label>
          {t('editcoop.telefone')}
          <input type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={aGuardar}>
          {aGuardar ? t('editcoop.aGuardar') : t('editcoop.guardar')}
        </button>
      </form>

      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
        <a href={`/cooperativas/${params.id}`} className="btn btn-secondary" style={{ flex: '1 1 0', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', margin: 0 }}>
          {t('editcoop.verPerfil')}
        </a>
        {ehAdminEcoop && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ ...{ flex: '1 1 0', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', margin: 0 }, color: 'var(--cor-botao)', borderColor: 'var(--cor-botao)' }}
            onClick={eliminar}
            disabled={aEliminar}
          >
            {aEliminar ? t('editcoop.aEliminar') : t('editcoop.eliminar')}
          </button>
        )}
      </div>

      {eMembro && <BotaoDesvincularCooperativa cooperativaId={params.id} />}
    </section>
  )
}
