import { createPortal } from 'react-dom'
import { INT_ESTADOS, folioInt } from '../utils/intercambios'
import { NoteVideo, agregarEnlaceVideo } from '../components/NoteVideo'
import { StatusChecklist } from '../components/StatusChecklist'
import { entregadoDe, pagadoDe, recibidoDe } from '../utils/estados'
import { faltaInfo, plantasPosiblementeRepetidas } from '../utils/plantas'
import { formatBlockDate, money } from '../utils/formato'
import { invCompraFields } from '../utils/datos'
import { localDateISO } from '../utils/fechas'
import { loteProration } from '../utils/ventas'
import { traerSeguimientoSemillas } from '../utils/semillas'

export default function PlantModal(props) {
  const {
    abrirAlbumPlanta, abrirHistorialStock, addFloracion, addPupRegistro, addRetroCompra,
    addStockLog, approvingIds, assignableCategories, causaMovimiento, compras,
    corregirStockAlCuadre, createCategoryForPlantInv, customFloracionDate, customPupDate,
    decrementos, deleteFloracion, deletePlant, deletePlantNote, deletePup, deleteStockLog,
    dupIgnorados, editarMotivoMovimiento, floraciones, hijosEnDesarrollo, ignorarRepetida,
    inlineNewCategoryEmoji, inlineNewCategoryName, intercambioItems, intercambios, loadData,
    lotes, mergeBusy, mixRows, moverPupsAStock, moverPupsCantidad, newPupCantidad,
    openEditPlantNote, openNewPlantNote, orders, photoModalIndex, photoModalMenuOpen,
    photoModalPlantId, photoModalSection, photoModalSheetRef, plantInv, plantInvBase,
    plantInvDraft, plantInvMsg, plantNotes, plants, pups, renderVentasConEstado,
    retroCompraForm, savePlantInv, savingPlantInv, seedBatchEvents, seedBatches,
    setCustomFloracionDate, setCustomPupDate, setInlineNewCategoryEmoji,
    setInlineNewCategoryName, setIntEstadoFilter, setIntSearch, setMixRows,
    setMoverPupsCantidad, setNewPupCantidad, setPhotoEditorJob, setPhotoModalIndex,
    setPhotoModalMenuOpen, setPhotoModalPlantId, setPhotoModalSection, setPlantInvDraft,
    setRetroCompraForm, setSeedVentasFilter, setShowCustomFloracionDate,
    setShowCustomPupDate, setShowInlineNewCategory, setShowMoverPupsForm,
    setShowRetroCompraForm, setStockHist, setStockLogCantidad, setStockLogMotivo,
    setStockLogShowHistorial, setStockLogShowPerdida, setView, sharePlantNote, sharingNotes,
    showCustomFloracionDate, showCustomPupDate, showInlineNewCategory, showMoverPupsForm,
    showRetroCompraForm, splitMix, splittingMix, stockHist, stockLog, stockLogCantidad,
    stockLogMotivo, stockLogShowHistorial, stockLogShowPerdida, swapPlantCover,
    toggleCompraFlag, toggleDecrementoFlag, toggleOrderFlag, unirPlantaRepetida,
    updateCompraAnticipo, updateDecrementoAnticipo, updateOrderAnticipo,
    updatePlantDescription, updatePlantDiscount, updatePlantExtraImage, updatePlantHeight,
    updatePlantImage, updatePlantName, updatePlantVideo, updatePrice, ventaLotes,
  } = props

  return (
    photoModalPlantId && (() => {
      const p = plants.find(pl => pl.id === photoModalPlantId)
      if (!p) return null
      const notesForPlant = plantNotes.filter(n => n.plant_id === p.id)
      const nameNormalized = p.name.trim().toLowerCase()
      const comprasDeEstaPlanta = compras
        .filter(c => c.plant_id === p.id || (!c.plant_id && c.plant_name && c.plant_name.trim().toLowerCase() === nameNormalized))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      const ventasWebDeEstaPlanta = orders.flatMap(o =>
        (o.order_items || [])
          .filter(it => it.plant_id === p.id)
          .map(it => ({ id: `o-${o.id}-${it.id}`, busyId: o.id, cantidad: Number(it.quantity) || 0, cliente: o.customer_name, fecha: o.created_at, motivo: null, pagado: pagadoDe(o), entregado: entregadoDe(o), anticipo: Number(o.anticipo) || 0, unit_price: Number(it.price ?? p.price) || 0, numero: null, toggle: (flag, val) => toggleOrderFlag(o, flag, val), saveAnticipo: val => updateOrderAnticipo(o, val) }))
      )
      const ventasManualesDeEstaPlanta = decrementos
        .filter(d => d.plant_id === p.id)
        .map(d => ({ id: `d-${d.id}`, busyId: d.id, cantidad: Number(d.quantity) || 0, cliente: d.lote_id ? (ventaLotes.find(vl => vl.id === d.lote_id)?.cliente || '') : '', numero: d.lote_id ? ventaLotes.find(vl => vl.id === d.lote_id)?.numero : null, fecha: d.created_at, motivo: d.motivo, pagado: pagadoDe(d), entregado: entregadoDe(d), anticipo: Number(d.anticipo) || 0, unit_price: Number(d.unit_price) || 0, toggle: (flag, val) => toggleDecrementoFlag(d, flag, val), saveAnticipo: val => updateDecrementoAnticipo(d, val) }))
      const ventasDeEstaPlanta = [...ventasWebDeEstaPlanta, ...ventasManualesDeEstaPlanta]
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
      const vendidoP = ventasDeEstaPlanta.reduce((sum, v) => sum + v.cantidad * v.unit_price, 0)
      const cobradoP = ventasDeEstaPlanta.reduce((sum, v) => sum + (v.pagado ? v.cantidad * v.unit_price : (v.anticipo || 0)), 0)
      // Compras con su total real (incluye la parte proporcional de envíos y varios de cada compra)
      const comprasConTotal = comprasDeEstaPlanta.map(c => {
        const loteC = lotes.find(l => l.id === c.lote_id)
        let total = (Number(c.unit_cost) || 0) * (Number(c.quantity) || 0)
        if (loteC) {
          const { lineas } = loteProration(loteC, compras.filter(x => x.lote_id === loteC.id))
          const lp = lineas.find(x => x.id === c.id)
          if (lp) total = lp._lineTotal
        }
        return { ...c, _total: total, _lote: loteC }
      })
      const compradoP = comprasConTotal.reduce((sum, c) => sum + c._total, 0)
      const floracionesDeEstaPlanta = floraciones.filter(f => f.plant_id === p.id)
      const pupsDeEstaPlanta = pups.filter(x => x.plant_id === p.id).sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
      const hijosDisponibles = hijosEnDesarrollo(p.id)
      const posiblesRepetidas = plantasPosiblementeRepetidas(p, plants).filter(x => !dupIgnorados.includes([String(p.id), String(x.id)].sort().join('|')))
      const stockLogDeEstaPlanta = stockLog.filter(x => x.plant_id === p.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      const sembradasTotal = stockLogDeEstaPlanta.filter(x => x.tipo === 'sembrado').reduce((sum, x) => sum + (Number(x.cantidad) || 0), 0)
      const perdidasTotal = stockLogDeEstaPlanta.filter(x => x.tipo === 'perdido').reduce((sum, x) => sum + (Number(x.cantidad) || 0), 0)
      // Cuadre del stock: lo comprado (más hijos pasados a stock) menos todo lo que salió
      const cuadreCompradas = compras
        .filter(c => c.plant_id === p.id || (!c.plant_id && c.plant_name && c.plant_name.trim().toLowerCase() === p.name.trim().toLowerCase()))
        .reduce((sum, c) => sum + (Number(c.quantity) || 0), 0)
      const cuadreHijos = pups.filter(x => x.plant_id === p.id && x.tipo === 'movido').reduce((sum, x) => sum + (Number(x.cantidad) || 0), 0)
      const cuadreVentasWeb = orders
        .filter(o => o.status !== 'cancelada')
        .reduce((sum, o) => sum + (o.order_items || []).filter(it => it.plant_id === p.id).reduce((s2, it) => s2 + (Number(it.quantity) || 0), 0), 0)
      const cuadreSalidasManuales = decrementos
        .filter(d => d.plant_id === p.id && ventaLotes.find(vl => vl.id === d.lote_id)?.status !== 'cancelada')
        .reduce((sum, d) => sum + (Number(d.quantity) || 0), 0)
      const cuadreSalidas = cuadreVentasWeb + cuadreSalidasManuales
      // intercambios: lo recibido solo cuenta cuando está Establecida; lo entregado siempre sale
      const cuadreIntRecibidas = intercambioItems.filter(x => String(x.plant_id) === String(p.id) && x.direccion === 'recibido' && x.estado === 'establecida').reduce((sum, x) => sum + (Number(x.quantity) || 0), 0)
      const cuadreIntEntregadas = intercambioItems.filter(x => String(x.plant_id) === String(p.id) && x.direccion === 'entregado').reduce((sum, x) => sum + (Number(x.quantity) || 0), 0)
      const cuadreDeberian = cuadreCompradas + cuadreHijos + cuadreIntRecibidas - cuadreSalidas - cuadreIntEntregadas - sembradasTotal - perdidasTotal
      const cuadreStock = Number(p.stock) || 0
      // Resumen de la compra (así lo calcula la dueña): vendido + lo que queda a precio de venta − compra, más las sembradas a costo
      const qtyCompradaP = comprasConTotal.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0)
      const costoUnitP = qtyCompradaP > 0 ? compradoP / qtyCompradaP : 0
      const unidadesVendidasP = ventasDeEstaPlanta.reduce((sum, v) => sum + (Number(v.cantidad) || 0), 0)
      const precioPromP = unidadesVendidasP > 0 ? vendidoP / unidadesVendidasP : 0
      const precioStockP = Number(p.price) > 0 ? Number(p.price) : precioPromP
      const valorStockP = cuadreStock * precioStockP
      const gananciaCompraP = vendidoP + valorStockP - compradoP
      const valorSembradasP = sembradasTotal * costoUnitP
      const gananciaTotalP = gananciaCompraP + valorSembradasP
      const filaResumen = { margin: '3px 0' }
      const resumenCompra = (
        <div style={{ background: '#faf6ea', border: '1px solid #d9c9a0', borderRadius: 14, padding: '12px 14px', margin: '10px 0', fontSize: 14, color: '#4a3a2a', lineHeight: 1.5 }}>
          <div style={filaResumen}>🧾 <b>Compra:</b> {money(compradoP)} por {qtyCompradaP} u. <span style={{ color: '#7a7060' }}>({money(costoUnitP)} c/u)</span></div>
          <div style={filaResumen}>💰 <b>Vendidas:</b> {unidadesVendidasP} u. = {money(vendidoP)} <span style={{ color: '#7a7060' }}>(cobrado {money(cobradoP)} · por cobrar {money(vendidoP - cobradoP)})</span></div>
          <div style={filaResumen}>🌱 <b>Sembradas:</b> {sembradasTotal} · <b>Perdidas:</b> {perdidasTotal}</div>
          <div style={filaResumen}>📦 <b>Quedan:</b> {cuadreStock} u. × {money(precioStockP)} = {money(valorStockP)}</div>
          <div style={{ borderTop: '1px solid #d9c9a0', margin: '8px 0 4px' }} />
          <div style={filaResumen}>Ganancia de la compra: <b style={{ color: gananciaCompraP >= 0 ? '#2f6b3a' : '#a33' }}>{money(gananciaCompraP)}</b> <span style={{ color: '#7a7060' }}>({money(vendidoP)} + {money(valorStockP)} − {money(compradoP)})</span></div>
          {sembradasTotal > 0 && <div style={filaResumen}>+ Sembradas valoradas a costo: {sembradasTotal} × {money(costoUnitP)} = <b>{money(valorSembradasP)}</b></div>}
          <div style={{ ...filaResumen, fontSize: 16 }}>✅ <b>Ganancia total: <span style={{ color: gananciaTotalP >= 0 ? '#2f6b3a' : '#a33' }}>{money(gananciaTotalP)}</span></b></div>
        </div>
      )
      // Panel "Compra e inventario" (datos leídos de la BD al abrir el modal)
      const inv = plantInv && plantInv.plantId === p.id ? plantInv : null
      const invDraft = plantInvDraft && plantInvDraft.plantId === p.id ? plantInvDraft : null
      const invCompra = inv && invDraft ? inv.compras.find(c => String(c.id) === String(invDraft.compraId)) : null
      const invLote = invCompra && invCompra.lote_id ? inv.lotes.find(l => l.id === invCompra.lote_id) : null
      const invDirty = !!(invDraft && plantInvBase && JSON.stringify(invDraft) !== JSON.stringify(plantInvBase))
      const setInvDraft = patch => setPlantInvDraft(d => ({ ...d, ...patch }))
      const proveedoresSugeridos = [...new Set([...lotes.map(l => l.proveedor), ...compras.map(c => c.proveedor)].filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)))
      const invInputStyle = { width: '100%', boxSizing: 'border-box' }
      const invGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, margin: '6px 0' }
      const invField = (label, control, hint) => (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, color: '#5B4636' }}>
          {label}
          {control}
          {hint && <span style={{ fontSize: 11, color: '#888' }}>{hint}</span>}
        </label>
      )
      const slides = [
        { type: 'image', url: p.image_url, label: 'Foto 1', onUpload: f => updatePlantImage(p.id, f) },
        { type: 'image', url: p.extra_image_1, label: 'Foto 2', field: 'extra_image_1', onUpload: f => updatePlantExtraImage(p.id, 'extra_image_1', f) },
        { type: 'image', url: p.extra_image_2, label: 'Foto 3', field: 'extra_image_2', onUpload: f => updatePlantExtraImage(p.id, 'extra_image_2', f) },
        { type: 'image', url: p.extra_image_3, label: 'Foto 4', field: 'extra_image_3', onUpload: f => updatePlantExtraImage(p.id, 'extra_image_3', f) },
        { type: 'video', url: p.video_url, label: 'Video', onUpload: f => updatePlantVideo(p.id, f) },
      ]
      const current = slides[photoModalIndex] || slides[0]
      return createPortal(
        <div
          className="admin-sheet-overlay"
          onClick={() => { setPhotoModalPlantId(null); setPhotoModalMenuOpen(false); setPhotoModalSection('fotos') }}
          style={{ position: 'fixed', inset: 0, zIndex: 3000 }}
        >
          <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', borderRadius: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div className="free-note-modal-header" style={{ flexShrink: 0 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <button type="button" onClick={() => setPhotoModalMenuOpen(!photoModalMenuOpen)}>☰</button>
                <h4>{p.name}{p.codigo && <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#7a7060', letterSpacing: 0.5 }}>{p.codigo}</span>}</h4>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => { setPhotoModalPlantId(null); setPhotoModalMenuOpen(false); setPhotoModalSection('fotos') }}>✕</button>
            </div>

            {photoModalMenuOpen && (
              <>
                <div className="photo-modal-menu-overlay" onClick={() => setPhotoModalMenuOpen(false)} />
                <div className="photo-modal-side-menu">
                  <button type="button" onClick={() => { setPhotoModalSection('fotos'); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>🖼️ Fotos</button>
                  <button type="button" onClick={() => { setPhotoModalSection('notas'); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>📓 Notas ({notesForPlant.length})</button>
                  <button type="button" onClick={() => { setPhotoModalSection('compras'); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>📦 Compras</button>
                  <button type="button" onClick={() => { setPhotoModalSection('ventas'); setSeedVentasFilter('all'); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>🛒 Ventas</button>
                  <button type="button" onClick={() => { setPhotoModalSection('floraciones'); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>🌸 Floraciones</button>
                  <button type="button" onClick={() => { setPhotoModalSection('hijos'); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>🌱 Hijos</button>
                  <button type="button" onClick={() => { setPhotoModalSection('separar'); setMixRows([{ name: '', qty: '' }, { name: '', qty: '' }]); setPhotoModalMenuOpen(false); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>🔀 Separar mix</button>
                </div>
              </>
            )}

            <div ref={photoModalSheetRef} className="free-note-sheet" style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
              {photoModalSection === 'fotos' && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" onClick={() => setPhotoModalIndex((photoModalIndex + slides.length - 1) % slides.length)}>‹</button>
                    <div style={{ flex: 1, textAlign: 'center' }}>
                      {current.type === 'image' ? (
                        current.url ? <img src={current.url} alt={current.label} style={{ width: '100%', maxHeight: '55vh', objectFit: 'contain', borderRadius: 8 }} /> : <div className="no-img-sm" style={{ height: 200 }}>Sin foto</div>
                      ) : (
                        current.url ? <NoteVideo src={current.url} className="note-video" style={{ width: '100%', maxHeight: '55vh' }} /> : <div className="no-img-sm" style={{ height: 200 }}>Sin video</div>
                      )}
                      <div style={{ marginTop: 4, fontSize: 13, color: '#888' }}>{current.label} ({photoModalIndex + 1}/{slides.length})</div>
                      {current.type === 'video' ? (
                        <button type="button" onClick={() => agregarEnlaceVideo(url => current.onUpload(url))} style={{ display: 'inline-block', marginTop: 4, background: 'transparent', color: 'inherit', border: '1px solid #ccc' }}>
                          {current.url ? '🔗 Cambiar enlace del video' : '🔗 Pegar enlace del video'}
                        </button>
                      ) : (
                      <label className="file-label" style={{ display: 'inline-block', marginTop: 4, background: 'transparent', color: 'inherit', border: '1px solid #ccc' }}>
                        {current.url ? `Cambiar ${current.label}` : `Subir ${current.label}`}
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setPhotoEditorJob({ file: f, cb: current.onUpload }) }}
                        />
                      </label>
                      )}
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                        {current.type === 'image' && current.url && (
                          <a
                            href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(current.url)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="file-label"
                            style={{ display: 'inline-block', margin: '4px 0 0', background: 'transparent', color: 'inherit', border: '1px solid #ccc', textDecoration: 'none' }}
                          >
                            🔍 Google Lens
                          </a>
                        )}
                        {(() => {
                          const crudo = String((invDraft ? invDraft.albumUrl : p.album_url) || p.album_url || '').trim()
                          const albumLink = crudo ? (/^https?:\/\//i.test(crudo) ? crudo : 'https://' + crudo) : ''
                          return (
                            <a
                              href={albumLink || '#'}
                              target={albumLink ? '_blank' : undefined}
                              rel="noopener noreferrer"
                              onClick={albumLink ? undefined : e => { e.preventDefault(); abrirAlbumPlanta(p.id) }}
                              className="file-label"
                              style={{ display: 'inline-block', margin: '4px 0 0', background: 'transparent', color: 'inherit', border: '1px solid #ccc', textDecoration: 'none' }}
                            >
                              📷 Google Fotos
                            </a>
                          )
                        })()}
                      </div>
                      {current.type === 'image' && current.field && current.url && (
                        <div>
                          <button
                            type="button"
                            onClick={() => swapPlantCover(p.id, current.field)}
                            style={{ marginTop: 6, background: 'transparent', color: 'inherit', border: '1px solid #ccc', borderRadius: 6, padding: '6px 10px' }}
                          >
                            ⭐ Usar como portada
                          </button>
                        </div>
                      )}
                    </div>
                    <button type="button" onClick={() => setPhotoModalIndex((photoModalIndex + 1) % slides.length)}>›</button>
                  </div>

                  <div className="plant-quick-edit">
                    <input
                      key={p.id}
                      defaultValue={p.name}
                      placeholder="Nombre de la planta"
                      onBlur={e => updatePlantName(p.id, e.target.value)}
                      style={{ width: '100%', fontWeight: 700, fontSize: '1.05rem', marginBottom: 8 }}
                    />
                    {(() => {
                      const unidades = comprasConTotal.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0)
                      const costoSolo = comprasConTotal.reduce((sum, c) => sum + (Number(c.unit_cost) || 0) * (Number(c.quantity) || 0), 0)
                      const costoU = unidades > 0 ? costoSolo / unidades : null
                      const costoEnvioU = unidades > 0 ? compradoP / unidades : null
                      const desc = Number(p.discount_percent) || 0
                      const venta = Number(p.price) || 0
                      const conDesc = desc > 0 ? venta * (1 - desc / 100) : null
                      const celda = (titulo, valor, nota) => (
                        <div style={{ flex: '1 1 45%', minWidth: 120, background: '#faf6ec', border: '1px solid #e6dcc3', borderRadius: 8, padding: '6px 8px' }}>
                          <div style={{ fontSize: 11, color: '#7a7060' }}>{titulo}</div>
                          <div style={{ fontWeight: 700 }}>{valor == null ? '—' : money(valor)}</div>
                          {nota && <div style={{ fontSize: 10.5, color: '#8a8a7a' }}>{nota}</div>}
                        </div>
                      )
                      return (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                          {celda('💰 Costo (lo que pagué)', costoU, 'por unidad')}
                          {celda('🚚 Costo + envíos', costoEnvioU, 'por unidad')}
                          {celda('🏷️ Precio de venta', venta || null)}
                          {celda('🔻 Con descuento', conDesc, desc > 0 ? `−${desc}%` : 'sin descuento')}
                        </div>
                      )
                    })()}
                    <div className="plant-quick-edit-prices">
                      <label>Venta $<input type="number" step="0.01" defaultValue={p.price} onBlur={e => updatePrice(p.id, Number(e.target.value))} /></label>
                      <label>Altura: <input key={p.id} type="text" placeholder="ej: 90 cm" defaultValue={p.height || ''} onBlur={e => updatePlantHeight(p.id, e.target.value)} style={{ width: 80 }} /></label>
                      <label>Descuento: <input key={p.id} type="number" min="0" max="100" placeholder="0" defaultValue={p.discount_percent || ''} onBlur={e => updatePlantDiscount(p.id, e.target.value)} style={{ width: 60 }} />%</label>
                    </div>
                    <div className="plant-quick-edit-actions">
                      <button
                        type="button"
                        className="danger"
                        onClick={() => deletePlant(p.id, () => { setPhotoModalPlantId(null); setPhotoModalMenuOpen(false); setPhotoModalSection('fotos') })}
                      >
                        🗑️ Mover a la papelera
                      </button>
                    </div>
                  </div>

                  {posiblesRepetidas.map(x => {
                    const nC = compras.filter(c => c.plant_id === x.id).length
                    const nV = decrementos.filter(d => d.plant_id === x.id).length + orders.reduce((sum, o) => sum + (o.order_items || []).filter(it => it.plant_id === x.id).length, 0)
                    return (
                      <div key={x.id} className="plant-quick-edit" style={{ marginTop: 12, background: '#FFF3D6', border: '1px solid #E6C77A' }}>
                        <p style={{ margin: '0 0 6px', fontSize: 13, color: '#7a5200' }}>
                          ⚠️ <strong>Parece la misma planta:</strong> «{x.name}»{x.codigo ? ` (${x.codigo})` : ''} · stock {x.stock || 0} · {nC} compra{nC === 1 ? '' : 's'} · {nV} venta{nV === 1 ? '' : 's'}. Si son la misma, únelas para que las compras, ventas y el stock cuadren aquí.
                        </p>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button type="button" disabled={mergeBusy} onClick={() => unirPlantaRepetida(p, x)}>🔗 Unir en esta planta</button>
                          <button type="button" onClick={() => ignorarRepetida(p, x)}>No es la misma</button>
                        </div>
                      </div>
                    )
                  })}

                  <div className="plant-quick-edit" style={{ marginTop: 12 }}>
                    <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--sage-dark)' }}>
                      🌱 Hijos <span style={{ fontWeight: 400, color: '#7a7060' }}>· {hijosDisponibles} en desarrollo · stock {p.stock || 0}</span>
                    </h4>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input type="number" min="1" inputMode="numeric" placeholder="Cantidad" value={newPupCantidad} onChange={e => setNewPupCantidad(e.target.value)} style={{ width: 90 }} />
                      <button type="button" onClick={() => addPupRegistro(p.id, localDateISO(), newPupCantidad)}>🌱 Separé hijos hoy</button>
                      <button type="button" disabled={hijosDisponibles <= 0}
                        onClick={() => { setPhotoModalSection('hijos'); setShowMoverPupsForm(true); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>
                        ➡️ Pasar a stock
                      </button>
                    </div>
                    <p style={{ fontSize: 11, color: '#888', margin: '6px 0 0' }}>
                      Los hijos no suman al stock hasta que los pases a stock.{' '}
                      <button type="button" className="historial-link-btn" onClick={() => { setPhotoModalSection('hijos'); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}>
                        Ver historial ({pupsDeEstaPlanta.length})
                      </button>
                    </p>
                  </div>

                  <div className="plant-quick-edit" style={{ marginTop: 12 }}>
                    <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--sage-dark)' }}>
                      🌿 Siembra y pérdidas <span style={{ fontWeight: 400, color: '#7a7060' }}>· sembradas {sembradasTotal} · perdidas {perdidasTotal} · stock {p.stock || 0}</span>
                    </h4>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input type="number" min="1" inputMode="numeric" placeholder="Cantidad" value={stockLogCantidad} onChange={e => setStockLogCantidad(e.target.value)} style={{ width: 90 }} />
                      <button type="button" onClick={() => addStockLog(p, 'sembrado', stockLogCantidad)}>🌱 Sembré hoy</button>
                      <button type="button" onClick={() => setStockLogShowPerdida(v => !v)}>{stockLogShowPerdida ? '✕ Cancelar' : '💀 Se perdió'}</button>
                    </div>
                    {stockLogShowPerdida && (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                        <input type="text" placeholder="¿Por qué? (ej. se pudrió)" value={stockLogMotivo} onChange={e => setStockLogMotivo(e.target.value)} style={{ flex: 1, minWidth: 150 }} />
                        <button type="button" onClick={() => addStockLog(p, 'perdido', stockLogCantidad, stockLogMotivo)}>Confirmar pérdida</button>
                      </div>
                    )}
                    <p style={{ fontSize: 11, color: '#888', margin: '6px 0 0' }}>
                      Escribe la cantidad y toca el botón: se descuenta del stock total.{' '}
                      <button type="button" className="historial-link-btn" onClick={() => setStockLogShowHistorial(v => !v)}>
                        {stockLogShowHistorial ? 'Ocultar historial' : `Ver historial (${stockLogDeEstaPlanta.length})`}
                      </button>
                    </p>
                    <p style={{ fontSize: 12, margin: '8px 0 0', color: cuadreDeberian === cuadreStock ? '#2E6B47' : '#b06a00' }}>
                      🧮 Compradas {cuadreCompradas}{cuadreHijos > 0 ? ` + hijos ${cuadreHijos}` : ''}{cuadreIntRecibidas > 0 ? ` + intercambio ${cuadreIntRecibidas}` : ''} − vendidas/salidas {cuadreSalidas}{cuadreIntEntregadas > 0 ? ` − entregadas en intercambio ${cuadreIntEntregadas}` : ''} − sembradas {sembradasTotal} − perdidas {perdidasTotal} = deberían quedar {cuadreDeberian} · Stock guardado: {cuadreStock}
                      {cuadreDeberian !== cuadreStock ? ' ⚠️ No coincide: revisa las compras, ventas e intercambios de esta planta (o si está repetida con otro nombre).' : ' ✓'}
                    </p>
                    {cuadreDeberian !== cuadreStock && cuadreDeberian >= 0 && (
                      <button type="button" onClick={() => corregirStockAlCuadre(p, cuadreDeberian)} style={{ marginTop: 6 }}>
                        🧮 Corregir stock a {cuadreDeberian}
                      </button>
                    )}
                    <div style={{ marginTop: 8 }}>
                      <button type="button" className="historial-link-btn" onClick={() => (stockHist && stockHist.plantId === p.id ? setStockHist(null) : abrirHistorialStock(p.id))}>
                        {stockHist && stockHist.plantId === p.id ? 'Ocultar historial de stock' : '📜 Ver historial de stock'}
                      </button>
                      {stockHist && stockHist.plantId === p.id && (
                        stockHist.rows === null ? <p className="historial-empty">Cargando…</p>
                        : stockHist.error ? <p className="historial-empty">No se pudo leer el historial ({stockHist.error}). ¿Ya corriste el SQL plant_stock_history.sql en Supabase?</p>
                        : stockHist.rows.length === 0 ? <p className="historial-empty">Todavía no hay cambios registrados. Desde ahora cada cambio del stock quedará aquí.</p>
                        : (
                          <div style={{ marginTop: 6 }}>
                            {stockHist.rows.map(m => (
                              <div key={m.id} className="day-task-row" style={{ alignItems: 'flex-start' }}>
                                <span className="task-note" style={{ fontSize: 12, flex: 1 }}>
                                  <strong>{new Date(m.created_at).toLocaleString()}</strong> · {m.stock_antes} → {m.stock_despues} ({Number(m.delta) > 0 ? '+' : ''}{m.delta})<br />
                                  {m.motivo ? `📝 ${m.motivo}` : causaMovimiento(m)}
                                </span>
                                <button type="button" className="historial-link-btn" onClick={() => editarMotivoMovimiento(m)}>✏️ Motivo</button>
                              </div>
                            ))}
                            <p style={{ fontSize: 11, color: '#888', margin: '4px 0 0' }}>Solo se registran los cambios desde que se activó el historial.</p>
                          </div>
                        )
                      )}
                    </div>
                    {stockLogShowHistorial && (stockLogDeEstaPlanta.length === 0 ? (
                      <p className="historial-empty">Sin registros de siembra ni pérdidas.</p>
                    ) : (
                      stockLogDeEstaPlanta.map(x => (
                        <div key={x.id} className="day-task-row">
                          <span className="task-note">
                            {x.tipo === 'sembrado' ? '🌱' : '💀'} {new Date(x.fecha + 'T00:00:00').toLocaleDateString()} · {x.tipo === 'sembrado' ? `Sembró ${x.cantidad}` : `Se perdieron ${x.cantidad}${x.motivo ? ` (${x.motivo})` : ''}`}
                          </span>
                          <button type="button" className="task-delete-btn" onClick={() => deleteStockLog(x)}>✕</button>
                        </div>
                      ))
                    ))}
                  </div>

                  <div className="plant-quick-edit" style={{ marginTop: 12 }}>
                    <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--sage-dark)' }}>📦 Compra e inventario</h4>
                    {!invDraft || !inv ? (
                      <p className="status-msg">Cargando datos de la planta…</p>
                    ) : (
                      <>
                        {(() => {
                          const intsPlanta = intercambioItems.filter(x => String(x.plant_id) === String(p.id))
                          if (intsPlanta.length === 0) return null
                          return (
                            <div style={{ margin: '2px 0 10px', padding: '8px 10px', borderRadius: 10, background: '#FFF8E6', border: '1px solid #E6C76A' }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: '#5B4636', marginBottom: 4 }}>🔄 Intercambios de esta planta</div>
                              {intsPlanta.map(x => {
                                const cab = intercambios.find(c => c.id === x.intercambio_id)
                                const est = x.direccion === 'recibido' ? (INT_ESTADOS[x.estado] || INT_ESTADOS.cuarentena) : null
                                return (
                                  <div key={x.id} style={{ fontSize: 13, padding: '3px 0', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'baseline' }}>
                                    <span>
                                      {x.direccion === 'recibido' ? '📥 Ingresó por intercambio' : '📤 Entregada en intercambio'} {cab ? <b>{folioInt(cab)}</b> : null}
                                      {cab && cab.contacto ? ` con ${cab.contacto}` : ''} · ×{x.quantity}
                                      {cab && cab.fecha ? ` · ${new Date(`${cab.fecha}T12:00:00`).toLocaleDateString()}` : ''}
                                      {est ? ` · ${est.icon} ${est.corto}` : ''}
                                    </span>
                                    <button type="button" className="historial-link-btn"
                                      onClick={() => { if (cab) setIntSearch(folioInt(cab)); setIntEstadoFilter('all'); setPhotoModalPlantId(null); setPhotoModalMenuOpen(false); setPhotoModalSection('fotos'); setView('intercambios') }}>
                                      Ver
                                    </button>
                                  </div>
                                )
                              })}
                              {intsPlanta.some(x => x.direccion === 'recibido') && inv.compras.length === 0 && (
                                <p style={{ fontSize: 11, color: '#888', margin: '4px 0 0' }}>Esta planta ingresó por intercambio, no por compra.</p>
                              )}
                            </div>
                          )
                        })()}
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#5B4636', margin: '2px 0' }}>Datos de compra</div>
                        {inv.compras.length === 0 ? (
                          <>
                            {intercambioItems.some(x => x.direccion === 'recibido' && String(x.plant_id) === String(p.id)) ? (
                              <p className="historial-empty" style={{ margin: '4px 0' }}>Sin compra: esta planta llegó por intercambio.</p>
                            ) : (
                              <p className="historial-empty" style={{ margin: '4px 0' }}>Esta planta todavía no tiene una compra registrada.</p>
                            )}
                            <button
                              type="button"
                              className="historial-link-btn"
                              onClick={() => { setPhotoModalSection('compras'); setShowRetroCompraForm(true); if (photoModalSheetRef.current) photoModalSheetRef.current.scrollTop = 0 }}
                            >
                              + Agregar dato de compra
                            </button>
                          </>
                        ) : (
                          <>
                            {inv.compras.length > 1 && (
                              <div style={{ margin: '6px 0' }}>
                                {invField('Compra a editar', (
                                  <select
                                    value={invDraft.compraId}
                                    onChange={e => setInvDraft(invCompraFields(inv.compras, inv.lotes, e.target.value))}
                                    style={invInputStyle}
                                  >
                                    {inv.compras.map(c => {
                                      const l = c.lote_id ? inv.lotes.find(x => x.id === c.lote_id) : null
                                      return (
                                        <option key={c.id} value={c.id}>
                                          {l ? `Compra #${l.numero ?? '—'}` : 'Compra manual'} · {new Date((l || c).created_at).toLocaleDateString()} · {c.quantity} u.
                                        </option>
                                      )
                                    })}
                                  </select>
                                ))}
                              </div>
                            )}
                            <div style={invGridStyle}>
                              {invField('N.° de compra', (
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  inputMode="numeric"
                                  value={invDraft.numero}
                                  disabled={!invLote}
                                  placeholder={invLote ? '' : '—'}
                                  onChange={e => setInvDraft({ numero: e.target.value })}
                                  style={invInputStyle}
                                />
                              ), invLote ? null : 'Compra registrada a mano (sin N.°)')}
                              {invField('Fecha de compra', (
                                <input type="date" value={invDraft.fecha} onChange={e => setInvDraft({ fecha: e.target.value })} style={invInputStyle} />
                              ))}
                              {invField('Proveedor', (
                                <>
                                  <input
                                    type="text"
                                    list={`proveedores-sugeridos-${p.id}`}
                                    placeholder="Proveedor"
                                    value={invDraft.proveedor}
                                    onChange={e => setInvDraft({ proveedor: e.target.value })}
                                    style={invInputStyle}
                                  />
                                  <datalist id={`proveedores-sugeridos-${p.id}`}>
                                    {proveedoresSugeridos.map(nombre => <option key={nombre} value={nombre} />)}
                                  </datalist>
                                </>
                              ))}
                            </div>
                            {invLote && (
                              <p style={{ fontSize: 11, color: '#888', margin: '2px 0 6px' }}>
                                Estos datos son de la compra #{invLote.numero ?? '—'} completa ({compras.filter(c => c.lote_id === invLote.id).length} líneas): al guardar se actualizan para todas sus plantas.
                              </p>
                            )}
                          </>
                        )}

                        <div style={{ fontSize: 12, fontWeight: 700, color: '#5B4636', margin: '10px 0 2px' }}>Inventario</div>
                        <div style={invGridStyle}>
                          {invField('Categoría', (
                            <select
                              value={invDraft.categoryId || ''}
                              onChange={e => {
                                if (e.target.value === '__new__') { setShowInlineNewCategory(true); return }
                                setInvDraft({ categoryId: e.target.value })
                              }}
                              style={invInputStyle}
                            >
                              <option value="">Sin categoría</option>
                              {assignableCategories().map(cat => (
                                <option key={cat.id} value={cat.id}>{cat.emoji} {cat.name}</option>
                              ))}
                              <option value="__new__">➕ Crear nueva categoría...</option>
                            </select>
                          ))}
                          {invField('Stock total (en el jardín)', (
                            <input type="number" min="0" step="1" inputMode="numeric" value={invDraft.stock} onChange={e => {
                              // Solo se cambia el total mientras se escribe; el disponible NO se toca aquí
                              // (antes se bajaba solo a 0 al borrar el número para escribir otro). Al guardar, nunca pasa del total.
                              setInvDraft({ stock: e.target.value })
                            }} style={invInputStyle} />
                          ))}
                          {invField('Disponible para el cliente', (
                            <input type="number" min="0" max={parseInt(invDraft.stock, 10) || 0} step="1" inputMode="numeric" value={invDraft.stockDisponible} onChange={e => setInvDraft({ stockDisponible: e.target.value })} style={invInputStyle} />
                          ), 'Cuántas de las de arriba ya están listas para ofrecer en la tienda')}
                        </div>
                        {(parseInt(invDraft.stock, 10) || 0) > (parseInt(invDraft.stockDisponible, 10) || 0) && (
                          <button type="button" style={{ marginTop: 4 }} onClick={() => setInvDraft({ stockDisponible: invDraft.stock })}>
                            ✅ Todas listas ({(parseInt(invDraft.stock, 10) || 0) - (parseInt(invDraft.stockDisponible, 10) || 0)} de sobra)
                          </button>
                        )}
                        {showInlineNewCategory && (
                          <div className="seed-form" style={{ marginTop: 8 }}>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <input
                                placeholder="Emoji"
                                value={inlineNewCategoryEmoji}
                                onChange={e => setInlineNewCategoryEmoji(e.target.value)}
                                style={{ width: 50, textAlign: 'center' }}
                              />
                              <input
                                placeholder="Nombre de la categoría (ej: Orq. Phalenopsis)"
                                value={inlineNewCategoryName}
                                onChange={e => setInlineNewCategoryName(e.target.value)}
                                style={{ flex: 1 }}
                              />
                            </div>
                            <div className="admin-item-actions">
                              <button type="button" onClick={createCategoryForPlantInv}>Crear y elegir</button>
                              <button type="button" onClick={() => { setShowInlineNewCategory(false); setInlineNewCategoryName('') }}>Cancelar</button>
                            </div>
                          </div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap', margin: '6px 0' }}>
                          <span style={{ fontSize: 13, color: '#5B4636', alignSelf: 'center' }}>🪪 Identificaciones:</span>
                          <label style={{ fontSize: 12, color: '#5B4636' }}>Tengo (disponibles)<br /><input type="number" min="0" step="1" inputMode="numeric" value={invDraft.printed} onChange={e => setInvDraft({ printed: e.target.value })} style={{ width: 70 }} /></label>
                          <label style={{ fontSize: 12, color: '#5B4636' }}>Colocadas (puestas)<br /><input type="number" min="0" step="1" inputMode="numeric" value={invDraft.placed} onChange={e => setInvDraft({ placed: e.target.value })} style={{ width: 70 }} /></label>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap', margin: '6px 0' }}>
                          <span style={{ fontSize: 13, color: '#5B4636', alignSelf: 'center' }}>🏷️ Etiquetas con nombre:</span>
                          <label style={{ fontSize: 12, color: '#5B4636' }}>Tengo (disponibles)<br /><input type="number" min="0" step="1" inputMode="numeric" value={invDraft.namePrinted} onChange={e => setInvDraft({ namePrinted: e.target.value })} style={{ width: 70 }} /></label>
                          <label style={{ fontSize: 12, color: '#5B4636' }}>Colocadas (puestas)<br /><input type="number" min="0" step="1" inputMode="numeric" value={invDraft.namePlaced} onChange={e => setInvDraft({ namePlaced: e.target.value })} style={{ width: 70 }} /></label>
                        </div>

                        <div style={{ margin: '10px 0 4px' }}>
                          <label style={{ fontSize: 13, color: '#5B4636', display: 'block', marginBottom: 4 }}>📷 Álbum de fotos (Google Fotos)</label>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <input
                              type="url"
                              inputMode="url"
                              placeholder="Pega aquí el enlace del álbum"
                              value={invDraft.albumUrl || ''}
                              onChange={e => setInvDraft({ albumUrl: e.target.value })}
                              style={{ flex: 1, minWidth: 180 }}
                            />
                            {(invDraft.albumUrl || '').trim() && (
                              <a
                                href={/^https?:\/\//i.test(invDraft.albumUrl.trim()) ? invDraft.albumUrl.trim() : 'https://' + invDraft.albumUrl.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: 13, whiteSpace: 'nowrap' }}
                              >
                                Abrir álbum ↗
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="admin-item-actions" style={{ marginTop: 10, alignItems: 'center' }}>
                          <button type="button" className="full-form-btn" onClick={savePlantInv} disabled={savingPlantInv || !invDirty}>
                            {savingPlantInv ? 'Guardando…' : '💾 Guardar cambios'}
                          </button>
                          {invDirty && !savingPlantInv && (
                            <button type="button" onClick={() => setPlantInvDraft(plantInvBase)}>↩ Descartar</button>
                          )}
                        </div>
                        {invDirty && !savingPlantInv && <p style={{ fontSize: 12, color: '#b07a1f', margin: '4px 0 0' }}>Hay cambios sin guardar.</p>}
                        {plantInvMsg && <p style={{ fontSize: 12, color: '#4a7a3a', margin: '4px 0 0' }}>{plantInvMsg}</p>}
                      </>
                    )}
                  </div>

                  <div className="plant-quick-edit" style={{ marginTop: 12 }}>
                    {faltaInfo(p).length > 0 ? (
                      <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#b03434' }}>🚩 Falta: {faltaInfo(p).join(', ')}</h4>
                    ) : (
                      <h4 style={{ margin: 0, fontSize: '0.9rem', color: 'var(--sage-dark)' }}>✅ Información completa</h4>
                    )}
                  </div>

                  <div className="plant-quick-edit" style={{ marginTop: 12 }}>
                    <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--sage-dark)' }}>📝 Descripción</h4>
                    <textarea
                      key={p.id}
                      className="plant-description-input"
                      placeholder="Escribe una descripción para esta planta…"
                      defaultValue={p.description || ''}
                      rows={4}
                      onBlur={e => updatePlantDescription(p.id, e.target.value)}
                      onInput={e => { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }}
                      ref={el => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' } }}
                      style={{ overflow: 'hidden', resize: 'none', minHeight: 90, width: '100%', boxSizing: 'border-box' }}
                    />
                  </div>
                </>
              )}

              {photoModalSection === 'notas' && (
                <div className="plant-notes-panel">
                  <button type="button" className="full-form-btn" onClick={() => openNewPlantNote(p.id)}>📝 Nueva nota</button>
                  {notesForPlant.length === 0 && <p className="status-msg">Todavía no hay notas para esta planta.</p>}
                  {notesForPlant.map((n, i) => (
                    <div key={n.id} className={`note-blocks-view plant-note-entry pastel-${i % 5}`}>
                      <div className="day-task-row">
                        <span className="task-note">{new Date(n.created_at).toLocaleDateString()}</span>
                        <button type="button" className="task-edit-btn" onClick={() => openEditPlantNote(n)}>✏️</button>
                        <button type="button" className="task-edit-btn" onClick={() => sharePlantNote(n)} disabled={sharingNotes} title="Compartir por WhatsApp">📲</button>
                        <button type="button" className="task-delete-btn" onClick={() => deletePlantNote(n.id)}>✕</button>
                      </div>
                      {(n.content_blocks || []).map((b, i) => (
                        <div key={i}>
                          {b.type === 'text' && <p className="task-note">{b.content}</p>}
                          {b.type === 'photo' && <img src={b.url} alt="" className="note-block-photo" />}
                          {b.type === 'video' && <NoteVideo src={b.url} className="note-video" />}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {photoModalSection === 'compras' && (
                <div className="historial-block">
                  <h4>📦 Compras</h4>
                  {seedBatches.filter(sb => sb.converted_plant_id === p.id).map(sb => {
                    const bl = Array.isArray(sb.content_blocks) ? sb.content_blocks : []
                    const totalSb = (Number(sb.costo) || 0) + (Number(sb.envio1) || 0) + (Number(sb.envio2) || 0) + (Number(sb.varios) || 0)
                    return (
                      <div key={sb.id} style={{ background: '#f3f8ee', border: '1px solid #cfe0c2', borderRadius: 10, padding: '8px 10px', margin: '6px 0' }}>
                        <div><strong>🌰 Viene de semillas</strong> · {sb.origen === 'cosecha' ? 'Cosecha propia' : `Compra${sb.proveedor ? ` a ${sb.proveedor}` : ''}`}</div>
                        <div style={{ fontSize: 12.5, color: '#5B4636' }}>
                          {sb.fecha ? new Date(sb.fecha + 'T00:00:00').toLocaleDateString() : '—'} · {Number(sb.cantidad_semillas) || 0} semillas · Sembradas: {Number(sb.sembradas) || 0} · Costo total: {money(totalSb)}
                        </div>
                        {!plantNotes.some(n => n.plant_id === p.id && (n.content_blocks || []).some(b => b && b.fromSeedBatch === sb.id)) && (
                          <button type="button" style={{ marginTop: 6 }} onClick={async () => { if (await traerSeguimientoSemillas(sb, p.id)) loadData() }}>
                            📓 Copiar este seguimiento a las notas de la planta
                          </button>
                        )}
                        {bl.length > 0 && (
                          <div style={{ marginTop: 6 }}>
                            <strong style={{ fontSize: 12.5 }}>Seguimiento (germinación, replanteo, notas)</strong>
                            {bl.map((b, i) => (
                              <div key={i} style={{ marginTop: 4 }}>
                                {b.at && <div style={{ fontSize: 11.5, color: '#8a8a7a' }}>{formatBlockDate(b.at)}</div>}
                                {b.type === 'text' && <p style={{ margin: 0 }}>{b.content}</p>}
                                {b.type === 'photo' && b.url && <img src={b.url} alt="" style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 8 }} />}
                                {b.type === 'video' && b.url && <NoteVideo src={b.url} style={{ width: '100%', maxWidth: 260 }} />}
                              </div>
                            ))}
                          </div>
                        )}
                        {seedBatchEvents.filter(ev => ev.seed_batch_id === sb.id).map(ev => (
                          <div key={ev.id} style={{ marginTop: 4, fontSize: 12.5 }}>
                            {ev.fecha ? new Date(String(ev.fecha).slice(0, 10) + 'T00:00:00').toLocaleDateString() : ''} · {ev.tipo || ev.evento || ''} {ev.nota || ev.notas || ev.descripcion || ''}
                            {ev.photo_url && <img src={ev.photo_url} alt="" style={{ display: 'block', width: 110, height: 110, objectFit: 'cover', borderRadius: 8, marginTop: 2 }} />}
                          </div>
                        ))}
                      </div>
                    )
                  })}
                  {comprasConTotal.length > 0 && resumenCompra}
                  {comprasConTotal.length === 0 ? (
                    <p className="historial-empty">Sin compras registradas.</p>
                  ) : (
                    comprasConTotal.map(c => {
                      const cPagado = pagadoDe(c), cRecibido = recibidoDe(c)
                      const est = cRecibido && cPagado ? { icon: '📦', label: 'Recibido y pagado', bg: '#DCEFD9', border: '#9CCB92' }
                        : cRecibido && !cPagado ? { icon: '⚠️', label: 'Recibido, falta pagar', bg: '#FBEEEF', border: '#EFC7CB' }
                        : cPagado && !cRecibido ? { icon: '💵', label: 'Pagado, falta recibir', bg: '#DCEBF9', border: '#9CC2E6' }
                        : { icon: '🕒', label: 'Pedido', bg: '#FFF1CC', border: '#E6C76A' }
                      const anticipoC = Number(c.anticipo) || 0
                      return (
                        <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, background: est.bg, border: `1px solid ${est.border}`, borderRadius: 10, padding: '8px 10px', margin: '6px 0' }}>
                          <div style={{ minWidth: 0 }}>
                            <div><strong>Compra #{c._lote?.numero ?? '—'}</strong> · {c.proveedor || 'Sin proveedor'}</div>
                            <div style={{ fontSize: 12.5, color: '#5B4636' }}>
                              {new Date((c._lote || c).created_at).toLocaleDateString()} · {c.quantity} u. · {money(c.unit_cost)} c/u · Total con envío: {money(c._total)}
                            </div>
                            {!cPagado && anticipoC > 0 && (
                              <div style={{ fontSize: 12, color: '#8a6d3b' }}>Abonado: {money(anticipoC)} · Saldo: {money(c._total - anticipoC)}</div>
                            )}
                            <div style={{ marginTop: 4, fontWeight: 700, fontSize: 13 }}>{est.icon} {est.label}</div>
                          </div>
                          <StatusChecklist
                            steps={[{ key: 'pedido', label: 'Pedido' }, { key: 'pagado', label: 'Pagado' }, { key: 'recibido', label: 'Recibido' }]}
                            values={{ pedido: true, pagado: cPagado, recibido: cRecibido }}
                            onToggle={(flag, val) => toggleCompraFlag(c, flag, val)}
                            disabled={approvingIds.includes(c.id)}
                            anticipo={anticipoC}
                            onAnticipoSave={val => updateCompraAnticipo(c, val)}
                          />
                        </div>
                      )
                    })
                  )}
                  <button
                    type="button"
                    className="historial-link-btn"
                    onClick={() => setShowRetroCompraForm(!showRetroCompraForm)}
                  >
                    {showRetroCompraForm ? '✕ Cancelar' : '+ Agregar dato de compra'}
                  </button>
                  {showRetroCompraForm && (
                    <div className="historial-retro-form">
                      <input
                        placeholder="Proveedor (opcional)"
                        value={retroCompraForm.proveedor}
                        onChange={e => setRetroCompraForm({ ...retroCompraForm, proveedor: e.target.value })}
                      />
                      <input
                        type="date"
                        value={retroCompraForm.fecha}
                        onChange={e => setRetroCompraForm({ ...retroCompraForm, fecha: e.target.value })}
                      />
                      <input
                        placeholder="Cantidad"
                        type="number"
                        value={retroCompraForm.quantity}
                        onChange={e => setRetroCompraForm({ ...retroCompraForm, quantity: e.target.value })}
                      />
                      <input
                        placeholder="Precio de compra (por unidad, opcional)"
                        type="number"
                        step="0.01"
                        value={retroCompraForm.unit_cost}
                        onChange={e => setRetroCompraForm({ ...retroCompraForm, unit_cost: e.target.value })}
                      />
                      <button type="button" onClick={() => addRetroCompra(p, retroCompraForm)}>
                        Guardar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {photoModalSection === 'ventas' && (
                <div className="historial-block">
                  <h4>🛒 Ventas</h4>
                  {ventasDeEstaPlanta.length > 0 && resumenCompra}
                  {renderVentasConEstado(ventasDeEstaPlanta)}
                </div>
              )}

              {photoModalSection === 'floraciones' && (
                <div className="historial-block">
                  <h4>🌸 Floraciones</h4>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                    <button type="button" onClick={() => addFloracion(p.id, localDateISO())}>
                      🌸 Registrar floración de hoy
                    </button>
                    <button
                      type="button"
                      className="historial-link-btn"
                      onClick={() => setShowCustomFloracionDate(!showCustomFloracionDate)}
                    >
                      Elegir otra fecha
                    </button>
                  </div>
                  {showCustomFloracionDate && (
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
                      <input type="date" value={customFloracionDate} onChange={e => setCustomFloracionDate(e.target.value)} />
                      <button type="button" onClick={() => customFloracionDate && addFloracion(p.id, customFloracionDate)} disabled={!customFloracionDate}>
                        Guardar
                      </button>
                    </div>
                  )}
                  {floracionesDeEstaPlanta.length === 0 ? (
                    <p className="historial-empty">Sin floraciones registradas.</p>
                  ) : (
                    floracionesDeEstaPlanta.map(f => (
                      <div key={f.id} className="day-task-row">
                        <span className="task-note">🌸 {new Date(f.fecha + 'T00:00:00').toLocaleDateString()}</span>
                        <button type="button" className="task-delete-btn" onClick={() => deleteFloracion(f.id)}>✕</button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {photoModalSection === 'hijos' && (
                <div className="historial-block">
                  <h4>🌱 Hijos</h4>
                  <p className="historial-entry" style={{ fontWeight: 'bold', border: 'none' }}>
                    {hijosDisponibles} hijo{hijosDisponibles === 1 ? '' : 's'} en desarrollo
                  </p>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, marginBottom: 4 }}>
                    <input
                      type="number"
                      placeholder="Cantidad"
                      value={newPupCantidad}
                      onChange={e => setNewPupCantidad(e.target.value)}
                      style={{ width: 90 }}
                    />
                    <button type="button" onClick={() => addPupRegistro(p.id, localDateISO(), newPupCantidad)}>
                      🌱 Separé hijos hoy
                    </button>
                  </div>
                  <button
                    type="button"
                    className="historial-link-btn"
                    onClick={() => setShowCustomPupDate(!showCustomPupDate)}
                  >
                    Elegir otra fecha
                  </button>
                  {showCustomPupDate && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, marginBottom: 10, alignItems: 'center' }}>
                      <input type="date" value={customPupDate} onChange={e => setCustomPupDate(e.target.value)} />
                      <button type="button" onClick={() => customPupDate && addPupRegistro(p.id, customPupDate, newPupCantidad)} disabled={!customPupDate}>
                        Guardar
                      </button>
                    </div>
                  )}

                  <div style={{ marginTop: 14, marginBottom: 4 }}>
                    <button
                      type="button"
                      className="historial-link-btn"
                      onClick={() => setShowMoverPupsForm(!showMoverPupsForm)}
                      disabled={hijosDisponibles <= 0}
                    >
                      {showMoverPupsForm ? '✕ Cancelar' : '➡️ Pasar a stock'}
                    </button>
                  </div>
                  {showMoverPupsForm && (
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
                      <input
                        type="number"
                        placeholder={`Máx. ${hijosDisponibles}`}
                        value={moverPupsCantidad}
                        onChange={e => setMoverPupsCantidad(e.target.value)}
                        style={{ width: 100 }}
                      />
                      <button type="button" onClick={() => moverPupsAStock(p, moverPupsCantidad)}>
                        Confirmar
                      </button>
                    </div>
                  )}

                  {pupsDeEstaPlanta.length === 0 ? (
                    <p className="historial-empty">Sin registros de hijos.</p>
                  ) : (
                    pupsDeEstaPlanta.map(x => (
                      <div key={x.id} className="day-task-row">
                        <span className="task-note">
                          {x.tipo === 'movido' ? '➡️' : '🌱'} {new Date(x.fecha + 'T00:00:00').toLocaleDateString()} · {x.tipo === 'movido' ? `Pasó ${x.cantidad} a stock` : `Separó ${x.cantidad}`}
                        </span>
                        <button type="button" className="task-delete-btn" onClick={() => deletePup(x.id)}>✕</button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {photoModalSection === 'separar' && (() => {
                const asignadas = mixRows.reduce((sum, r) => sum + (Math.floor(Number(r.qty) || 0)), 0)
                const stockMix = Number(p.stock) || 0
                const quedan = stockMix - asignadas
                return (
                  <div className="historial-block">
                    <h4>🔀 Separar mix</h4>
                    <p className="historial-entry" style={{ border: 'none' }}>
                      «{p.name}» tiene <strong>{stockMix}</strong> en stock. Escribe cómo salió cada variedad: se crean como plantas nuevas y se descuentan de este mix. El costo de la compra se reparte por igual por unidad.
                    </p>
                    {mixRows.map((r, i) => (
                      <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                        <input
                          placeholder="Nombre (ej. Lilium blanco)"
                          value={r.name}
                          onChange={e => setMixRows(rows => rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                          style={{ flex: 1, minWidth: 0 }}
                        />
                        <input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          placeholder="Cant."
                          value={r.qty}
                          onChange={e => setMixRows(rows => rows.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
                          style={{ width: 70 }}
                        />
                        {mixRows.length > 1 && (
                          <button type="button" onClick={() => setMixRows(rows => rows.filter((_, j) => j !== i))} aria-label="Quitar fila">✕</button>
                        )}
                      </div>
                    ))}
                    <button type="button" className="historial-link-btn" onClick={() => setMixRows(rows => [...rows, { name: '', qty: '' }])}>
                      ➕ Agregar otra variedad
                    </button>
                    <p className="historial-entry" style={{ border: 'none', color: quedan < 0 ? '#b03434' : '#5a5040', fontWeight: 600 }}>
                      Separadas: {asignadas} · Quedan en el mix: {quedan}
                    </p>
                    <button
                      type="button"
                      disabled={splittingMix || quedan < 0 || asignadas <= 0}
                      onClick={() => splitMix(p, mixRows)}
                      style={{ background: '#4a5d3a', color: '#fff', border: 'none', padding: '12px 16px', borderRadius: 8, fontWeight: 700, width: '100%', opacity: (splittingMix || quedan < 0 || asignadas <= 0) ? 0.5 : 1 }}
                    >
                      {splittingMix ? 'Separando…' : '🔀 Separar'}
                    </button>
                  </div>
                )
              })()}
            </div>

          </div>
        </div>,
        document.body
      )
    })()
  ) || null
}
