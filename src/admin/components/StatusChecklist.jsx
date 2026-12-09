// Días previstos para entregar y para cobrar una venta. Se ven en el calendario de Days
// mientras la venta siga sin entregar / sin pagar (al marcar la casilla, desaparecen de allí).
function FechasPrevistas({ entrega, cobro, entregado, pagado, onChange }) {
  const caja = { display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.78rem', color: '#5a5040', flex: '1 1 130px' }
  const input = { padding: '6px 8px', fontSize: '0.9rem', borderRadius: 6, border: '1px solid #ccc', background: '#fff', maxWidth: '100%', boxSizing: 'border-box' }
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' }}>
      <label style={{ ...caja, opacity: entregado ? 0.55 : 1 }}>
        🚚 Entregar el {entregado ? '(ya entregado)' : ''}
        <input type="date" value={entrega || ''} onChange={e => onChange('entrega_para', e.target.value)} style={input} />
      </label>
      <label style={{ ...caja, opacity: pagado ? 0.55 : 1 }}>
        💵 Cobrar el {pagado ? '(ya pagado)' : ''}
        <input type="date" value={cobro || ''} onChange={e => onChange('cobro_para', e.target.value)} style={input} />
      </label>
    </div>
  )
}

// Casillas independientes: cada una (menos la primera, "Pedido", que queda fija) se puede marcar
// o desmarcar en cualquier orden -- así se puede corregir "entregado sin pagar" o al revés.
// El abono (anticipo) aparece mientras no esté marcado el segundo paso (Pagado).
function StatusChecklist({ steps, values, onToggle, disabled, anticipo, onAnticipoSave }) {
  const showAnticipo = typeof anticipo === 'number' && onAnticipoSave && !values[steps[1].key]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, textAlign: 'left' }}>
      {steps.map((s, i) => {
        const locked = i === 0
        const checked = locked ? true : !!values[s.key]
        return (
          <label key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 4, opacity: locked ? 0.65 : 1 }}>
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled || locked}
              onChange={() => onToggle(s.key, !values[s.key])}
            />
            {s.label}
          </label>
        )
      })}
      {showAnticipo && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 2 }} title="Cuánto te han abonado sin haber pagado todavía el total">
          <span style={{ fontSize: 10, opacity: 0.8 }}>Abono $</span>
          <input
            type="number" step="0.01" defaultValue={anticipo || ''} placeholder="0"
            disabled={disabled}
            onBlur={e => onAnticipoSave(Number(e.target.value) || 0)}
            style={{ width: 46, fontSize: 10 }}
          />
        </label>
      )}
    </div>
  )
}

export { FechasPrevistas, StatusChecklist }
