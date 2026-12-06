'use client'

import { useState } from 'react'
import { useLocale } from '@/lib/i18n'
import type { ImagemWeb } from '@/lib/imagensWeb'

/**
 * Painel para procurar imagens na web (Pexels, via /api/imagens-web) e
 * juntá-las às fotos de uma publicação. A imagem escolhida é descarregada
 * pelo servidor e entregue como File, por isso segue o mesmo caminho de envio
 * (e as mesmas validações) de uma foto carregada do telemóvel.
 */
export default function PesquisaImagensWeb({
  termoInicial = '',
  onEscolher,
}: {
  termoInicial?: string
  onEscolher: (ficheiro: File) => void
}) {
  const { t } = useLocale()
  const [aberto, setAberto] = useState(false)
  const [termo, setTermo] = useState('')
  const [termoPesquisado, setTermoPesquisado] = useState('')
  const [imagens, setImagens] = useState<ImagemWeb[]>([])
  const [pagina, setPagina] = useState(1)
  const [haMais, setHaMais] = useState(false)
  const [aPesquisar, setAPesquisar] = useState(false)
  const [jaPesquisou, setJaPesquisou] = useState(false)
  const [aAdicionar, setAAdicionar] = useState<string | null>(null)
  const [adicionadas, setAdicionadas] = useState<string[]>([])
  const [erro, setErro] = useState('')

  function abrir() {
    setAberto(true)
    // Sugere o título do anúncio como ponto de partida (só na primeira vez).
    if (!termo && termoInicial.trim()) setTermo(termoInicial.trim())
  }

  async function pesquisar(novoTermo: string, novaPagina: number) {
    const limpo = novoTermo.replace(/\s+/g, ' ').trim()
    if (limpo.length < 2) return
    setAPesquisar(true)
    setErro('')
    try {
      const resposta = await fetch(`/api/imagens-web?q=${encodeURIComponent(limpo)}&pagina=${novaPagina}`)
      const dados = await resposta.json().catch(() => ({}))
      if (!resposta.ok) {
        setErro(dados.error || t('imgweb.erroPesquisa'))
        return
      }
      const novas: ImagemWeb[] = dados.imagens || []
      setImagens((atuais) => (novaPagina === 1 ? novas : [...atuais, ...novas.filter((n) => !atuais.some((a) => a.id === n.id))]))
      setPagina(novaPagina)
      setHaMais(!!dados.haMais)
      setTermoPesquisado(limpo)
      setJaPesquisou(true)
    } catch {
      setErro(t('imgweb.erroPesquisa'))
    } finally {
      setAPesquisar(false)
    }
  }

  async function adicionar(imagem: ImagemWeb) {
    if (aAdicionar) return
    setAAdicionar(imagem.id)
    setErro('')
    try {
      const resposta = await fetch(`/api/imagens-web/descarregar?url=${encodeURIComponent(imagem.url)}`)
      if (!resposta.ok) {
        const dados = await resposta.json().catch(() => ({}))
        setErro(dados.error || t('imgweb.erroAdicionar'))
        return
      }
      const blob = await resposta.blob()
      const extensao = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
      onEscolher(new File([blob], `pexels-${imagem.id}.${extensao}`, { type: blob.type }))
      setAdicionadas((atuais) => [...atuais, imagem.id])
    } catch {
      setErro(t('imgweb.erroAdicionar'))
    } finally {
      setAAdicionar(null)
    }
  }

  if (!aberto) {
    return (
      <button type="button" className="btn btn-secondary" style={{ marginTop: '0.6rem' }} onClick={abrir}>
        🔎 {t('imgweb.procurar')}
      </button>
    )
  }

  return (
    <div
      // Este painel fica dentro de um <label> nas páginas de publicação: sem isto, um clique
      // em texto ou espaço vazio ativaria o campo de ficheiro (abrindo o seletor de ficheiros).
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('a')) e.preventDefault()
      }}
      style={{ marginTop: '0.75rem', border: '1px solid var(--borda)', borderRadius: '6px', padding: '0.75rem', fontWeight: 'normal' }}
    >
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <input
          type="search"
          value={termo}
          placeholder={t('imgweb.placeholder')}
          maxLength={80}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => {
            // Enter dentro do formulário da publicação submetê-lo-ia: pesquisa em vez disso.
            if (e.key === 'Enter') {
              e.preventDefault()
              pesquisar(termo, 1)
            }
          }}
          style={{ flex: 1 }}
        />
        <button type="button" className="btn btn-primary" disabled={aPesquisar || termo.trim().length < 2} onClick={() => pesquisar(termo, 1)}>
          {aPesquisar && pagina === 1 ? t('imgweb.aPesquisar') : t('imgweb.pesquisar')}
        </button>
      </div>

      {erro && <p className="form-mensagem form-mensagem--erro" style={{ marginTop: '0.5rem' }}>{erro}</p>}

      {jaPesquisou && imagens.length === 0 && !erro && (
        <p style={{ color: 'var(--texto-suave)', marginTop: '0.5rem' }}>{t('imgweb.semResultados')}</p>
      )}

      {imagens.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: '0.5rem', marginTop: '0.6rem' }}>
          {imagens.map((imagem) => {
            const escolhida = adicionadas.includes(imagem.id)
            const aTratar = aAdicionar === imagem.id
            return (
              <button
                key={imagem.id}
                type="button"
                disabled={!!aAdicionar}
                onClick={() => adicionar(imagem)}
                aria-label={`${t('imgweb.adicionar')}${imagem.descricao ? `: ${imagem.descricao}` : ''}`}
                title={imagem.autor ? `${t('imgweb.fotoDe')} ${imagem.autor}` : undefined}
                style={{ position: 'relative', padding: 0, border: 'none', background: 'none', cursor: aAdicionar ? 'wait' : 'pointer', opacity: aTratar ? 0.5 : 1 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura remota do Pexels, host não configurado no next/image */}
                <img src={imagem.miniatura} alt={imagem.descricao} loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--radius-sm)', display: 'block' }} />
                {escolhida && (
                  <span style={{ position: 'absolute', left: 4, bottom: 4, background: 'var(--verde-oliva)', color: '#fff', borderRadius: '4px', fontSize: '0.7rem', padding: '0 0.3rem' }}>
                    ✓ {t('imgweb.adicionada')}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {haMais && (
        <button type="button" className="btn btn-secondary" style={{ marginTop: '0.6rem' }} disabled={aPesquisar} onClick={() => pesquisar(termoPesquisado, pagina + 1)}>
          {aPesquisar ? t('imgweb.aPesquisar') : t('imgweb.maisResultados')}
        </button>
      )}

      <p style={{ color: 'var(--texto-suave)', fontSize: '0.85rem', margin: '0.6rem 0 0.3rem' }}>{t('imgweb.aviso')}</p>
      <p style={{ color: 'var(--texto-suave)', fontSize: '0.8rem', margin: 0 }}>
        {t('imgweb.creditos')}{' '}
        <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer">Pexels</a>
      </p>
      <button type="button" className="btn btn-secondary" style={{ marginTop: '0.6rem' }} onClick={() => setAberto(false)}>
        {t('imgweb.fechar')}
      </button>
    </div>
  )
}
