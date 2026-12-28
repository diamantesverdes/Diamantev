import { createPortal } from 'react-dom'
import { NoteVideo } from '../components/NoteVideo'
import { entregadoDe, pagadoDe } from '../utils/estados'
import { formatBlockDate, money } from '../utils/formato'
import { localDateISO } from '../utils/fechas'
import { renderMoneyCard } from '../utils/ventas'
import { seedBatchRawName } from '../utils/semillas'

export default function SeedSheetModal(props) {
  const {
    addSeedBatchPhoto, anotarGerminacion, assignableCategories, categories, decrementos,
    openSbNote, plants, renderVentasConEstado, seedBatchEvents, seedBatches, seedSheetId,
    seedSheetMenuOpen, seedSheetSection, sellSeedBatch, intercambioItems, sembrarSemillas, setIngresosSubTab,
    setReplanteoForm, setSeedSheetId, setSeedSheetMenuOpen, setSeedSheetSection,
    setSeedVentasFilter, setView, toggleDecrementoFlag, toggleSeedBatchEnVenta,
    updateDecrementoAnticipo, updateSeedBatchField, ventaLotes,
  } = props

  return (
    seedSheetId && (() => {
      const sb = seedBatches.find(b => b.id === seedSheetId)
      if (!sb) return null
      const closeSheet = () => { setSeedSheetId(null); setSeedSheetMenuOpen(false); setSeedSheetSection('resumen') }
      const goSection = sec => { setSeedSheetSection(sec); setSeedSheetMenuOpen(false); if (sec === 'ventas') setSeedVentasFilter('all') }
      const blocks = Array.isArray(sb.content_blocks) ? sb.content_blocks : []
      const fotosDelLote = [
        ...blocks.filter(b => b && b.type === 'photo' && b.url).map(b => b.url),
        ...seedBatchEvents.filter(ev => ev.seed_batch_id === sb.id && ev.photo_url).map(ev => ev.photo_url),
      ]
      const cat = categories.find(c => c.id === sb.category_id)
      const plantaOrigen = plants.find(p => p.id === sb.plant_id)
      const stockSb = Number(sb.stock) || 0
      const ventasDelLote = decrementos
        .filter(d => d.seed_batch_id === sb.id)
        .map(d => {
          const lote = d.lote_id ? ventaLotes.find(vl => vl.id === d.lote_id) : null
          return { id: d.id, busyId: d.id, d, toggle: (flag, val) => toggleDecrementoFlag(d, flag, val), saveAnticipo: val => updateDecrementoAnticipo(d, val), cantidad: Number(d.quantity) || 0, cliente: lote?.cliente || '', numero: lote?.numero, fecha: d.created_at, motivo: d.motivo, unit_price: Number(d.unit_price) || 0, pagado: pagadoDe(d), entregado: entregadoDe(d), anticipo: Number(d.anticipo) || 0 }
        })
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
      const totalVendidas = ventasDelLote.reduce((sum, v) => sum + v.cantidad, 0)
      const entregadasQty = ventasDelLote.filter(v => v.entregado).reduce((sum, v) => sum + v.cantidad, 0)
      const porEntregarQty = totalVendidas - entregadasQty
      const compradasQty = Number(sb.cantidad_semillas) || 0
      const sembradasQty = Number(sb.sembradas) || 0
      // Intercambios con semillas de este lote: lo recibido suma y lo entregado resta
      const itemsInt = (intercambioItems || []).filter(x => String(x.seed_batch_id) === String(sb.id))
      const intRecibidas = itemsInt.filter(x => x.direccion === 'recibido').reduce((t, x) => t + (Number(x.quantity) || 0), 0)
      const intEntregadas = itemsInt.filter(x => x.direccion === 'entregado').reduce((t, x) => t + (Number(x.quantity) || 0), 0)
      const deberianQuedar = compradasQty + intRecibidas - totalVendidas - intEntregadas - sembradasQty
      const stockNoCoincide = compradasQty > 0 && deberianQuedar !== stockSb
      const vendidoSb = ventasDelLote.reduce((sum, v) => sum + v.cantidad * v.unit_price, 0)
      const cobradoSb = ventasDelLote.reduce((sum, v) => sum + (v.pagado ? v.cantidad * v.unit_price : (v.anticipo || 0)), 0)
      const costoTotal = (Number(sb.costo) || 0) + (Number(sb.envio1) || 0) + (Number(sb.envio2) || 0) + (Number(sb.varios) || 0)
      return createPortal(
        <div className="admin-sheet-overlay" onClick={closeSheet} style={{ position: 'fixed', inset: 0, zIndex: 3000 }}>
          <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', borderRadius: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div className="free-note-modal-header" style={{ flexShrink: 0 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <button type="button" onClick={() => setSeedSheetMenuOpen(o => !o)}>☰</button>
                <h4>🌰 {seedBatchRawName(sb)}</h4>
              </div>
              <button type="button" className="modal-close-btn" onClick={closeSheet}>✕</button>
            </div>

            {seedSheetMenuOpen && (
              <>
                <div className="photo-modal-menu-overlay" onClick={() => setSeedSheetMenuOpen(false)} />
                <div className="photo-modal-side-menu">
                  <button type="button" onClick={() => goSection('resumen')}>🌰 Resumen</button>
                  <button type="button" onClick={() => goSection('fotos')}>🖼️ Fotos ({fotosDelLote.length})</button>
                  <button type="button" onClick={() => goSection('notas')}>📓 Notas ({blocks.length})</button>
                  <button type="button" onClick={() => goSection('compras')}>📦 Compras</button>
                  <button type="button" onClick={() => goSection('ventas')}>🛒 Ventas ({ventasDelLote.length})</button>
                </div>
              </>
            )}

            <div className="free-note-sheet" style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
              {seedSheetSection === 'resumen' && (
                <div className="historial-block">
                  {fotosDelLote[0] && <img src={fotosDelLote[0]} alt={seedBatchRawName(sb)} style={{ width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 10, marginBottom: 8 }} />}
                  <p className="historial-entry">{cat ? `${cat.emoji} ${cat.name}` : 'Sin categoría'} · {sb.origen === 'cosecha' ? `Cosecha de ${plantaOrigen?.name || 'planta'}` : `Compra${sb.proveedor ? ` a ${sb.proveedor}` : ''}`}</p>
                  <p className="historial-entry">
                    <strong>Nombre:</strong>{' '}
                    <input key={`${sb.id}-${seedBatchRawName(sb)}`} defaultValue={seedBatchRawName(sb)} aria-label="Nombre del lote"
                      onBlur={e => { const v = e.target.value.trim(); if (v && v !== seedBatchRawName(sb)) updateSeedBatchField(sb.id, 'nombre', v) }}
                      style={{ width: '100%', boxSizing: 'border-box', marginTop: 4 }} />
                  </p>
                  <p className="historial-entry">
                    <strong>Categoría:</strong>{' '}
                    <select value={sb.category_id || ''} onChange={e => updateSeedBatchField(sb.id, 'category_id', e.target.value || null)}>
                      <option value="">Sin categoría</option>
                      {assignableCategories().map(c => (
                        <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                      ))}
                    </select>
                  </p>
                  <p className="historial-entry"><strong>Stock:</strong> {stockSb} semillas · <strong>Precio:</strong> {sb.price ? `$${Number(sb.price).toFixed(2)}` : 'sin precio'}</p>
                  <p className="historial-entry">
                    <strong>Vendidas:</strong> {totalVendidas}{totalVendidas > 0 ? ` (${entregadasQty} entregadas, ${porEntregarQty} por entregar)` : ''}
                    {sembradasQty > 0 ? ` · Sembradas: ${sembradasQty}` : ''} · <strong>Estado:</strong> {sb.estado}
                  </p>
                  {compradasQty > 0 && (
                    <p className="historial-entry" style={stockNoCoincide ? { color: '#b03434', fontWeight: 600 } : undefined}>
                      🧮 Compradas: {compradasQty} − Vendidas: {totalVendidas}{sembradasQty > 0 ? ` − Sembradas: ${sembradasQty}` : ''} {intRecibidas > 0 ? ` + intercambios: ${intRecibidas}` : ''}{intEntregadas > 0 ? ` − entregadas en intercambio: ${intEntregadas}` : ''} = deberían quedar {deberianQuedar} · Stock guardado: {stockSb}
                      {stockNoCoincide && ' ⚠️ no coincide — revisa el campo "Stock semillas" en Ingresos → Semillas (puede que se haya escrito a mano en algún momento)'}
                    </p>
                  )}
                  {renderMoneyCard({ vendido: vendidoSb, cobrado: cobradoSb, comprado: costoTotal, extra: stockSb > 0 && sb.price ? <div style={{ fontSize: 12.5 }}>📦 Stock restante: {stockSb} × {money(sb.price)} = {money(stockSb * Number(sb.price))} (si se vende todo)</div> : null })}
                  {(() => {
                    const reps = blocks.filter(b => b && b.kind === 'replanteo').sort((a, b) => new Date(b.at) - new Date(a.at))
                    if (reps.length === 0) return null
                    return (
                      <div style={{ margin: '8px 0', padding: 8, background: '#f3f8ee', borderRadius: 8 }}>
                        <strong>🪴 Replanteos</strong>
                        {reps.map((b, i) => (
                          <p key={i} className="historial-entry" style={{ margin: '4px 0 0' }}>
                            <span style={{ color: '#8a8a7a', fontSize: 11.5 }}>{new Date(b.at).toLocaleDateString()}</span> · {b.content.replace(/^🪴 Replanteo — /, '')}
                          </p>
                        ))}
                      </div>
                    )
                  })()}
                  <p className="historial-empty">Al guardar una venta con este lote, el stock se descuenta del lote. Cuando ya sean plantitas, usa 🪴 Convertir en planta en Ingresos → Semillas.</p>
                  <div className="admin-item-actions" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => sellSeedBatch(sb)} disabled={stockSb <= 0}>
                      {stockSb <= 0 ? '🛒 Sin stock' : '🛒 Vender'}
                    </button>
                    <button type="button" onClick={() => sembrarSemillas(sb)} disabled={stockSb <= 0}>🌱 Sembrar semillas</button>
                    <button type="button" onClick={() => anotarGerminacion(sb)}>🌿 Anotar germinación</button>
                    <button type="button" onClick={() => setReplanteoForm({ batchId: sb.id, fecha: localDateISO(), texto: '', file: null })}>🪴 Replanteo</button>
                    <label className="icon-btn-text" style={{ cursor: 'pointer' }}>
                      📷 Agregar foto
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { addSeedBatchPhoto(sb, e.target.files[0]); e.target.value = '' }} />
                    </label>
                    {sb.en_venta && (
                      <button type="button" onClick={() => { toggleSeedBatchEnVenta(sb, false); closeSheet() }} className="danger">
                        Quitar de la venta
                      </button>
                    )}
                  </div>
                </div>
              )}

              {seedSheetSection === 'fotos' && (
                <div className="historial-block">
                  <h4>🖼️ Fotos</h4>
                  {fotosDelLote.length === 0 ? (
                    <p className="historial-empty">Todavía no hay fotos. Usa "📷 Agregar foto" en Resumen o en Ingresos → Semillas.</p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
                      {fotosDelLote.map((url, i) => <img key={i} src={url} alt="" style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 8 }} />)}
                    </div>
                  )}
                </div>
              )}

              {seedSheetSection === 'notas' && (
                <div className="historial-block">
                  <h4>📓 Notas de seguimiento</h4>
                  {blocks.length === 0 ? (
                    <p className="historial-empty">Sin notas todavía.</p>
                  ) : (
                    blocks.map((b, i) => (
                      <div key={i} className="note-sheet-block">
                        {(b.at || b.type === 'text') && (
                          <div style={{ fontSize: 11.5, color: '#8a8a7a', marginBottom: 2 }}>
                            {formatBlockDate(b.at)}{b.editedAt ? ' · editado' : ''}
                          </div>
                        )}
                        {b.type === 'text' && <p>{b.content}</p>}
                        {b.type === 'photo' && b.url && <img src={b.url} alt="" className="note-sheet-photo" />}
                        {b.type === 'video' && b.url && <NoteVideo src={b.url} className="note-video" />}
                      </div>
                    ))
                  )}
                  <button type="button" style={{ marginTop: 8 }} onClick={() => { closeSheet(); setView('ingresos'); setIngresosSubTab('semillas'); openSbNote(sb) }}>
                    ✏️ Editar notas
                  </button>
                </div>
              )}

              {seedSheetSection === 'compras' && (
                <div className="historial-block">
                  <h4>📦 Compra</h4>
                  <p className="historial-entry">{sb.origen === 'cosecha' ? `Cosecha de ${plantaOrigen?.name || 'planta'}` : `Compra${sb.proveedor ? ` a ${sb.proveedor}` : ''}`}</p>
                  <p className="historial-entry">Fecha: {sb.fecha ? new Date(sb.fecha + 'T00:00:00').toLocaleDateString() : '—'}</p>
                  <p className="historial-entry" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    Semillas del lote:
                    <input
                      type="number" step="1" min="0" defaultValue={sb.cantidad_semillas}
                      onBlur={e => updateSeedBatchField(sb.id, 'cantidad_semillas', Number(e.target.value) || 0)}
                      style={{ width: 60 }}
                    />
                    · Stock actual: {stockSb}
                  </p>
                  <p style={{ fontSize: 11.5, color: '#8a8a7a', margin: '0 0 6px' }}>
                    Esta cantidad no cambia el stock por sí sola; solo se usa para la cuenta de "deberían quedar" de más abajo.
                  </p>
                  <p className="historial-entry">Costo: ${(Number(sb.costo) || 0).toFixed(2)} · Envío 1: ${(Number(sb.envio1) || 0).toFixed(2)} · Envío 2: ${(Number(sb.envio2) || 0).toFixed(2)} · Varios: ${(Number(sb.varios) || 0).toFixed(2)}</p>
                  <p className="historial-entry"><strong>Total comprado: ${costoTotal.toFixed(2)}</strong></p>
                  {renderMoneyCard({ vendido: vendidoSb, cobrado: cobradoSb, comprado: costoTotal })}
                </div>
              )}

              {seedSheetSection === 'ventas' && (
                <div className="historial-block">
                  <h4>🛒 Ventas</h4>
                  {ventasDelLote.length > 0 && renderMoneyCard({ vendido: vendidoSb, cobrado: cobradoSb, comprado: costoTotal })}
                  {renderVentasConEstado(ventasDelLote)}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )
    })()
  ) || null
}
