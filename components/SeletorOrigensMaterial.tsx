'use client'

import { useMemo, useState } from 'react'
import type { MaterialCircular } from '@/lib/supabase'
import { useLocale } from '@/lib/i18n'

const ORDEM_ETAPAS = ['materia_prima', 'transformacao', 'reutilizacao']

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/**
 * Escolha de vários materiais do Roteiro de onde vem o material que se está a
 * publicar/editar. Qualquer etapa pode servir de origem (por exemplo, resíduos
 * de uma publicação que passam a ser matéria-prima de outra).
 */
export default function SeletorOrigensMaterial({
  opcoes,
  selecionados,
  onChange,
}: {
  opcoes: MaterialCircular[]
  selecionados: string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = useLocale()
  const [filtro, setFiltro] = useState('')

  const nomesEtapa: Record<string, string> = {
    materia_prima: t('roteiro.materiaPrima'),
    transformacao: t('roteiro.transformacao'),
    reutilizacao: t('roteiro.reutilizacao'),
  }

  const porId = useMemo(() => new Map(opcoes.map((m) => [m.id, m])), [opcoes])

  const grupos = useMemo(() => {
    const termo = normalizar(filtro.trim())
    const visiveis = opcoes
      .filter((m) => !termo || normalizar(`${m.titulo} ${m.localidade || ''}`).includes(termo))
      .sort((a, b) => a.titulo.localeCompare(b.titulo))
    const etapas = [...new Set([...ORDEM_ETAPAS, ...visiveis.map((m) => m.etapa)])]
    return etapas
      .map((etapa) => ({ etapa, itens: visiveis.filter((m) => m.etapa === etapa) }))
      .filter((g) => g.itens.length > 0)
  }, [opcoes, filtro])

  function alternar(id: string, marcado: boolean) {
    onChange(marcado ? [...selecionados, id] : selecionados.filter((s) => s !== id))
  }

  const linha = { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', fontWeight: 'normal', marginBottom: '0.3rem' } as const

  return (
    <fieldset style={{ border: '1px solid var(--borda)', borderRadius: '6px', padding: '0.75rem 1rem' }}>
      <legend style={{ padding: '0 0.4rem', fontWeight: 600 }}>{t('orig.titulo')}</legend>
      <small style={{ color: 'var(--texto-suave)', display: 'block', marginBottom: '0.5rem' }}>{t('orig.ajuda')}</small>

      {selecionados.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
          {selecionados.map((id) => {
            const material = porId.get(id)
            if (!material) return null
            return (
              <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--verde-oliva)', color: '#fff', borderRadius: '999px', padding: '0.1rem 0.3rem 0.1rem 0.7rem', fontSize: '0.85rem' }}>
                {material.titulo}
                <button
                  type="button"
                  onClick={() => alternar(id, false)}
                  aria-label={`${t('orig.remover')}: ${material.titulo}`}
                  style={{ border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer', fontSize: '1rem', lineHeight: 1 }}
                >
                  ×
                </button>
              </span>
            )
          })}
        </div>
      )}

      <input
        type="search"
        value={filtro}
        placeholder={t('orig.filtrar')}
        onChange={(e) => setFiltro(e.target.value)}
        // Enter dentro do formulário da publicação submetê-lo-ia.
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault()
        }}
        style={{ marginBottom: '0.5rem' }}
      />

      <div style={{ maxHeight: 220, overflowY: 'auto' }}>
        {grupos.length === 0 && <p style={{ color: 'var(--texto-suave)', margin: 0 }}>{t('orig.nenhum')}</p>}
        {grupos.map((grupo) => (
          <div key={grupo.etapa} style={{ marginBottom: '0.5rem' }}>
            <strong style={{ fontSize: '0.85rem' }}>{nomesEtapa[grupo.etapa] || grupo.etapa}</strong>
            {grupo.itens.map((m) => (
              <label key={m.id} style={linha}>
                <input type="checkbox" checked={selecionados.includes(m.id)} onChange={(e) => alternar(m.id, e.target.checked)} style={{ width: 'auto' }} />
                {m.titulo}
                {m.localidade ? ` (${m.localidade})` : ''}
              </label>
            ))}
          </div>
        ))}
      </div>
    </fieldset>
  )
}
