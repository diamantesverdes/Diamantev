import { useEffect, useRef, useState } from 'react'

// Paleta de "tonos" pastel de Diamantev para las tarjetas de filtro rápido.
// Estilo "pergamino + pastilla" (igual al panel Atributos rápidos): fondo degradado, borde dorado y sombra suave.
const PILL_BG = 'linear-gradient(180deg, #FFFFFF 0%, #F4EAD6 100%)'

const PILL_ACTIVE_BG = 'linear-gradient(180deg, #E8F0DF 0%, #C9DDC2 100%)'

const PILL_BORDER = '#C9B48A'

const PILL_SHADOW = '0 2px 3px rgba(91, 70, 54, 0.28), inset 0 1px 0 #fff'

const PARCHMENT_BG = 'linear-gradient(180deg, #F4EAD3 0%, #ECDFC4 100%)'

const PILL_TONE = { bg: PILL_BG, border: PILL_BORDER, active: PILL_ACTIVE_BG }

const QUICK_FILTER_TONES = {
  sage: PILL_TONE, rose: PILL_TONE, cream: PILL_TONE, sky: PILL_TONE, neutral: PILL_TONE,
}

// Botón tipo "tarjeta" que despliega un menú con opciones (ej. Todas/Con/Sin).
// Reemplaza los antiguos segmented-control de 3 botones por uno solo compacto.
function QuickFilterButton({ icon, label, value, options, onChange, tone = 'neutral' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const c = QUICK_FILTER_TONES[tone] || QUICK_FILTER_TONES.neutral
  const isActive = value !== 'all'
  const current = options.find(o => o.value === value)

  useEffect(() => {
    function handleOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [])

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: isActive ? c.active : c.bg,
          border: `2px solid ${c.border}`, borderRadius: 18,
          padding: '9px 14px', fontWeight: isActive ? 700 : 600,
          color: '#5B4636', fontSize: 13.5, whiteSpace: 'nowrap',
          boxShadow: '0 1px 2px rgba(0,0,0,0.06)', cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: 16 }}>{icon}</span>
        {label}
        {isActive && <span style={{ fontSize: 12, opacity: 0.75 }}>· {current?.shortLabel || current?.label}</span>}
        <span style={{ fontSize: 11, opacity: 0.6, marginLeft: 2 }}>⌄</span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '110%', left: 0, zIndex: 20,
          background: '#fff', border: `2px solid ${c.border}`, borderRadius: 12,
          boxShadow: '0 4px 14px rgba(0,0,0,0.16)', overflow: 'hidden', minWidth: 150,
        }}>
          {options.map(o => (
            <div
              key={o.value}
              onClick={() => { onChange(o.value); setOpen(false) }}
              style={{
                padding: '10px 14px', cursor: 'pointer', fontSize: 13.5,
                background: value === o.value ? c.active : '#fff',
                fontWeight: value === o.value ? 700 : 400, color: '#5B4636',
              }}
            >
              {value === o.value ? '✓ ' : ''}{o.label}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Botón de una sola condición On/Off (ej. "Floreció alguna vez"), mismo estilo visual.
function ToggleFilterButton({ icon, label, active, onClick, tone = 'neutral' }) {
  const c = QUICK_FILTER_TONES[tone] || QUICK_FILTER_TONES.neutral
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        background: active ? c.active : c.bg,
        border: `2px solid ${c.border}`, borderRadius: 18,
        padding: '9px 14px', fontWeight: active ? 700 : 600,
        color: '#5B4636', fontSize: 13.5, whiteSpace: 'nowrap',
        boxShadow: '0 1px 2px rgba(0,0,0,0.06)', cursor: 'pointer',
      }}
    >
      <span style={{ fontSize: 16 }}>{icon}</span>
      {label}
      {active && <span style={{ fontSize: 12 }}>✓</span>}
    </button>
  )
}

// Botón que despliega un checklist de varias opciones combinables a la vez
// (ej. "Revisar": sin foto, sin categoría, sin precio... todas se pueden marcar juntas).
function MultiCheckFilterButton({ icon, label, tone = 'neutral', options, checked, onToggle }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const c = QUICK_FILTER_TONES[tone] || QUICK_FILTER_TONES.neutral
  const activeCount = options.filter(o => checked.has(o.value)).length

  useEffect(() => {
    function handleOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [])

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: activeCount > 0 ? c.active : c.bg,
          border: `2px solid ${c.border}`, borderRadius: 18,
          padding: '9px 14px', fontWeight: activeCount > 0 ? 700 : 600,
          color: '#5B4636', fontSize: 13.5, whiteSpace: 'nowrap', cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: 16 }}>{icon}</span>
        {label}{activeCount > 0 ? ` (${activeCount})` : ''}
        <span style={{ fontSize: 11, opacity: 0.6 }}>⌄</span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '110%', left: 0, zIndex: 20,
          background: '#fff', border: `2px solid ${c.border}`, borderRadius: 12,
          boxShadow: '0 4px 14px rgba(0,0,0,0.16)', overflow: 'hidden', minWidth: 190,
        }}>
          {options.map(o => (
            <label
              key={o.value}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', cursor: 'pointer', fontSize: 13.5, color: '#5B4636' }}
            >
              <input type="checkbox" checked={checked.has(o.value)} onChange={() => onToggle(o.value)} />
              {o.icon ? `${o.icon} ` : ''}{o.label}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

export { PILL_BG, PILL_ACTIVE_BG, PILL_BORDER, PILL_SHADOW, PARCHMENT_BG, PILL_TONE, QUICK_FILTER_TONES, QuickFilterButton, ToggleFilterButton, MultiCheckFilterButton }
