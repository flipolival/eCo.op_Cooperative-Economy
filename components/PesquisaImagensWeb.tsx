'use client'

import { useState } from 'react'
import { useLocale } from '@/lib/i18n'

type Imagem = { id: number; miniatura: string; url: string; autor: string; pagina: string; descricao: string }

const EXTENSOES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }

/**
 * Painel para procurar fotos no Pixabay e juntá-las às fotos do anúncio.
 * A imagem escolhida é descarregada pelo nosso servidor e entra como um File
 * normal, por isso o envio é igual ao de qualquer outra foto.
 */
export default function PesquisaImagensWeb({
  termoInicial,
  onEscolher,
}: {
  termoInicial: string
  onEscolher: (ficheiro: File) => void
}) {
  const { t } = useLocale()
  const [aberto, setAberto] = useState(false)
  const [termo, setTermo] = useState('')
  const [imagens, setImagens] = useState<Imagem[] | null>(null)
  const [aProcurar, setAProcurar] = useState(false)
  const [aDescarregar, setADescarregar] = useState<number | null>(null)
  const [erro, setErro] = useState('')

  async function procurar(q: string) {
    const limpo = q.trim()
    if (!limpo) return
    setAProcurar(true)
    setErro('')
    try {
      const r = await fetch(`/api/imagens-web?q=${encodeURIComponent(limpo)}`)
      const dados = await r.json().catch(() => ({}))
      if (!r.ok) {
        setImagens(null)
        setErro(dados.error || t('imgweb.erro'))
      } else {
        setImagens(dados.imagens || [])
      }
    } catch {
      setImagens(null)
      setErro(t('imgweb.erro'))
    } finally {
      setAProcurar(false)
    }
  }

  function abrir() {
    const inicial = termoInicial.trim()
    setAberto(true)
    if (!termo && inicial) {
      setTermo(inicial)
      void procurar(inicial)
    }
  }

  async function escolher(img: Imagem) {
    setADescarregar(img.id)
    setErro('')
    try {
      const r = await fetch(`/api/imagens-web/descarregar?url=${encodeURIComponent(img.url)}`)
      if (!r.ok) {
        const dados = await r.json().catch(() => ({}))
        setErro(dados.error || t('imgweb.erroDescarregar'))
        return
      }
      const blob = await r.blob()
      const ext = EXTENSOES[blob.type] || 'jpg'
      onEscolher(new File([blob], `pixabay-${img.id}.${ext}`, { type: blob.type }))
    } catch {
      setErro(t('imgweb.erroDescarregar'))
    } finally {
      setADescarregar(null)
    }
  }

  if (!aberto) {
    return (
      <button type="button" className="btn btn-secondary" style={{ marginTop: '0.6rem' }} onClick={abrir}>
        🔎 {t('imgweb.botao')}
      </button>
    )
  }

  return (
    <div style={{ marginTop: '0.8rem', padding: '0.8rem', border: '1px solid var(--creme-escuro)', borderRadius: 'var(--radius-sm)' }}>
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.6rem' }}>
        <input
          value={termo}
          placeholder={t('imgweb.placeholder')}
          maxLength={100}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void procurar(termo)
            }
          }}
          style={{ flex: 1 }}
        />
        <button type="button" className="btn btn-primary" disabled={aProcurar || !termo.trim()} onClick={() => procurar(termo)}>
          {aProcurar ? t('imgweb.aProcurar') : t('imgweb.procurar')}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setAberto(false)} aria-label={t('imgweb.fechar')}>
          ×
        </button>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro">{erro}</p>}
      {imagens && imagens.length === 0 && !erro && <p className="form-mensagem">{t('imgweb.semResultados')}</p>}

      {imagens && imagens.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {imagens.map((img) => (
            <button
              key={img.id}
              type="button"
              onClick={() => escolher(img)}
              disabled={aDescarregar !== null}
              title={`${img.descricao} — ${img.autor}`}
              style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer', opacity: aDescarregar === img.id ? 0.5 : 1 }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura remota temporária, host não configurado para next/image */}
              <img src={img.miniatura} alt={img.descricao} style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 'var(--radius-sm)' }} />
            </button>
          ))}
        </div>
      )}

      <p style={{ fontSize: '0.8rem', marginTop: '0.6rem' }}>
        {t('imgweb.aviso')}{' '}
        <a href="https://pixabay.com" target="_blank" rel="noopener noreferrer">
          Pixabay
        </a>
      </p>
    </div>
  )
}
