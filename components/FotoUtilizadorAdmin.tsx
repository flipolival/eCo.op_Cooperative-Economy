'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/lib/i18n'
import RecortarFoto from '@/components/RecortarFoto'

/**
 * Controlos de administrador na página pública de um utilizador: mudar ou
 * remover a foto de perfil. Não mostra nada a quem não é administrador.
 */
export default function FotoUtilizadorAdmin({ userId, temFoto }: { userId: string; temFoto: boolean }) {
  const router = useRouter()
  const { t } = useLocale()
  const [ehAdmin, setEhAdmin] = useState(false)
  const [ficheiroParaRecortar, setFicheiroParaRecortar] = useState<File | null>(null)
  const [aProcessar, setAProcessar] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    fetch('/api/admin/sou-admin')
      .then((r) => (r.ok ? r.json() : { admin: false }))
      .then((d) => setEhAdmin(!!d.admin))
      .catch(() => setEhAdmin(false))
  }, [])

  async function enviar(foto: File | null) {
    setAProcessar(true)
    setMensagem('')
    setErro('')
    const corpo = new FormData()
    corpo.append('user_id', userId)
    if (foto) corpo.append('foto', foto)
    try {
      const resposta = await fetch('/api/admin/alterar-foto-utilizador', { method: 'POST', body: corpo })
      const dados = await resposta.json().catch(() => ({}))
      if (!resposta.ok) {
        setErro(dados.error || t('pubu.admin.erro'))
      } else {
        setMensagem(foto ? t('pubu.admin.fotoAtualizada') : t('pubu.admin.fotoRemovida'))
        router.refresh()
      }
    } catch {
      setErro(t('pubu.admin.erro'))
    }
    setAProcessar(false)
  }

  function aoConfirmarRecorte(ficheiroFinal: File) {
    setFicheiroParaRecortar(null)
    void enviar(ficheiroFinal)
  }

  function remover() {
    if (!window.confirm(t('pubu.admin.confirmarRemover'))) return
    void enviar(null)
  }

  if (!ehAdmin) return null

  return (
    <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--borda)' }}>
      {ficheiroParaRecortar && (
        <RecortarFoto
          ficheiro={ficheiroParaRecortar}
          onConfirmar={aoConfirmarRecorte}
          onCancelar={() => setFicheiroParaRecortar(null)}
        />
      )}
      {!ficheiroParaRecortar && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <label className="btn btn-secondary" style={{ cursor: aProcessar ? 'wait' : 'pointer' }}>
            {t('pubu.admin.mudarFoto')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={aProcessar}
              style={{ display: 'none' }}
              onChange={(e) => {
                const ficheiro = e.target.files?.[0] || null
                e.target.value = ''
                if (ficheiro) setFicheiroParaRecortar(ficheiro)
              }}
            />
          </label>
          {temFoto && (
            <button type="button" className="btn btn-secondary" disabled={aProcessar} onClick={remover}>
              {t('pubu.admin.removerFoto')}
            </button>
          )}
        </div>
      )}
      {mensagem && <p role="status" style={{ margin: '0.5rem 0 0' }}>{mensagem}</p>}
      {erro && <p role="alert" style={{ margin: '0.5rem 0 0', color: 'crimson' }}>{erro}</p>}
    </div>
  )
}
