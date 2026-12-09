import { createPortal } from 'react-dom'

export default function LabelQtyModal(props) {
  const {
    clearLabels, closeLabelModal, downloadLabelsPDF, downloadLabelsPPTX, galleryVisibleRef,
    labelBulk, labelItemsList, labelNameQuantities, labelQtyModalOpen, labelQuantities,
    markAllPlacedForSelected, pendingLabelAction, printLabels, requireRealPlantIds,
    selectAllLabels, selectedLabels, setLabelBulk, setLabelNameQuantities,
    setLabelQtyModalOpen, setLabelQuantities, setPendingLabelAction, toggleLabelSelect,
  } = props

  return (
    labelQtyModalOpen && createPortal(
      (() => {
        const items = labelItemsList().filter(p => selectedLabels.has(p.id))
        const isPdf = pendingLabelAction === 'pdf'
        const idOf = id => labelQuantities[id] ?? 1
        const nameOf = id => labelNameQuantities[id] ?? 1
        const totalId = items.reduce((sum, p) => sum + idOf(p.id), 0)
        const totalName = items.reduce((sum, p) => sum + nameOf(p.id), 0)
        // Hojas A4 y metros cuadrados (mismas medidas, separaciones y margen de 3 mm que el PDF)
        const idPerPage = Math.floor((210 - 6 + 5) / (50 + 5)) * Math.floor((297 - 6 + 5) / (60 + 5))
        const namePerPage = Math.floor((210 - 6 + 1.5) / (65 + 1.5)) * Math.floor((297 - 6 + 2) / (10 + 2))
        const hojasId = totalId > 0 ? Math.ceil(totalId / idPerPage) : 0
        const hojasName = totalName > 0 ? Math.ceil(totalName / namePerPage) : 0
        const hojas = hojasId + hojasName
        const m2Etiquetas = totalId * 0.05 * 0.06 + totalName * 0.065 * 0.01
        const m2Papel = hojas * 0.21 * 0.297
        const fmtM2 = v => v.toLocaleString('es-EC', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
        const stepBtn = { width: 28, height: 34, minHeight: 0, padding: 0, border: 'none', background: '#F3ECDD', boxShadow: 'none', borderRadius: 0, fontSize: 12, color: '#5B4636', cursor: 'pointer', flex: '0 0 auto' }
        // Contador con flechitas: ▼ baja, ▲ sube (también se puede escribir el número)
        const stepper = (value, min, onChange) => (
          <span style={{ display: 'inline-flex', alignItems: 'stretch', width: 94, border: '1px solid #d8cfb8', borderRadius: 8, overflow: 'hidden', background: '#fff', flex: '0 0 auto' }}>
            <button type="button" aria-label="Menos" onClick={() => onChange(Math.max(min, value - 1))} style={stepBtn}>▼</button>
            <input
              type="number"
              inputMode="numeric"
              className="stepper-input"
              min={min}
              value={value}
              onChange={e => onChange(Math.max(min, Math.floor(Number(e.target.value) || 0)))}
              style={{ flex: 1, minWidth: 0, width: 36, textAlign: 'center', border: 'none', outline: 'none', padding: 0, minHeight: 0, boxShadow: 'none', background: 'transparent', fontSize: 15 }}
            />
            <button type="button" aria-label="Más" onClick={() => onChange(value + 1)} style={stepBtn}>▲</button>
          </span>
        )
        const aplicarATodas = (tipo, v) => {
          setLabelBulk(b => ({ ...b, [tipo]: v }))
          if (tipo === 'id') setLabelQuantities(prev => { const next = { ...prev }; items.forEach(p => { next[p.id] = v }); return next })
          else setLabelNameQuantities(prev => { const next = { ...prev }; items.forEach(p => { next[p.id] = v }); return next })
        }
        const colHead = txt => <span style={{ width: 94, textAlign: 'center', fontSize: 12, fontWeight: 700, color: '#7a7060', flex: '0 0 auto' }}>{txt}</span>
        return (
          <div
            className="admin-sheet-overlay"
            onClick={() => closeLabelModal()}
            style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <style>{`.stepper-input::-webkit-outer-spin-button,.stepper-input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}.stepper-input{-moz-appearance:textfield}`}</style>
            <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460, width: '100%', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
              <div className="free-note-modal-header">
                <h4>🔖 Etiquetas ({items.length})</h4>
                <button type="button" className="modal-close-btn" onClick={() => closeLabelModal()}>✕</button>
              </div>

              {/* Formato (PDF o PowerPoint) y selección rápida */}
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '2px 2px 8px' }}>
                <div style={{ display: 'inline-flex', border: '1px solid #d8cfb8', borderRadius: 10, overflow: 'hidden' }}>
                  {[['pdf', '📄 PDF'], ['pptx', '📽️ PowerPoint']].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setPendingLabelAction(k)}
                      style={{ padding: '6px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.2, border: 'none', borderRadius: 0, boxShadow: 'none', background: pendingLabelAction === k ? '#E8F1E0' : '#fff', fontWeight: pendingLabelAction === k ? 700 : 500, color: '#5B4636' }}>
                      {l}
                    </button>
                  ))}
                </div>
                <span style={{ flex: 1 }} />
                <button type="button" onClick={() => selectAllLabels(galleryVisibleRef.current)} style={{ padding: '6px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }}>☑ Todas</button>
                <button type="button" onClick={() => clearLabels()} style={{ padding: '6px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }}>🧹 Limpiar</button>
              </div>

              {/* Encabezados de las columnas: aquí se dice una sola vez qué es cada número */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '2px 2px 4px' }}>
                {isPdf ? (<>{colHead('🆔 Identificación')}{colHead('🔖 Etiqueta')}</>) : colHead('📽️ Copias')}
                <span style={{ width: 28, flex: '0 0 auto' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 2px 8px', borderBottom: '2px solid #E8DFC8' }}>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>Todas ({items.length})</span>
                {isPdf ? (
                  <>
                    {stepper(labelBulk.id ?? 1, 0, v => aplicarATodas('id', v))}
                    {stepper(labelBulk.name ?? 1, 0, v => aplicarATodas('name', v))}
                  </>
                ) : stepper(labelBulk.id ?? 1, 1, v => aplicarATodas('id', v))}
                <span style={{ width: 28, flex: '0 0 auto' }} />
              </div>

              <p style={{ margin: '0 2px 6px', fontSize: 12, color: '#7a7060' }}>
                🏷️ Cada planta lleva su <b>código fijo</b> (ej. AMA-017), el mismo que se imprime en la etiqueta.
              </p>
              <div style={{ overflowY: 'auto', padding: '2px 2px' }}>
                {items.length === 0 && <p className="status-msg">No hay plantas en la lista.</p>}
                {[...items].sort((a, b) => String(a.codigo || '~').localeCompare(String(b.codigo || '~'), 'es', { numeric: true, sensitivity: 'base' })).map(p => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 2px', borderBottom: '1px solid #eee' }}>
                    <span title="Código de la planta" style={{ flex: '0 0 auto', minWidth: 62, textAlign: 'center', padding: '4px 6px', borderRadius: 10, background: '#FFF1CC', border: '1px solid #E6C76A', color: '#6b4f00', fontWeight: 800, fontSize: 13, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
                      {p.codigo || '·'}
                    </span>
                    {p.image_url ? (
                      <img src={p.image_url} alt="" loading="lazy" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} />
                    ) : (
                      <div style={{ width: 40, height: 40, borderRadius: 8, flexShrink: 0, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: '#bbb' }}>🌱</div>
                    )}
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.name}</span>
                    {isPdf ? (
                      <>
                        {stepper(idOf(p.id), 0, v => setLabelQuantities(prev => ({ ...prev, [p.id]: v })))}
                        {stepper(nameOf(p.id), 0, v => setLabelNameQuantities(prev => ({ ...prev, [p.id]: v })))}
                      </>
                    ) : stepper(idOf(p.id), 1, v => setLabelQuantities(prev => ({ ...prev, [p.id]: v })))}
                    <button type="button" aria-label="Quitar de la lista" title="Quitar de la lista" onClick={() => toggleLabelSelect(p.id)}
                      style={{ width: 28, flex: '0 0 auto', border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer' }}>✕</button>
                  </div>
                ))}
              </div>

              {isPdf && (
                <p style={{ margin: '8px 2px 0', fontSize: 13, color: '#5a5040', fontWeight: 600 }}>
                  {items.length} planta{items.length === 1 ? '' : 's'} · {totalId} identificaciones · {totalName} etiquetas
                </p>
              )}
              {isPdf && (
                <p style={{ margin: '2px 2px 0', fontSize: 12, color: '#7a7060' }}>
                  📐 {hojas} hoja{hojas === 1 ? '' : 's'} A4 · papel {fmtM2(m2Papel)} m² · solo etiquetas {fmtM2(m2Etiquetas)} m²
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => closeLabelModal()}>Cerrar</button>
                <button type="button" disabled={items.length === 0} onClick={() => { const ids = requireRealPlantIds(); if (ids.length) markAllPlacedForSelected(ids) }}>✅ Marcar todo colocado</button>
                <button
                  type="button"
                  className="save-note-btn-inline"
                  disabled={items.length === 0}
                  onClick={() => {
                    setLabelQtyModalOpen(false)
                    setLabelBulk({ id: null, name: null })
                    if (pendingLabelAction === 'print') printLabels()
                    if (pendingLabelAction === 'pdf') downloadLabelsPDF(labelItemsList())
                    if (pendingLabelAction === 'pptx') downloadLabelsPPTX(labelItemsList())
                  }}
                >
                  {isPdf ? '📄 Construir PDF' : '📽️ Construir PowerPoint'}
                </button>
              </div>
            </div>
          </div>
        )
      })(),
      document.body
    )
  ) || null
}
