'use client'

import { useLocale } from '@/lib/i18n'
import CampoHora from '@/components/CampoHora'
export type SlotDia = {
  ativo: boolean
  horaInicio: string
  horaFim: string
}

export type SlotsSemana = Record<number, SlotDia>

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export function slotsSemanaVazios(): SlotsSemana {
  const slots: SlotsSemana = {}
  for (let i = 0; i < 7; i++) {
    slots[i] = { ativo: false, horaInicio: '09:00', horaFim: '18:00' }
  }
  return slots
}

export default function SeletorDisponibilidadeSemanal({
  slots,
  onChange,
}: {
  slots: SlotsSemana
  onChange: (novosSlots: SlotsSemana) => void
}) {
  const { t, tt } = useLocale()
  function atualizarDia(dia: number, alteracoes: Partial<SlotDia>) {
    onChange({ ...slots, [dia]: { ...slots[dia], ...alteracoes } })
  }

  function replicarParaTodos(dia: number) {
    const origem = slots[dia]
    if (!origem) return
    const novosSlots: SlotsSemana = { ...slots }
    for (let i = 0; i < 7; i++) {
      novosSlots[i] = { ativo: true, horaInicio: origem.horaInicio, horaFim: origem.horaFim }
    }
    onChange(novosSlots)
  }

  return (
    <div>
      <label style={{ display: 'block', marginBottom: '0.5rem' }}>{t('disp.titulo')}</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        {DIAS.map((nomeDia, dia) => (
          <div key={dia} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.4rem', minWidth: '110px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 'normal' }}>
              <input
                type="checkbox"
                checked={slots[dia]?.ativo || false}
                onChange={(e) => atualizarDia(dia, { ativo: e.target.checked })}
              />
              {tt(nomeDia)}
            </label>
            {slots[dia]?.ativo && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <CampoHora
                  value={slots[dia]?.horaInicio || '09:00'}
                  onChange={(v) => atualizarDia(dia, { horaInicio: v })}
                />
                <span style={{ fontSize: '0.8rem', color: 'var(--texto-suave)' }}>{t('disp.ate')}</span>
                <CampoHora
                  value={slots[dia]?.horaFim || '18:00'}
                  onChange={(v) => atualizarDia(dia, { horaFim: v })}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                  onClick={() => replicarParaTodos(dia)}
                  title={t('disp.aplicarTitulo')}
                >
                  {t('disp.aplicarTodos')}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
