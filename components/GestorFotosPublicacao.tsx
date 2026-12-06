'use client'

import { useLocale } from '@/lib/i18n'
import PesquisaImagensWeb from '@/components/PesquisaImagensWeb'
/**
 * Gere as fotos de uma publicação (serviço, item da Biblioteca de
 * Coisas, ou material do Roteiro): mostra as já guardadas (com botão
 * para remover) e permite escolher novas fotos para adicionar. É
 * controlado pelo componente pai — este só emite as alterações.
 *
 * Com `pesquisaWeb`, mostra também um botão para procurar imagens na web
 * (começando por `termoPesquisa`, por exemplo o título do anúncio).
 */
export default function GestorFotosPublicacao({
  fotosExistentes,
  onRemoverExistente,
  ficheirosNovos,
  onChangeFicheirosNovos,
  pesquisaWeb = false,
  termoPesquisa = '',
}: {
  fotosExistentes: string[]
  onRemoverExistente: (url: string) => void
  ficheirosNovos: File[]
  onChangeFicheirosNovos: (ficheiros: File[]) => void
  pesquisaWeb?: boolean
  termoPesquisa?: string
}) {
  const { t } = useLocale()
  function handleSelecionar(e: React.ChangeEvent<HTMLInputElement>) {
    const novos = Array.from(e.target.files || [])
    onChangeFicheirosNovos([...ficheirosNovos, ...novos])
    e.target.value = ''
  }

  function removerNovo(indice: number) {
    onChangeFicheirosNovos(ficheirosNovos.filter((_, i) => i !== indice))
  }

  return (
    <div>
      {(fotosExistentes.length > 0 || ficheirosNovos.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.6rem' }}>
          {fotosExistentes.map((url) => (
            <div key={url} style={{ position: 'relative', width: 80, height: 80 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
              <img src={url} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 'var(--radius-sm)' }} />
              <button
                type="button"
                onClick={() => onRemoverExistente(url)}
                aria-label={t('geral.removerFoto')}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'var(--cor-logo)',
                  color: '#fff',
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>
          ))}
          {ficheirosNovos.map((ficheiro, i) => (
            <div key={i} style={{ position: 'relative', width: 80, height: 80 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- remote user-uploaded photo, host not configured for next/image */}
              <img
                src={URL.createObjectURL(ficheiro)}
                alt=""
                style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 'var(--radius-sm)', opacity: 0.85 }}
              />
              <button
                type="button"
                onClick={() => removerNovo(i)}
                aria-label={t('geral.removerFoto')}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'var(--cor-logo)',
                  color: '#fff',
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <input type="file" accept="image/*" multiple onChange={handleSelecionar} />
      {pesquisaWeb && (
        <PesquisaImagensWeb
          termoInicial={termoPesquisa}
          onEscolher={(ficheiro) => onChangeFicheirosNovos([...ficheirosNovos, ficheiro])}
        />
      )}
    </div>
  )
}
