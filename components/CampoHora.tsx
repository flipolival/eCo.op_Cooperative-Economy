'use client'

import { useLocale } from '@/lib/i18n'

const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTOS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

/**
 * Campo de hora. Em inglês usa o campo nativo (AM/PM conforme o sistema); em
 * português e espanhol mostra sempre 24 h (HH:mm), porque o campo nativo
 * segue a língua do sistema e não a da app. O valor é sempre "HH:mm" ou "".
 */
export default function CampoHora({
  value,
  onChange,
  disabled,
  required,
  style,
}: {
  value: string
  onChange: (valor: string) => void
  disabled?: boolean
  required?: boolean
  style?: React.CSSProperties
}) {
  const { idioma } = useLocale()

  if (idioma === 'en') {
    return (
      <input type="time" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} required={required} style={style} />
    )
  }

  const [h, m] = /^\d{2}:\d{2}/.test(value || '') ? value.slice(0, 5).split(':') : ['', '']

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', ...style }}>
      <select
        aria-label="HH"
        value={h}
        disabled={disabled}
        required={required}
        onChange={(e) => onChange(e.target.value ? `${e.target.value}:${m || '00'}` : '')}
      >
        <option value="">--</option>
        {HORAS.map((x) => (
          <option key={x} value={x}>{x}</option>
        ))}
      </select>
      <span aria-hidden="true">:</span>
      <select
        aria-label="mm"
        value={m}
        disabled={disabled || !h}
        onChange={(e) => onChange(`${h}:${e.target.value || '00'}`)}
      >
        {!h && <option value="">--</option>}
        {MINUTOS.map((x) => (
          <option key={x} value={x}>{x}</option>
        ))}
      </select>
    </span>
  )
}
