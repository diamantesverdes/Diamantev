import { useState } from 'react'
import { createPortal } from 'react-dom'
import { NoteVideo, agregarEnlaceVideo } from '../components/NoteVideo'
import { PlantPicker } from '../components/PlantPicker'
import { StatusChecklist } from '../components/StatusChecklist'
import { buscarPlantaParecida, normalizarNombrePlanta } from '../utils/plantas'
import { coincideBusqueda } from '../utils/busqueda'
import { dateToInputValue, localDateISO } from '../utils/fechas'
import { formatBlockDate } from '../utils/formato'
import { loteProration, statusPastelBg } from '../utils/ventas'
import { repartoPorCompra, dinero } from '../utils/ganancia'
import { pagadoDe, recibidoDe } from '../utils/estados'
import { uploadImage } from '../utils/imagenes'

export default function IngresosView(props) {
  const [fotoGrande, setFotoGrande] = useState(null) // foto ampliada al tocarla
  const [sbPlantTerm, setSbPlantTerm] = useState('') // búsqueda de la planta de la que cosechaste semillas
  const {
    addBulkPhotosToExistingLote, addBulkPhotosToLoteBuilder, addFacturaItem, addLineToLote,
    addSeedBatchPhoto, addToLoteForm, addToLoteId, approvingIds, assignableCategories,
    bulkLoteBuilderPhotoInputRef, cancelEditSbNoteBlock, categories, commitSbNoteText,
    compraDrafts, compraFoto, compraNombre, compras, confirmConvertSeedBatch,
    currentNoteLoteId, currentNoteSeedBatchId, deleteLote, deleteSbNoteBlock,
    deleteSeedBatch, editingLoteId, editingSeedBatchId, facturaData, facturaScanOpen,
    finishEditingLote, handleAutoFillFromImage, handleScanFacturaFile, ingresosCategoria,
    ingresosDate, ingresosMenuOpen, ingresosSearch, ingresosStatus, ingresosSubTab,
    insertPhotoBlockToLoteNote, insertPhotoBlockToSbNote, insertVideoBlockToLoteNote,
    insertVideoBlockToSbNote, isAnalyzingImage, lineForm, loteAddMode, loteBuilderOpen,
    loteDrafts, loteLinePlantCategory, loteLinePlantSearch, loteLines, loteMethod, loteNota,
    loteNoteBlocks, loteNoteCurrentText, loteNoteModalOpen, loteProveedor, loteStep, lotes,
    markLotePagado, markLoteRecibido, onSbFormPlantChange, openCards, openConvertSeedBatch,
    openLoteNote, openSbNote, plants, removeFacturaItem, removeLastLoteNoteBlock,
    removeLastSbNoteBlock, removeLoteLine, resetSbForm, saveAddToLote, saveEditSbNoteBlock,
    saveFacturaCompra, saveLote, saveLoteNote, saveSbNote, saveSeedBatch, savingAddToLote,
    savingFactura, savingLote, savingLoteNote, savingSbNote, sbConvertForm, sbConvertId,
    sbForm, sbFormFile, sbFormOpen, sbNoteBlocks, sbNoteCurrentText, sbNoteEditIndex,
    sbNoteEditText, sbNoteModalOpen, scanningFactura, seedBatches, sendCompraInvoiceWhatsApp,
    setAddToLoteForm, setAddToLoteId, setBulkCategoryPickerFor, setEditingLoteId,
    setEditingSeedBatchId, setFacturaScanOpen, setIngresosCategoria, setIngresosDate,
    setIngresosMenuOpen, setIngresosSearch, setIngresosStatus, setIngresosSubTab,
    setLineDraft, setLineForm, setLoteAddMode, setLoteBuilderOpen, setLoteDraftField,
    setLoteLinePlantCategory, setLoteLinePlantSearch, setLoteLines, setLoteMethod,
    setLoteNota, setLoteNoteCurrentText, setLoteNoteModalOpen, setLoteProveedor, setLoteStep,
    setReplanteoForm, setSbConvertForm, setSbConvertId, setSbForm, setSbFormFile,
    setSbFormOpen, setSbNoteCurrentText, setSbNoteEditText, setSbNoteModalOpen,
    shareLoteNote, shareSbNote, sharingNotes, startEditSbNoteBlock, toggleCard,
    toggleCompraFlag, toggleSeedBatchEnVenta, updateCompraAnticipo, updateCompraField,
    updateFacturaField, updateFacturaItem, updateSeedBatchField,
    orders, decrementos, ventaLotes, stockLog,
  } = props

  // Ganancia estimada por compra (ventas y siembras se descuentan de la compra más vieja primero)
  const reparto = repartoPorCompra({ compras, lotes, plants, orders: orders || [], decrementos: decrementos || [], ventaLotes: ventaLotes || [], stockLog: stockLog || [] })

  function compraCategoryId(c) {
    if (c.new_plant_category) return c.new_plant_category
    const plant = plants.find(p => p.id === c.plant_id)
    return plant ? plant.category_id : null
  }

  const filteredCompras = compras
    .filter(c => {
      const term = ingresosSearch.trim().toLowerCase()
      if (!term) return true
      const catC = categories.find(k => k.id === compraCategoryId(c))
      return coincideBusqueda(`${c.proveedor || ''} ${compraNombre(c)} ${c.plant_name || ''} ${c.new_plant_name || ''} ${catC ? catC.name : ''}`, term)
    })
    .filter(c => !ingresosDate || (c.created_at || '').slice(0, 10) === ingresosDate)
    .filter(c => ingresosCategoria === 'all' || compraCategoryId(c) === ingresosCategoria)
    .filter(c => ingresosStatus === 'all' || c.status === ingresosStatus)

  const comprasByLote = {}
  const comprasSinLote = []
  filteredCompras.forEach(c => {
    if (c.lote_id) {
      if (!comprasByLote[c.lote_id]) comprasByLote[c.lote_id] = []
      comprasByLote[c.lote_id].push(c)
    } else {
      comprasSinLote.push(c)
    }
  })
  return (
    <>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <button
          type="button"
          onClick={() => setIngresosSubTab('compras')}
          className={ingresosSubTab === 'compras' ? 'ingresos-tab active' : 'ingresos-tab'}
        >
          🌱 Plantas
        </button>
        <button
          type="button"
          onClick={() => setIngresosSubTab('semillas')}
          className={ingresosSubTab === 'semillas' ? 'ingresos-tab active' : 'ingresos-tab'}
        >
          🌰 Semillas
        </button>
      </div>

      {ingresosSubTab === 'compras' && (
      <>
      {!loteBuilderOpen && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="full-form-btn"
              onClick={() => { setLoteBuilderOpen(true); setLoteStep('method'); setLoteAddMode('choose') }}
              style={{ background: '#4a5d3a', color: '#fff', border: 'none', padding: '14px 22px', borderRadius: 8, fontSize: '1.05rem', fontWeight: 700, boxShadow: '0 3px 6px rgba(0,0,0,0.2)', flex: '1 1 auto' }}
            >
              🧺 Nueva compra
            </button>
            <button
              type="button"
              onClick={() => setIngresosMenuOpen(!ingresosMenuOpen)}
              style={{ background: '#fff', color: '#4a5d3a', border: '1px solid #4a5d3a', padding: '14px 18px', borderRadius: 8, fontSize: '0.95rem', fontWeight: 600 }}
            >
              🔍 Buscar compra
            </button>
          </div>

          {ingresosMenuOpen && (
            <div className="admin-form" style={{ marginBottom: 10, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                className="order-search"
                placeholder="Buscar por proveedor o planta..."
                value={ingresosSearch}
                onChange={e => setIngresosSearch(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: '10px', fontSize: '1rem', borderRadius: 6, border: '1px solid #ccc' }}
              />
              <div className="mov-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <input
                  type="date"
                  className="gallery-select"
                  value={ingresosDate}
                  onChange={e => setIngresosDate(e.target.value)}
                  style={{ padding: '10px', borderRadius: 6, border: '1px solid #ccc' }}
                />
                <select className="gallery-select" value={ingresosCategoria} onChange={e => setIngresosCategoria(e.target.value)} style={{ padding: '10px', borderRadius: 6, border: '1px solid #ccc' }}>
                  <option value="all">Todas las categorías</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
                </select>
                <select className="gallery-select" value={ingresosStatus} onChange={e => setIngresosStatus(e.target.value)} style={{ padding: '10px', borderRadius: 6, border: '1px solid #ccc' }}>
                  <option value="all">Todos los estados</option>
                  <option value="pedido">Pedido</option>
                  <option value="pagado">Pagado</option>
                  <option value="recibido">Recibido</option>
                </select>
                {(ingresosSearch || ingresosDate || ingresosCategoria !== 'all' || ingresosStatus !== 'all') && (
                  <button
                    type="button"
                    onClick={() => { setIngresosSearch(''); setIngresosDate(''); setIngresosCategoria('all'); setIngresosStatus('all') }}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ---------- PASO 0: Elegir cómo se ingresa la compra ---------- */}
      {loteBuilderOpen && loteStep === 'method' && (
        <div className="admin-form" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 14 }}>
          <h3 style={{ margin: '4px 0 0' }}>🧺 Nueva compra</h3>
          <div style={{ fontSize: '0.95rem', color: '#6b6b5f', marginTop: -4 }}>¿Cómo quieres ingresarla?</div>

          <label
            style={{ background: '#4a5d3a', color: '#fff', padding: '16px 14px', borderRadius: 8, fontSize: '1rem', fontWeight: 600, cursor: scanningFactura ? 'wait' : 'pointer', display: 'flex', flexDirection: 'column', gap: 2, opacity: scanningFactura ? 0.7 : 1 }}
          >
            <span>{scanningFactura ? '⏳ Leyendo factura...' : '📷 Escanear factura'}</span>
            <span style={{ fontSize: '0.82rem', fontWeight: 400, opacity: 0.9 }}>Toma una foto de la factura y los productos se leen solos</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleScanFacturaFile}
              disabled={scanningFactura}
              style={{ display: 'none' }}
            />
          </label>

          <button
            type="button"
            onClick={() => { setLoteMethod('fotos'); setLoteAddMode('choose'); setLoteStep('header') }}
            style={{ background: '#fff', color: '#4a5d3a', padding: '16px 14px', borderRadius: 8, border: '2px solid #4a5d3a', fontSize: '1rem', fontWeight: 600, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            <span>📸 Ingreso por fotografías</span>
            <span style={{ fontSize: '0.82rem', fontWeight: 400, color: '#6b6b5f' }}>Sube varias fotos y cada una se agrega a la compra</span>
          </button>

          <button
            type="button"
            onClick={() => { setLoteMethod('manual'); setLoteAddMode('choose'); setLoteStep('header') }}
            style={{ background: '#fff', color: '#4a5d3a', padding: '16px 14px', borderRadius: 8, border: '2px solid #4a5d3a', fontSize: '1rem', fontWeight: 600, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            <span>✍️ Manual</span>
            <span style={{ fontSize: '0.82rem', fontWeight: 400, color: '#6b6b5f' }}>Busca la planta en el catálogo o registra una nueva</span>
          </button>

          <button
            type="button"
            onClick={() => { setLoteBuilderOpen(false); setLoteLines([]); setLoteNota(''); setLoteProveedor(''); setLoteStep('header'); setLoteAddMode('choose') }}
            style={{ background: '#fff', color: '#b03434', padding: '10px 16px', borderRadius: 6, border: '1px solid #b03434', width: '100%', boxSizing: 'border-box' }}
          >
            Cancelar
          </button>
        </div>
      )}

      {/* ---------- PASO 1: Cabecera de la compra (Proveedor) ---------- */}
      {loteBuilderOpen && loteStep === 'header' && (
        <div className="admin-form" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14 }}>
          <div style={{ fontSize: '0.8rem', color: '#6b6b5f', marginBottom: -4, fontWeight: 600 }}>PASO 1 DE 2 · Datos de la compra</div>
          <h3 style={{ margin: '4px 0' }}>Nueva compra · {loteMethod === 'fotos' ? '📸 Por fotografías' : '✍️ Manual'}</h3>
          <button
            type="button"
            onClick={() => setLoteStep('method')}
            style={{ alignSelf: 'flex-start', fontSize: '0.8rem', background: 'none', border: 'none', color: '#4a5d3a', textDecoration: 'underline', cursor: 'pointer', padding: 0, marginTop: -4 }}
          >
            ↩ Cambiar forma de ingreso
          </button>
          <input
            placeholder="Proveedor (opcional)"
            list="proveedores-list"
            value={loteProveedor}
            onChange={e => setLoteProveedor(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', padding: '12px 10px', fontSize: '1rem', borderRadius: 6, border: '1px solid #ccc' }}
          />
          <datalist id="proveedores-list">
            {[...new Set(lotes.map(l => l.proveedor).filter(Boolean))].map(prov => (
              <option key={prov} value={prov} />
            ))}
          </datalist>

          <div className="admin-item-actions" style={{ flexDirection: 'column', gap: 8, marginTop: 6 }}>
            <button
              type="button"
              onClick={() => setLoteStep('products')}
              style={{ background: '#4a5d3a', color: '#fff', padding: '14px 16px', borderRadius: 8, border: 'none', fontSize: '1rem', fontWeight: 600, width: '100%' }}
            >
              Comenzar a agregar productos →
            </button>
            <button
              type="button"
              onClick={() => { setLoteBuilderOpen(false); setLoteLines([]); setLoteNota(''); setLoteProveedor(''); setLoteStep('header') }}
              style={{ background: '#fff', color: '#b03434', padding: '10px 16px', borderRadius: 6, border: '1px solid #b03434', width: '100%', boxSizing: 'border-box' }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* ---------- PASO 2: Agregar productos + resumen ---------- */}
      {loteBuilderOpen && loteStep === 'products' && (
        <div className="admin-form" style={{ padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4, gap: 8 }}>
            <div style={{ fontSize: '0.8rem', color: '#6b6b5f', fontWeight: 600 }}>PASO 2 DE 2 · Agregar productos</div>
            <button
              type="button"
              onClick={() => setLoteStep('header')}
              style={{ fontSize: '0.75rem', background: 'none', border: 'none', color: '#4a5d3a', textDecoration: 'underline', cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              ✏️ Editar proveedor/nota
            </button>
          </div>
          <h3 style={{ margin: '4px 0 12px' }}>
            {loteProveedor ? `Compra a ${loteProveedor}` : 'Nueva compra'}
            {loteNota ? ` — ${loteNota}` : ''}
          </h3>

          {/* Agregar planta: primero la acción, sin ningún texto ni contador por encima */}
          {loteAddMode === 'choose' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              <input
                ref={bulkLoteBuilderPhotoInputRef}
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={e => { addBulkPhotosToLoteBuilder(e.target.files); e.target.value = '' }}
              />
              {loteMethod === 'fotos' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setBulkCategoryPickerFor('loteBuilder')}
                    style={{ background: '#4a5d3a', color: '#fff', padding: '16px 14px', borderRadius: 8, border: 'none', fontSize: '1rem', fontWeight: 600, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }}
                  >
                    📸 Elegir fotos
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoteMethod('manual')}
                    style={{ background: 'none', border: 'none', color: '#4a5d3a', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.85rem', alignSelf: 'flex-start', padding: 0 }}
                  >
                    ✍️ Agregar una planta a mano
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setLoteAddMode('search')}
                    style={{ background: '#4a5d3a', color: '#fff', padding: '16px 14px', borderRadius: 8, border: 'none', fontSize: '1rem', fontWeight: 600, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }}
                  >
                    🔍 Buscar planta existente en catálogo
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoteAddMode('new')}
                    style={{ background: '#fff', color: '#4a5d3a', padding: '16px 14px', borderRadius: 8, border: '2px solid #4a5d3a', fontSize: '1rem', fontWeight: 600, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }}
                  >
                    🌱 Registrar planta nueva
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoteMethod('fotos')}
                    style={{ background: 'none', border: 'none', color: '#4a5d3a', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.85rem', alignSelf: 'flex-start', padding: 0 }}
                  >
                    📸 Cargar varias fotos
                  </button>
                </>
              )}
            </div>
          )}

          {/* Al entrar a buscar o registrar, solo se ve el formulario correspondiente — sin encabezados de más */}

          {/* Paso B1: Buscar planta existente */}
          {loteAddMode === 'search' && !lineForm.plant_id && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                onClick={() => setLoteAddMode('choose')}
                style={{ background: '#fff', color: '#b03434', border: '1px solid #b03434', padding: '10px 14px', borderRadius: 6, fontSize: '0.9rem', fontWeight: 600, alignSelf: 'flex-start' }}
              >
                ← Cancelar / Volver a opciones
              </button>
              <select
                className="gallery-select"
                value={loteLinePlantCategory}
                onChange={e => setLoteLinePlantCategory(e.target.value)}
                style={{ fontSize: '1rem', width: '100%', boxSizing: 'border-box', padding: '10px', borderRadius: 6, border: '1px solid #ccc' }}
              >
                <option value="all">Todas las categorías</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
              </select>
              <input
                className="order-search"
                placeholder="🔍 Buscar planta por nombre..."
                value={loteLinePlantSearch}
                onChange={e => setLoteLinePlantSearch(e.target.value)}
                style={{ fontSize: '1rem', padding: 10, width: '100%', boxSizing: 'border-box', borderRadius: 6, border: '1px solid #ccc' }}
              />
              {(loteLinePlantSearch.trim() || loteLinePlantCategory !== 'all') ? (
                <PlantPicker
                  list={plants
                    .filter(p => loteLinePlantCategory === 'all' || p.category_id === loteLinePlantCategory)
                    .filter(p => p.name.toLowerCase().includes(loteLinePlantSearch.trim().toLowerCase()))}
                  selectedId={lineForm.plant_id}
                  onSelect={id => setLineForm({ ...lineForm, plant_id: id, new_plant_name: '', new_plant_category: '' })}
                />
              ) : (
                <p className="status-msg" style={{ margin: '4px 0' }}>Elige una categoría o escribe para buscar</p>
              )}
            </div>
          )}

          {/* Paso B2: formulario limpio para planta nueva */}
          {loteAddMode === 'new' && (
            <div style={{ background: '#f3ecdd', padding: 12, borderRadius: 8, marginTop: 4, border: '1px solid #d8cdb0', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong>🌱 Registrando planta nueva</strong>
              <button
                type="button"
                onClick={() => { setLineForm({ plant_id: '', new_plant_name: '', new_plant_category: '', quantity: '', unit_cost: '', sale_price: '', file: null }); setLoteAddMode('choose') }}
                style={{ background: '#fff', color: '#b03434', border: '1px solid #b03434', padding: '10px 14px', borderRadius: 6, fontSize: '0.9rem', fontWeight: 600, alignSelf: 'flex-start' }}
              >
                ← Cancelar / Volver a opciones
              </button>
              <input placeholder="Nombre de la planta" value={lineForm.new_plant_name} onChange={e => setLineForm({ ...lineForm, plant_id: '', new_plant_name: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <select value={lineForm.new_plant_category} onChange={e => setLineForm({ ...lineForm, new_plant_category: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }}>
                <option value="">Selecciona categoría (crea la categoría primero en Categorías si no existe)</option>
                {assignableCategories().map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
             <div style={{ marginBottom: '10px' }}>
<label style={{ display: 'block', fontWeight: 'bold', fontSize: '13px', marginBottom: '4px' }}>
📷 Foto de la compra / etiqueta (Autocompletar)
</label>
<input 
type="file" 
accept="image/*"
disabled={isAnalyzingImage}
onChange={async (e) => {
const file = e.target.files[0];
if (file) {
setLineForm(prev => ({ ...prev, file }));
await handleAutoFillFromImage(file);
}
}} 
/>

{isAnalyzingImage && (
<p style={{ color: '#2563eb', marginTop: '4px', fontSize: '13px', fontWeight: 'bold' }}>
🔍 Leyendo datos de la foto con IA...
</p>
)}
</div>
              <input placeholder="Cantidad" type="number" value={lineForm.quantity} onChange={e => setLineForm({ ...lineForm, quantity: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <input placeholder="Precio de compra (por unidad)" type="number" step="0.01" value={lineForm.unit_cost} onChange={e => setLineForm({ ...lineForm, unit_cost: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <input placeholder="Precio de venta (opcional)" type="number" step="0.01" value={lineForm.sale_price} onChange={e => setLineForm({ ...lineForm, sale_price: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <button
                type="button"
                onClick={e => { if (addLineToLote(e)) { setLoteAddMode('choose'); setLoteLinePlantSearch(''); setLoteLinePlantCategory('all') } }}
                style={{ background: '#4a5d3a', color: '#fff', padding: '10px 16px', borderRadius: 6, border: 'none', marginTop: 4, width: '100%' }}
              >
                ➕ Agregar a la lista
              </button>
            </div>
          )}

          {/* Paso C: planta existente ya seleccionada — solo faltan cantidad/precios */}
          {loteAddMode === 'search' && lineForm.plant_id && (
            <div style={{ background: '#f3ecdd', padding: 12, borderRadius: 8, marginTop: 8, border: '1px solid #d8cdb0', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>✓ {plants.find(p => p.id === lineForm.plant_id)?.name || ''}</strong>
                <button
                  type="button"
                  onClick={() => setLineForm({ ...lineForm, plant_id: '' })}
                  style={{ fontSize: '0.75rem', background: 'none', border: 'none', color: '#4a5d3a', textDecoration: 'underline', cursor: 'pointer' }}
                >
                  Cambiar selección
                </button>
              </div>
              <input placeholder="Cantidad" type="number" value={lineForm.quantity} onChange={e => setLineForm({ ...lineForm, quantity: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <input placeholder="Precio de compra (por unidad)" type="number" step="0.01" value={lineForm.unit_cost} onChange={e => setLineForm({ ...lineForm, unit_cost: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <input placeholder="Precio de venta (opcional)" type="number" step="0.01" value={lineForm.sale_price} onChange={e => setLineForm({ ...lineForm, sale_price: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc' }} />
              <input type="file" accept="image/*" onChange={e => setLineForm({ ...lineForm, file: e.target.files[0] })} />
              <button
                type="button"
                onClick={e => { if (addLineToLote(e)) { setLoteAddMode('choose'); setLoteLinePlantSearch(''); setLoteLinePlantCategory('all') } }}
                style={{ background: '#4a5d3a', color: '#fff', padding: '10px 16px', borderRadius: 6, border: 'none', marginTop: 4, width: '100%' }}
              >
                ➕ Agregar a la lista
              </button>
              <button
                type="button"
                onClick={() => { setLineForm({ ...lineForm, plant_id: '' }); setLoteAddMode('choose') }}
                style={{ background: '#fff', color: '#b03434', border: '1px solid #b03434', padding: '10px 14px', borderRadius: 6, fontSize: '0.9rem', fontWeight: 600 }}
              >
                ← Cancelar / Volver a opciones
              </button>
            </div>
          )}

          {/* Resumen: aparece solo cuando ya hay productos, y siempre debajo de las acciones */}
          {loteLines.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <h4 style={{ margin: '0 0 8px' }}>Productos agregados ({loteLines.length})</h4>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #4a5d3a' }}>
                    <th style={{ textAlign: 'left', padding: '6px 4px' }}>Nombre</th>
                    <th style={{ textAlign: 'center', padding: '6px 4px' }}>Cant.</th>
                    <th style={{ textAlign: 'right', padding: '6px 4px' }}>Total</th>
                    <th style={{ padding: '6px 4px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {loteLines.map((line, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #ddd' }}>
                      <td style={{ padding: '6px 4px' }}>{line.plant_name}</td>
                      <td style={{ textAlign: 'center', padding: '6px 4px' }}>{line.quantity}</td>
                      <td style={{ textAlign: 'right', padding: '6px 4px' }}>${(Number(line.quantity || 0) * Number(line.unit_cost || 0)).toFixed(2)}</td>
                      <td style={{ textAlign: 'right', padding: '6px 4px' }}>
                        <button onClick={() => removeLoteLine(i)} className="danger" style={{ fontSize: '0.75rem' }}>Quitar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Guardar/Cancelar: solo visibles y activos si ya hay al menos un producto */}
          {loteLines.length > 0 && (
            <div className="admin-item-actions" style={{ marginTop: 12 }}>
              <button
                type="button"
                onClick={saveLote}
                disabled={savingLote}
                style={{ background: '#4a5d3a', color: '#fff', padding: '10px 16px', borderRadius: 6, border: 'none' }}
              >
                {savingLote ? 'Guardando...' : 'Guardar compra'}
              </button>
              <button
                type="button"
                onClick={() => { setLoteBuilderOpen(false); setLoteLines([]); setLoteNota(''); setLoteProveedor(''); setLoteStep('header'); setLoteAddMode('choose') }}
                style={{ background: '#fff', color: '#b03434', padding: '10px 16px', borderRadius: 6, border: '1px solid #b03434' }}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      )}

      <div className="admin-list">
        {lotes.length === 0 && comprasSinLote.length === 0 && <p className="status-msg">No hay ingresos registrados.</p>}
        {(() => {
          const lotesJardin = lotes.filter(l => /^Jardín propio/.test(l.nota || '') && (comprasByLote[l.id] || []).length > 0)
          if (lotesJardin.length === 0) return null
          const nPlantas = lotesJardin.reduce((sum, l) => sum + (comprasByLote[l.id] || []).length, 0)
          const abierta = openCards.has('folder-jardin') || !!(ingresosSearch || ingresosDate || ingresosCategoria !== 'all' || ingresosStatus !== 'all')
          return (
            <div
              onClick={() => toggleCard('folder-jardin')}
              style={{ cursor: 'pointer', background: '#E3F4E1', border: '2px solid #9CCB92', borderRadius: 12, padding: '12px 14px', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
            >
              <span>{abierta ? '▾' : '▸'} 🌿 Jardín propio</span>
              <span style={{ fontWeight: 400, fontSize: 13 }}>{lotesJardin.length} categorías · {nPlantas} plantas</span>
            </div>
          )
        })()}
        {/* Las compras de Jardín propio van primero, justo debajo de su carpeta */}
        {[...lotes].sort((x, y) => Number(/^Jardín propio/.test(y.nota || '')) - Number(/^Jardín propio/.test(x.nota || ''))).map(lote => {
          const lineas = comprasByLote[lote.id] || []
          if (lineas.length === 0) return null
          if (/^Jardín propio/.test(lote.nota || '') && !(openCards.has('folder-jardin') || ingresosSearch || ingresosDate || ingresosCategoria !== 'all' || ingresosStatus !== 'all')) return null
          const { subtotal, extras, total: totalLote, lineas: lineasConProrrateo } = loteProration(lote, lineas)
          const editing = editingLoteId === lote.id
          const loteDraft = loteDrafts[lote.id] || {}
          return (
            <div key={lote.id} className="admin-item lote-group collapsible-card" data-open={(openCards.has(`cl-${lote.id}`) || editing) ? 'true' : 'false'} style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box', background: statusPastelBg(lineas, 'recibido'), ...(/^Jardín propio/.test(lote.nota || '') ? { width: 'auto', marginLeft: 16, borderLeft: '4px solid #9CCB92' } : {}) }}>
              <div className="admin-item-info" style={{ width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                <div className="card-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong onClick={() => toggleCard(`cl-${lote.id}`)} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>{(() => {
                    const abiertaC = openCards.has(`cl-${lote.id}`) || editing
                    const titulo = abiertaC
                      ? `🧺 Compra #${lote.numero}${lote.nota ? ` — ${lote.nota.replace(/^Jardín propio · /, '')}` : ''}`
                      : `🧺 Compra #${lote.numero}${(lote.proveedor || lote.nota) ? ` — ${(lote.proveedor || lote.nota).replace(/^Jardín propio · /, '')}` : ''}`
                    return (
                      <>
                        <span style={{ display: 'inline-block', fontSize: 30, lineHeight: 1, minWidth: 34, marginRight: 6, verticalAlign: 'middle', color: '#4f6b3a' }}>{abiertaC ? '▾' : '▸'}</span>
                        {titulo}
                      </>
                    )
                  })()}</strong>
                  <button type="button" onClick={() => editing ? finishEditingLote(lote, lineasConProrrateo) : setEditingLoteId(lote.id)}>
                    {editing ? '✅ Listo' : '✏️ Editar'}
                  </button>
                </div>
                {editing ? (
                  <label>Proveedor: <input value={loteDraft.proveedor ?? (lote.proveedor || '')} onChange={e => setLoteDraftField(lote.id, 'proveedor', e.target.value)} /></label>
                ) : (
                  <span>Proveedor: {lote.proveedor || '—'}</span>
                )}
                {editing ? (
                  <label>Fecha: <input type="date" value={loteDraft.fecha ?? dateToInputValue(lote.created_at)} onChange={e => setLoteDraftField(lote.id, 'fecha', e.target.value)} /></label>
                ) : (
                  <span>Fecha: {new Date(lote.created_at).toLocaleDateString()}</span>
                )}

                <p style={{ fontSize: '0.7rem', color: '#8a8a7a', margin: '8px 0 2px', textAlign: 'center' }}>◀ Deslizá la tabla para ver más columnas ▶</p>
                <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', marginTop: 2, borderRadius: 8, border: '1px solid #ddd', boxShadow: '0 1px 2px rgba(0,0,0,0.06)', boxSizing: 'border-box' }}>
                  <table className="invoice-table" style={{ borderCollapse: 'collapse', width: '100%', minWidth: 380, fontSize: 11 }}>
                    <thead>
                      <tr style={{ background: '#f3ecdd' }}>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Foto</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'normal', maxWidth: 60, wordBreak: 'break-word' }}>Nombre</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Cant</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Unit</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Tot</th>
                        <th title="Precio por unidad con el envío y los varios ya repartidos" style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Pror.</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Total</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineasConProrrateo.map(c => {
                        const lineDraft = compraDrafts[c.id] || {}
                        return (
                        <tr key={c.id}>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {compraFoto(c) ? <img src={compraFoto(c)} alt={compraNombre(c)} onClick={() => setFotoGrande({ url: compraFoto(c), nombre: compraNombre(c) })} style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 3, cursor: 'zoom-in' }} /> : '—'}
                            {editing && (
                              <label className="file-label" style={{ display: 'block', marginTop: 1, fontSize: 8, background: 'transparent', color: 'inherit', border: '1px solid #ccc' }}>
                                📷
                                <input
                                  type="file"
                                  accept="image/*"
                                  style={{ display: 'none' }}
                                  onChange={async e => {
                                    const file = e.target.files[0]
                                    e.target.value = ''
                                    if (!file) return
                                    const url = await uploadImage(file)
                                    if (url) updateCompraField(c, 'image_url', url)
                                  }}
                                />
                              </label>
                            )}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', whiteSpace: 'normal', maxWidth: 60, wordBreak: 'break-word' }}>
                            {editing ? <input value={lineDraft.plant_name ?? compraNombre(c)} onChange={e => setLineDraft(c.id, 'plant_name', e.target.value)} style={{ width: 60, fontSize: 11 }} /> : compraNombre(c)}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {editing ? <input type="number" value={lineDraft.quantity ?? c.quantity} onChange={e => setLineDraft(c.id, 'quantity', e.target.value)} style={{ width: 34, fontSize: 11 }} /> : c.quantity}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {editing ? <input type="number" step="0.01" value={lineDraft.unit_cost ?? c.unit_cost} onChange={e => setLineDraft(c.id, 'unit_cost', e.target.value)} style={{ width: 48, fontSize: 11 }} /> : `$${Number(c.unit_cost).toFixed(2)}`}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${c._value.toFixed(2)}</td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${(Number(c.quantity) > 0 ? c._lineTotal / Number(c.quantity) : 0).toFixed(2)}</td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${c._lineTotal.toFixed(2)}</td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <StatusChecklist
                              steps={[{ key: 'pedido', label: 'Pedido' }, { key: 'pagado', label: 'Pagado' }, { key: 'recibido', label: 'Recibido' }]}
                              values={{ pedido: true, pagado: pagadoDe(c), recibido: recibidoDe(c) }}
                              onToggle={(flag, val) => toggleCompraFlag(c, flag, val)}
                              disabled={approvingIds.includes(c.id)}
                              anticipo={Number(c.anticipo) || 0}
                              onAnticipoSave={val => updateCompraAnticipo(c, val)}
                            />
                          </td>
                        </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Subtotal</td><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${subtotal.toFixed(2)}</td></tr>
                      <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 1</td><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>{editing ? <input type="number" step="0.01" value={loteDraft.envio1 ?? (lote.envio1 || 0)} onChange={e => setLoteDraftField(lote.id, 'envio1', e.target.value)} style={{ width: 70, fontSize: 11 }} /> : `$${Number(lote.envio1 || 0).toFixed(2)}`}</td></tr>
                      <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 2</td><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>{editing ? <input type="number" step="0.01" value={loteDraft.envio2 ?? (lote.envio2 || 0)} onChange={e => setLoteDraftField(lote.id, 'envio2', e.target.value)} style={{ width: 70, fontSize: 11 }} /> : `$${Number(lote.envio2 || 0).toFixed(2)}`}</td></tr>
                      <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Varios</td><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>{editing ? <input type="number" step="0.01" value={loteDraft.varios ?? (lote.varios || 0)} onChange={e => setLoteDraftField(lote.id, 'varios', e.target.value)} style={{ width: 70, fontSize: 11 }} /> : `$${Number(lote.varios || 0).toFixed(2)}`}</td></tr>
                      <tr style={{ background: '#f3ecdd' }}><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd' }}><strong>Total</strong></td><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right' }}><strong>${totalLote.toFixed(2)}</strong></td></tr>
                    </tfoot>
                  </table>
                </div>

                {!/^Jardín propio/.test(lote.nota || '') && (() => {
                  const filas = lineasConProrrateo.map(c => ({ c, r: reparto[c.id] })).filter(f => f.r)
                  if (filas.length === 0) return null
                  const tot = filas.reduce((a, f) => ({
                    cantidad: a.cantidad + f.r.cantidad, vendidas: a.vendidas + f.r.vendidas, sembradas: a.sembradas + f.r.sembradas,
                    quedan: a.quedan + f.r.quedan, costo: a.costo + f.r.costo, ingresos: a.ingresos + f.r.ingresos, ganancia: a.ganancia + f.r.ganancia,
                  }), { cantidad: 0, vendidas: 0, sembradas: 0, quedan: 0, costo: 0, ingresos: 0, ganancia: 0 })
                  const th = { padding: '3px 4px', border: '1px solid #ddd', whiteSpace: 'nowrap' }
                  const td = { padding: '3px 4px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }
                  const colorG = g => (g >= 0 ? '#2f6b3a' : '#a33')
                  return (
                    <details style={{ marginTop: 10 }}>
                      <summary style={{ cursor: 'pointer', fontSize: 15, fontWeight: 700, padding: '8px 0' }}>📊 Ganancia de esta compra <span style={{ fontWeight: 400, color: '#7a7060' }}>(estimado)</span></summary>
                      <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginTop: 4, borderRadius: 8, border: '1px solid #ddd' }}>
                        <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 420, fontSize: 11 }}>
                          <thead>
                            <tr style={{ background: '#f3ecdd' }}>
                              <th style={{ ...th, whiteSpace: 'normal', textAlign: 'left' }}>Planta</th>
                              <th style={th}>Comp.</th><th style={th}>Vend.</th><th style={th}>Semb.</th><th style={th}>Quedan</th>
                              <th style={th}>Comprado</th><th style={th}>Vendido</th><th style={th}>Falta / Sobra</th><th style={th}>Ganancia</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filas.map(({ c, r }) => (
                              <tr key={c.id}>
                                <td style={{ ...td, textAlign: 'left', whiteSpace: 'normal', wordBreak: 'break-word', maxWidth: 90 }}>{compraNombre(c)}</td>
                                <td style={td}>{r.cantidad}</td><td style={td}>{r.vendidas}</td><td style={td}>{r.sembradas}</td><td style={td}>{r.quedan}</td>
                                <td style={td}>{dinero(r.costo)}</td><td style={td}>{dinero(r.ingresos)}</td>
                                <td style={{ ...td, fontWeight: 700, color: colorG(r.ingresos - r.costo) }}>{r.ingresos - r.costo >= 0 ? `sobra ${dinero(r.ingresos - r.costo)}` : `falta ${dinero(r.costo - r.ingresos)}`}</td>
                                <td style={{ ...td, fontWeight: 700, color: colorG(r.ganancia) }}>{dinero(r.ganancia)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr style={{ background: '#f3ecdd', fontWeight: 700 }}>
                              <td style={{ ...td, textAlign: 'left' }}>Total</td>
                              <td style={td}>{tot.cantidad}</td><td style={td}>{tot.vendidas}</td><td style={td}>{tot.sembradas}</td><td style={td}>{tot.quedan}</td>
                              <td style={td}>{dinero(tot.costo)}</td><td style={td}>{dinero(tot.ingresos)}</td>
                              <td style={{ ...td, color: colorG(tot.ingresos - tot.costo) }}>{tot.ingresos - tot.costo >= 0 ? `sobra ${dinero(tot.ingresos - tot.costo)}` : `falta ${dinero(tot.costo - tot.ingresos)}`}</td>
                              <td style={{ ...td, color: colorG(tot.ganancia) }}>{dinero(tot.ganancia)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                      <p style={{ fontSize: 11, color: '#8a8a7a', margin: '4px 0 0' }}>
                        Falta / Sobra = lo vendido − lo comprado, en dinero real (sin contar lo que queda ni lo sembrado). Ganancia = vendido + lo que queda al precio de venta − comprado + sembradas a costo. Las ventas y siembras se descuentan de la compra más vieja primero.
                      </p>
                    </details>
                  )
                })()}

                <div className="admin-item-actions" style={{ marginTop: 8 }}>
                  {lineas.some(c => c.status === 'pedido') && (
                    <button onClick={() => markLotePagado(lote.id)} disabled={lineas.some(c => approvingIds.includes(c.id))}>
                      Marcar toda la compra como pagada
                    </button>
                  )}
                  {lineas.some(c => c.status === 'pagado') && (
                    <button onClick={() => markLoteRecibido(lote.id)} disabled={lineas.some(c => approvingIds.includes(c.id))}>
                      Marcar toda la compra como recibida
                    </button>
                  )}
                  <button onClick={() => openLoteNote(lote)}>
                    📝 {(lote.content_blocks && lote.content_blocks.length > 0) ? 'Editar nota de la compra' : 'Agregar nota de la compra'}
                  </button>
                  <button onClick={() => setAddToLoteId(addToLoteId === lote.id ? null : lote.id)}>
                    ➕ Agregar planta
                  </button>
                  <button onClick={() => sendCompraInvoiceWhatsApp(lote, lineasConProrrateo, subtotal, totalLote)}>
                    💬 Enviar factura por WhatsApp
                  </button>
                  <button onClick={() => deleteLote(lote.id)} className="danger">
                    🗑️ Eliminar compra
                  </button>
                </div>
                {addToLoteId === lote.id && (
                  <div className="admin-form" style={{ marginTop: 8 }}>
                    <h4>Agregar planta olvidada a esta compra</h4>
                    <select className="gallery-select" value={loteLinePlantCategory} onChange={e => setLoteLinePlantCategory(e.target.value)}>
                      <option value="all">Todas las categorías</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
                    </select>
                    <input
                      className="order-search"
                      placeholder="Buscar planta por nombre..."
                      value={loteLinePlantSearch}
                      onChange={e => setLoteLinePlantSearch(e.target.value)}
                    />
                    {(loteLinePlantSearch.trim() || loteLinePlantCategory !== 'all') ? (
                      <PlantPicker
                        list={plants
                          .filter(p => loteLinePlantCategory === 'all' || p.category_id === loteLinePlantCategory)
                          .filter(p => p.name.toLowerCase().includes(loteLinePlantSearch.trim().toLowerCase()))}
                        selectedId={addToLoteForm.plant_id}
                        onSelect={id => setAddToLoteForm({ ...addToLoteForm, plant_id: id, new_plant_name: '', new_plant_category: '' })}
                      />
                    ) : (
                      <p className="status-msg" style={{ margin: '4px 0' }}>
                        {addToLoteForm.plant_id ? `✓ ${plants.find(p => p.id === addToLoteForm.plant_id)?.name || ''}` : 'Elige una categoría o escribe para buscar'}
                      </p>
                    )}
                    <p style={{ margin: '4px 0', fontSize: '0.8rem', color: '#6b6b5f' }}>— o registra una planta nueva —</p>
                    <input placeholder="Nombre de planta nueva" value={addToLoteForm.new_plant_name} onChange={e => setAddToLoteForm({ ...addToLoteForm, plant_id: '', new_plant_name: e.target.value })} />
                    <select value={addToLoteForm.new_plant_category} onChange={e => setAddToLoteForm({ ...addToLoteForm, new_plant_category: e.target.value })}>
                      <option value="">Selecciona categoría</option>
                      {assignableCategories().map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <input placeholder="Cantidad" type="number" value={addToLoteForm.quantity} onChange={e => setAddToLoteForm({ ...addToLoteForm, quantity: e.target.value })} />
                    <input placeholder="Precio de compra (opcional)" type="number" step="0.01" value={addToLoteForm.unit_cost} onChange={e => setAddToLoteForm({ ...addToLoteForm, unit_cost: e.target.value })} />
                    <input placeholder="Precio de venta (opcional)" type="number" step="0.01" value={addToLoteForm.sale_price} onChange={e => setAddToLoteForm({ ...addToLoteForm, sale_price: e.target.value })} />
                    <input type="file" accept="image/*" onChange={e => setAddToLoteForm({ ...addToLoteForm, file: e.target.files[0] })} />
                    <label className="icon-btn-text" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>
                      📸 Cargar varias fotos (una planta por foto, con la categoría elegida arriba)
                      <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => { addBulkPhotosToExistingLote(lote, e.target.files); e.target.value = '' }} />
                    </label>
                    <div className="admin-item-actions">
                      <button type="button" onClick={() => saveAddToLote(lote)} disabled={savingAddToLote}>
                        {savingAddToLote ? 'Guardando...' : 'Guardar planta'}
                      </button>
                      <button type="button" onClick={() => setAddToLoteId(null)}>Cancelar</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {comprasSinLote.map(c => (
          <div key={c.id} className="admin-item">
            {compraFoto(c) ? <img src={compraFoto(c)} alt={compraNombre(c)} onClick={() => setFotoGrande({ url: compraFoto(c), nombre: compraNombre(c) })} style={{ cursor: 'zoom-in' }} /> : <div className="no-img-sm">Sin foto</div>}
            <div className="admin-item-info">
              <input
                key={`${c.id}-${compraNombre(c)}`}
                defaultValue={compraNombre(c)}
                onBlur={e => updateCompraField(c, 'plant_name', e.target.value)}
                style={{ fontWeight: 'bold', fontSize: '1rem', width: '100%', boxSizing: 'border-box' }}
              />
              <label>Procedencia: <input defaultValue={c.proveedor || ''} onBlur={e => updateCompraField(c, 'proveedor', e.target.value)} /></label>
              <span className={`order-badge order-${c.status}`}>{c.status}</span>
              <span>Pedido: {new Date(c.created_at).toLocaleDateString()}</span>
              {c.fecha_pago && <span>Pagado: {new Date(c.fecha_pago).toLocaleDateString()}</span>}
              {c.fecha_recibido && <span>Recibido: {new Date(c.fecha_recibido).toLocaleDateString()}</span>}
              <div className="admin-item-controls">
                <label>Cant.: <input type="number" defaultValue={c.quantity} onBlur={e => updateCompraField(c, 'quantity', e.target.value)} /></label>
                <label>Costo: $<input type="number" step="0.01" defaultValue={c.unit_cost} onBlur={e => updateCompraField(c, 'unit_cost', e.target.value)} /></label>
                <label>Venta: $<input type="number" step="0.01" defaultValue={c.sale_price ?? ''} onBlur={e => updateCompraField(c, 'sale_price', e.target.value)} /></label>
              </div>
              <span>Total compra: ${Number(c.total).toFixed(2)}</span>
              <div className="admin-item-actions">
                {c.status === 'pedido' && (
                  <button onClick={() => toggleCompraFlag(c, 'pagado', true)} disabled={approvingIds.includes(c.id)}>
                    {approvingIds.includes(c.id) ? 'Procesando...' : 'Marcar como pagado'}
                  </button>
                )}
                {c.status === 'pagado' && (
                  <button onClick={() => toggleCompraFlag(c, 'recibido', true)} disabled={approvingIds.includes(c.id)}>
                    {approvingIds.includes(c.id) ? 'Procesando...' : 'Marcar como recibido'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {loteNoteModalOpen && createPortal(
        <div className="admin-sheet-overlay" style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="free-note-modal" onClick={e => e.stopPropagation()}>
            <div className="free-note-modal-header">
              <h4>Nota de la compra #{lotes.find(l => l.id === currentNoteLoteId)?.numero || ''}</h4>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => {
                  const hasUnsaved = loteNoteCurrentText.trim().length > 0
                  if (hasUnsaved && !confirm('¿Cerrar sin guardar? Perderás lo que escribiste.')) return
                  setLoteNoteModalOpen(false)
                }}
              >✕</button>
            </div>
            <div className="free-note-sheet">
              {loteNoteBlocks.map((b, i) => (
                <div key={i} className="note-sheet-block">
                  {b.type === 'text' && <p>{b.content}</p>}
                  {b.type === 'photo' && <img src={b.url || URL.createObjectURL(b.file)} alt="" className="note-sheet-photo" />}
                  {b.type === 'video' && (
                    <NoteVideo src={b.url || URL.createObjectURL(b.file)} className="note-video" />
                  )}
                </div>
              ))}
              <textarea
                className="note-sheet-textarea"
                placeholder={loteNoteBlocks.length > 0 ? 'Sigue escribiendo...' : 'Escribe cómo fue esta compra...'}
                rows={loteNoteBlocks.length > 0 ? 2 : 4}
                value={loteNoteCurrentText}
                onChange={e => setLoteNoteCurrentText(e.target.value)}
                autoFocus
              />
              <div className="note-sheet-toolbar">
                <label className="icon-btn" title="Elegir foto de galería">
                  🖼️
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={e => { insertPhotoBlockToLoteNote(e.target.files[0]); e.target.value = '' }}
                  />
                </label>
                <label className="icon-btn" title="Tomar foto">
                  📷
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    style={{ display: 'none' }}
                    onChange={e => { insertPhotoBlockToLoteNote(e.target.files[0]); e.target.value = '' }}
                  />
                </label>
                <button type="button" className="icon-btn" title="Pegar enlace de video (Google Drive, YouTube)" onClick={() => agregarEnlaceVideo(insertVideoBlockToLoteNote)}>🔗🎥</button>
                {loteNoteBlocks.length > 0 && (
                  <button type="button" className="icon-btn-text" onClick={removeLastLoteNoteBlock}>Deshacer</button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  title="Compartir por WhatsApp"
                  disabled={sharingNotes}
                  onClick={() => shareLoteNote(lotes.find(l => l.id === currentNoteLoteId))}
                >
                  📲
                </button>
                <button type="button" className="save-note-btn-inline" onClick={saveLoteNote} disabled={savingLoteNote}>
                  {savingLoteNote ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {facturaScanOpen && createPortal(
        <div className="admin-sheet-overlay" onClick={() => setFacturaScanOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 3000 }}>
          <div className="admin-sheet" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <div className="admin-sheet-header">
              <button className="admin-sheet-back" onClick={() => setFacturaScanOpen(false)}>← Cancelar</button>
              <h2>📷 Revisar factura escaneada</h2>
            </div>
            <div className="admin-sheet-body" style={{ overflow: 'visible', maxHeight: 'none', height: 'auto' }}>
              <p style={{ fontSize: '0.8rem', color: '#8a8a7a', marginTop: 0 }}>
                Revisa y corrige los datos antes de guardar. Si un producto ya existe en tu catálogo (aunque cambien tildes, mayúsculas o comillas) se vincula a esa planta, sin duplicarla ni tocar sus fotos y notas. Revisa la línea de estado bajo cada producto.
              </p>

              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 2 }}>Proveedor</label>
              <input
                value={facturaData.proveedor}
                onChange={e => updateFacturaField('proveedor', e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc', marginBottom: 10 }}
              />

              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 2 }}>Fecha de la compra</label>
              <input
                type="date"
                value={facturaData.fecha || ''}
                onChange={e => updateFacturaField('fecha', e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc', marginBottom: 14 }}
              />

              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 6 }}>Productos detectados</label>
              {(() => {
                const plantasOrdenadas = [...plants].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es', { numeric: true, sensitivity: 'base' }))
                return facturaData.items.map((item, idx) => {
                  const enlazada = item.plant_id ? plants.find(p => p.id === item.plant_id) : null
                  const sugeridas = enlazada ? [] : buscarPlantaParecida(item.nombre, plants).parecidas
                  return (
                    <div key={idx} style={{ marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          placeholder="Nombre del producto"
                          value={item.nombre}
                          onChange={e => updateFacturaItem(idx, 'nombre', e.target.value)}
                          style={{ flex: '2 1 140px', padding: 8, borderRadius: 6, border: '1px solid #ccc', boxSizing: 'border-box' }}
                        />
                        <input
                          type="number"
                          placeholder="Cant."
                          value={item.cantidad}
                          onChange={e => updateFacturaItem(idx, 'cantidad', e.target.value)}
                          style={{ flex: '1 1 60px', padding: 8, borderRadius: 6, border: '1px solid #ccc', boxSizing: 'border-box' }}
                        />
                        <input
                          type="number"
                          placeholder="P. Unit"
                          value={item.precio_unitario}
                          onChange={e => updateFacturaItem(idx, 'precio_unitario', e.target.value)}
                          style={{ flex: '1 1 70px', padding: 8, borderRadius: 6, border: '1px solid #ccc', boxSizing: 'border-box' }}
                        />
                        <button type="button" className="danger" onClick={() => removeFacturaItem(idx)}>🗑️</button>
                      </div>
                      <div style={{ marginTop: 4, fontSize: '0.78rem', fontWeight: 600, color: enlazada ? '#2F5C3A' : '#7a6a2a' }}>
                        {enlazada ? `🔗 Se vincula a tu planta existente: ${enlazada.name}${normalizarNombrePlanta(enlazada.name) !== normalizarNombrePlanta(item.nombre) ? ' (el nombre es parecido, no igual: verifica)' : ''}` : '🆕 Se creará como planta nueva'}
                      </div>
                      {sugeridas.length > 0 && (
                        <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.78rem' }}>
                          <span>¿Es alguna de estas?</span>
                          {sugeridas.map(sg => (
                            <button key={sg.id} type="button" onClick={() => updateFacturaItem(idx, 'plant_id', sg.id)}
                              style={{ padding: '4px 10px', borderRadius: 14, border: '1px solid #6E8161', background: '#fff', color: '#4B5A46', cursor: 'pointer', fontSize: '0.78rem' }}>
                              🔗 {sg.name}
                            </button>
                          ))}
                        </div>
                      )}
                      <select
                        value={item.plant_id || ''}
                        onChange={e => updateFacturaItem(idx, 'plant_id', e.target.value)}
                        style={{ width: '100%', marginTop: 4, padding: 6, borderRadius: 6, border: '1px solid #ccc', fontSize: '0.8rem', boxSizing: 'border-box' }}
                      >
                        <option value="">🆕 Crear como planta nueva</option>
                        {plantasOrdenadas.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      {!item.plant_id && (
                        <select
                          value={item.category_id || ''}
                          onChange={e => updateFacturaItem(idx, 'category_id', e.target.value)}
                          style={{ width: '100%', marginTop: 4, padding: 6, borderRadius: 6, border: '1px solid #ccc', fontSize: '0.8rem', boxSizing: 'border-box' }}
                        >
                          <option value="">📁 Categoría (opcional, puedes elegirla después)</option>
                          {assignableCategories().map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
                        </select>
                      )}
                    </div>
                  )
                })
              })()}
              <button type="button" onClick={addFacturaItem} style={{ marginBottom: 14 }}>➕ Agregar producto</button>

              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 2 }}>Envío / delivery (opcional)</label>
              <input
                type="number"
                placeholder="0.00"
                value={facturaData.envio}
                onChange={e => updateFacturaField('envio', e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, border: '1px solid #ccc', marginBottom: 10 }}
              />

              {(facturaData.subtotal || facturaData.total) && (
                <p style={{ fontSize: '0.8rem', color: '#8a8a7a' }}>
                  Detectado en la factura — Subtotal: {facturaData.subtotal || '—'} · Total: {facturaData.total || '—'}
                  {' '}(referencia; el total real de la compra en el panel se calcula por producto).
                </p>
              )}

              <div className="admin-item-actions" style={{ marginTop: 10 }}>
                <button type="button" onClick={saveFacturaCompra} disabled={savingFactura}>
                  {savingFactura ? 'Guardando...' : 'Guardar compra'}
                </button>
                <button type="button" onClick={() => setFacturaScanOpen(false)}>Cancelar</button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      </>
      )}

      {ingresosSubTab === 'semillas' && (
        <div className="seed-batches-tab">
          {!sbFormOpen ? (
            <button
              type="button"
              className="full-form-btn"
              onClick={() => { resetSbForm(); setSbFormOpen(true) }}
              style={{ background: '#4a5d3a', color: '#fff', border: 'none', padding: '14px 22px', borderRadius: 8, fontSize: '1.05rem', fontWeight: 700, boxShadow: '0 3px 6px rgba(0,0,0,0.2)', marginBottom: 14 }}
            >
              🌰 Nuevo ingreso de semillas
            </button>
          ) : (
            <div className="seed-form" style={{ marginBottom: 16 }}>
              <h4 style={{ margin: '0 0 4px', color: 'var(--sage-dark)' }}>🌰 Nuevo ingreso de semillas</h4>
              <select value={sbForm.origen} onChange={e => { setSbPlantTerm(''); setSbForm({ ...sbForm, origen: e.target.value, plant_id: '' }) }}>
                <option value="cosecha">🌱 Cosecha de mi planta</option>
                <option value="compra">🛒 Compra a proveedor</option>
              </select>

              {sbForm.origen === 'cosecha' && (
                (() => {
                  const elegida = sbForm.plant_id ? plants.find(pl => pl.id === sbForm.plant_id) : null
                  if (elegida) {
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', border: '1px solid #d8cfb8', borderRadius: 8, background: '#fff' }}>
                        <span style={{ flex: 1 }}>🌱 Cosecha de: <strong>{elegida.name}</strong></span>
                        <button type="button" aria-label="Cambiar planta" onClick={() => { onSbFormPlantChange(''); setSbPlantTerm('') }}
                          style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer' }}>✕</button>
                      </div>
                    )
                  }
                  const coincidencias = sbPlantTerm.trim() ? plants.filter(pl => coincideBusqueda(pl.name, sbPlantTerm)).slice(0, 12) : []
                  return (
                    <>
                      <input placeholder="🔍 Busca la planta (ej. lirio)…" value={sbPlantTerm} onChange={e => setSbPlantTerm(e.target.value)} />
                      {coincidencias.length > 0 && (
                        <div style={{ background: '#fff', border: '1px solid #d8cfb8', borderRadius: 10, overflowY: 'auto', maxHeight: 260 }}>
                          {coincidencias.map(pl => (
                            <button key={pl.id} type="button" onClick={() => { onSbFormPlantChange(pl.id); setSbPlantTerm('') }}
                              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', background: '#fff', border: 'none', borderBottom: '1px solid #f0eadb', borderRadius: 0, boxShadow: 'none', padding: '6px 8px', minHeight: 0, color: '#3b3b32', cursor: 'pointer' }}>
                              {pl.image_url
                                ? <img src={pl.image_url} alt="" loading="lazy" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                                : <span style={{ width: 40, height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px dashed #ccc', borderRadius: 8 }}>🌱</span>}
                              <span style={{ fontWeight: 600, fontSize: 14 }}>{pl.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {sbPlantTerm.trim() && coincidencias.length === 0 && <small style={{ color: '#7a7060' }}>No hay plantas con ese nombre.</small>}
                    </>
                  )
                })()
              )}

              {sbForm.origen === 'compra' && (
                <input
                  placeholder="Proveedor"
                  value={sbForm.proveedor}
                  onChange={e => setSbForm({ ...sbForm, proveedor: e.target.value })}
                />
              )}

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--dark)' }}>
                <input
                  type="checkbox"
                  checked={sbForm.es_noid}
                  onChange={e => setSbForm({ ...sbForm, es_noid: e.target.checked, category_id: e.target.checked ? '' : sbForm.category_id })}
                />
                No sé qué es todavía (NOID)
              </label>

              {!sbForm.es_noid && (
                <>
                  <input
                    placeholder="Nombre (opcional por ahora)"
                    value={sbForm.nombre}
                    onChange={e => setSbForm({ ...sbForm, nombre: e.target.value })}
                  />
                  <select value={sbForm.category_id} onChange={e => setSbForm({ ...sbForm, category_id: e.target.value })} disabled={sbForm.origen === 'cosecha' && !!sbForm.plant_id}>
                    <option value="">Elige categoría...</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.emoji} {cat.name}</option>
                    ))}
                  </select>
                </>
              )}

              <input
                type="number"
                placeholder="Cantidad de semillas"
                value={sbForm.cantidad_semillas}
                onChange={e => setSbForm({ ...sbForm, cantidad_semillas: e.target.value })}
              />
              <label className="seed-form-field-label">
                Fecha
                <input
                  type="date"
                  value={sbForm.fecha || localDateISO()}
                  onChange={e => setSbForm({ ...sbForm, fecha: e.target.value })}
                />
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="Precio de venta (opcional, para vender las semillas)"
                value={sbForm.price}
                onChange={e => setSbForm({ ...sbForm, price: e.target.value })}
              />
              <label className="seed-form-field-label">
                📷 Foto (opcional, es la que se ve en Galería)
                <input type="file" accept="image/*" onChange={e => setSbFormFile(e.target.files[0] || null)} />
              </label>
              {sbFormFile && <img src={URL.createObjectURL(sbFormFile)} alt="" style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 8 }} />}
              <div className="admin-item-actions">
                <button type="button" onClick={saveSeedBatch}>Guardar</button>
                <button type="button" onClick={() => setSbFormOpen(false)}>Cancelar</button>
              </div>
            </div>
          )}

          {seedBatches.length === 0 ? (
            <p className="status-msg">Todavía no has registrado ningún lote de semillas.</p>
          ) : (
            <div className="admin-list">
              {seedBatches.map(batch => {
                const categoria = categories.find(c => c.id === batch.category_id)
                const plantaOrigen = plants.find(p => p.id === batch.plant_id)
                const converting = sbConvertId === batch.id
                const editingBatch = editingSeedBatchId === batch.id
                return (
                  <div key={batch.id} className="admin-item lote-group collapsible-card" data-open={(openCards.has(`sb-${batch.id}`) || editingBatch) ? 'true' : 'false'} style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box' }}>
                    <div className="admin-item-info" style={{ width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                      <div className="card-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong onClick={() => toggleCard(`sb-${batch.id}`)} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>{(openCards.has(`sb-${batch.id}`) || editingBatch) ? '▾' : '▸'} 🌰 {batch.es_noid ? 'NOID' : (batch.nombre || 'Sin nombre')}{categoria ? ` · ${categoria.emoji} ${categoria.name}` : ''}</strong>
                        <button type="button" onClick={() => setEditingSeedBatchId(editingBatch ? null : batch.id)}>
                          {editingBatch ? '✅ Listo' : '✏️ Editar'}
                        </button>
                      </div>
                      {editingBatch ? (
                        <>
                          <label>Nombre: <input defaultValue={batch.nombre || ''} onBlur={e => updateSeedBatchField(batch.id, 'nombre', e.target.value)} /></label>
                          <label>
                            Categoría:{' '}
                            <select defaultValue={batch.category_id || ''} onChange={e => updateSeedBatchField(batch.id, 'category_id', e.target.value || null)}>
                              <option value="">Sin categoría</option>
                              {assignableCategories().map(cat => (
                                <option key={cat.id} value={cat.id}>{cat.emoji} {cat.name}</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            NOID:{' '}
                            <input type="checkbox" defaultChecked={batch.es_noid} onChange={e => updateSeedBatchField(batch.id, 'es_noid', e.target.checked)} />
                          </label>
                          {batch.origen === 'compra' && (
                            <label>Proveedor: <input defaultValue={batch.proveedor || ''} onBlur={e => updateSeedBatchField(batch.id, 'proveedor', e.target.value)} /></label>
                          )}
                          <label>Fecha: <input type="date" defaultValue={batch.fecha} onChange={e => updateSeedBatchField(batch.id, 'fecha', e.target.value)} /></label>
                        </>
                      ) : (
                        <>
                          <span>{batch.origen === 'cosecha' ? `Cosecha de ${plantaOrigen?.name || 'planta'}` : `Compra${batch.proveedor ? ` a ${batch.proveedor}` : ''}`}</span>
                          <span>Fecha: {new Date(batch.fecha + 'T00:00:00').toLocaleDateString()}</span>
                        </>
                      )}

                      <p style={{ fontSize: '0.7rem', color: '#8a8a7a', margin: '8px 0 2px', textAlign: 'center' }}>◀ Deslizá la tabla para ver más columnas ▶</p>
                      <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', marginTop: 2, borderRadius: 8, border: '1px solid #ddd', boxShadow: '0 1px 2px rgba(0,0,0,0.06)', boxSizing: 'border-box' }}>
                        <table className="invoice-table" style={{ borderCollapse: 'collapse', width: '100%', minWidth: 380, fontSize: 11 }}>
                          <thead>
                            <tr style={{ background: '#f3ecdd' }}>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Semillas</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Costo</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Estado</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                <input type="number" step="1" min="0" defaultValue={batch.cantidad_semillas} onBlur={e => updateSeedBatchField(batch.id, 'cantidad_semillas', Number(e.target.value) || 0)} style={{ width: 50, fontSize: 11 }} />
                              </td>
                              <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                <input type="number" step="0.01" defaultValue={batch.costo || 0} onBlur={e => updateSeedBatchField(batch.id, 'costo', Number(e.target.value) || 0)} style={{ width: 55, fontSize: 11 }} />
                              </td>
                              <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                <select defaultValue={batch.estado} onChange={e => updateSeedBatchField(batch.id, 'estado', e.target.value)} style={{ fontSize: 11 }}>
                                  <option value="semillas">semillas</option>
                                  <option value="sembrado">sembrado</option>
                                  <option value="en_crecimiento">en crecimiento</option>
                                  <option value="catalogado">catalogado</option>
                                </select>
                              </td>
                            </tr>
                          </tbody>
                          <tfoot>
                            <tr><td colSpan={1} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Subtotal</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${Number(batch.costo || 0).toFixed(2)}</td></tr>
                            <tr><td colSpan={1} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 1</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" step="0.01" defaultValue={batch.envio1 || 0} onBlur={e => updateSeedBatchField(batch.id, 'envio1', Number(e.target.value) || 0)} style={{ width: 60, fontSize: 11 }} /></td></tr>
                            <tr><td colSpan={1} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 2</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" step="0.01" defaultValue={batch.envio2 || 0} onBlur={e => updateSeedBatchField(batch.id, 'envio2', Number(e.target.value) || 0)} style={{ width: 60, fontSize: 11 }} /></td></tr>
                            <tr><td colSpan={1} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Varios</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" step="0.01" defaultValue={batch.varios || 0} onBlur={e => updateSeedBatchField(batch.id, 'varios', Number(e.target.value) || 0)} style={{ width: 60, fontSize: 11 }} /></td></tr>
                            <tr style={{ background: '#f3ecdd' }}><td colSpan={1} style={{ padding: '3px 2px', border: '1px solid #ddd' }}><strong>Total</strong></td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right' }}><strong>${(Number(batch.costo || 0) + Number(batch.envio1 || 0) + Number(batch.envio2 || 0) + Number(batch.varios || 0)).toFixed(2)}</strong></td></tr>
                          </tfoot>
                        </table>
                      </div>

                      <div className="plant-quick-edit-prices" style={{ marginTop: 8 }}>
                        <label>Venta $<input type="number" step="0.01" defaultValue={batch.price || ''} onBlur={e => updateSeedBatchField(batch.id, 'price', Number(e.target.value) || null)} /></label>
                        <label>Stock semillas: <input type="number" defaultValue={batch.stock || 0} onBlur={e => updateSeedBatchField(batch.id, 'stock', Number(e.target.value) || 0)} /></label>
                      </div>
                      <div style={{ marginTop: 8, display: 'flex', width: '100%' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>Sembradas: <input type="number" step="1" min="0" defaultValue={batch.sembradas || 0} onBlur={e => updateSeedBatchField(batch.id, 'sembradas', Number(e.target.value) || 0)} style={{ width: 70 }} /></label>
                      </div>
                      <p className="status-msg" style={{ margin: '4px 0 0', fontSize: 11.5 }}>✏️ "Sembradas" es solo para corregir lotes viejos con la cuenta descuadrada — no descuenta stock por sí solo (eso ya lo hace el botón 🌱 Sembrar semillas).</p>

                      {batch.converted_plant_id ? (
                        <p className="status-msg" style={{ margin: '8px 0 0' }}>🪴 Ya se convirtió en planta: se vende desde la ficha de la planta.</p>
                      ) : (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontWeight: 600 }}>
                          <input type="checkbox" checked={!!batch.en_venta} onChange={e => toggleSeedBatchEnVenta(batch, e.target.checked)} />
                          🛒 Poner a la venta (aparece en Galería y Tabla como 🌰 Semilla)
                        </label>
                      )}

                      <div className="admin-item-actions" style={{ marginTop: 8 }}>
                        <label className="icon-btn-text" style={{ cursor: 'pointer' }}>
                          📷 Foto
                          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { addSeedBatchPhoto(batch, e.target.files[0]); e.target.value = '' }} />
                        </label>
                        <button type="button" onClick={() => setReplanteoForm({ batchId: batch.id, fecha: localDateISO(), texto: '', file: null })}>
                          🪴 Replanteo
                        </button>
                        <button type="button" onClick={() => openSbNote(batch)}>
                          📝 {(batch.content_blocks && batch.content_blocks.length > 0) ? 'Editar notas' : 'Agregar notas'}
                        </button>
                        {batch.estado !== 'catalogado' && (
                          <button type="button" onClick={() => { if (converting) { setSbConvertId(null) } else { openConvertSeedBatch(batch) } }}>
                            🪴 Convertir en planta
                          </button>
                        )}
                        <button type="button" onClick={() => deleteSeedBatch(batch.id)} className="danger">
                          🗑️ Eliminar
                        </button>
                      </div>

                      {converting && (
                        <div className="seed-form" style={{ marginTop: 8 }}>
                          <h4 style={{ margin: '0 0 4px', color: 'var(--sage-dark)' }}>🪴 Convertir "{batch.es_noid ? 'NOID' : (batch.nombre || 'este lote')}" en planta</h4>
                          <input
                            placeholder="Nombre de la planta"
                            value={sbConvertForm.nombre}
                            onChange={e => setSbConvertForm({ ...sbConvertForm, nombre: e.target.value })}
                          />
                          <select value={sbConvertForm.category_id} onChange={e => setSbConvertForm({ ...sbConvertForm, category_id: e.target.value })}>
                            <option value="">Elige categoría...</option>
                            {assignableCategories().map(cat => (
                              <option key={cat.id} value={cat.id}>{cat.emoji} {cat.name}</option>
                            ))}
                          </select>
                          <input type="number" step="0.01" placeholder="Precio de venta" value={sbConvertForm.price} onChange={e => setSbConvertForm({ ...sbConvertForm, price: e.target.value })} />
                          <input type="number" placeholder="Cuántas plantas pasan a stock" value={sbConvertForm.stock} onChange={e => setSbConvertForm({ ...sbConvertForm, stock: e.target.value })} />
                          <div className="admin-item-actions">
                            <button type="button" onClick={() => confirmConvertSeedBatch(batch)}>Crear planta</button>
                            <button type="button" onClick={() => setSbConvertId(null)}>Cancelar</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {sbNoteModalOpen && createPortal(
        <div className="admin-sheet-overlay" style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="free-note-modal" onClick={e => e.stopPropagation()}>
            <div className="free-note-modal-header">
              <h4>Notas — {(() => { const b = seedBatches.find(x => x.id === currentNoteSeedBatchId); return b ? (b.es_noid ? 'NOID' : (b.nombre || 'lote de semillas')) : '' })()}</h4>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => {
                  const hasUnsaved = sbNoteCurrentText.trim().length > 0
                  if (hasUnsaved && !confirm('¿Cerrar sin guardar? Perderás lo que escribiste.')) return
                  setSbNoteModalOpen(false)
                }}
              >✕</button>
            </div>
            <div className="free-note-sheet">
              {sbNoteBlocks.map((b, i) => (
                <div key={i} className="note-sheet-block">
                  {(b.at || b.type === 'text') && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#8a8a7a', marginBottom: 2 }}>
                      <span>{formatBlockDate(b.at)}{b.editedAt ? ' · editado' : ''}</span>
                      <span style={{ display: 'flex', gap: 8 }}>
                        {b.type === 'text' && sbNoteEditIndex !== i && (
                          <button type="button" onClick={() => startEditSbNoteBlock(i)} style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, color: '#4a5d3a', cursor: 'pointer' }}>✏️ Editar</button>
                        )}
                        <button type="button" onClick={() => deleteSbNoteBlock(i)} style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, color: '#b03434', cursor: 'pointer' }}>🗑</button>
                      </span>
                    </div>
                  )}
                  {b.type === 'text' && sbNoteEditIndex === i ? (
                    <div>
                      <textarea className="note-sheet-textarea" value={sbNoteEditText} onChange={e => setSbNoteEditText(e.target.value)} rows={3} autoFocus />
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <button type="button" onClick={saveEditSbNoteBlock}>💾 Guardar</button>
                        <button type="button" onClick={cancelEditSbNoteBlock}>Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {b.type === 'text' && <p>{b.content}</p>}
                      {b.type === 'photo' && <img src={b.url || URL.createObjectURL(b.file)} alt="" className="note-sheet-photo" />}
                      {b.type === 'video' && (
                        <NoteVideo src={b.url || URL.createObjectURL(b.file)} className="note-video" />
                      )}
                    </>
                  )}
                </div>
              ))}
              <textarea
                className="note-sheet-textarea"
                placeholder={sbNoteBlocks.length > 0 ? 'Sigue escribiendo...' : 'Escribe el avance de hoy...'}
                rows={sbNoteBlocks.length > 0 ? 2 : 4}
                value={sbNoteCurrentText}
                onChange={e => setSbNoteCurrentText(e.target.value)}
                autoFocus
              />
              {sbNoteCurrentText.trim() && (
                <button type="button" className="icon-btn-text" onClick={commitSbNoteText} style={{ alignSelf: 'flex-start', marginBottom: 6 }}>
                  ➕ Agregar como entrada de hoy
                </button>
              )}
              <div className="note-sheet-toolbar">
                <label className="icon-btn" title="Insertar foto aquí">
                  📷
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={e => { insertPhotoBlockToSbNote(e.target.files[0]); e.target.value = '' }}
                  />
                </label>
                <button type="button" className="icon-btn" title="Pegar enlace de video (Google Drive, YouTube)" onClick={() => agregarEnlaceVideo(insertVideoBlockToSbNote)}>🔗🎥</button>
                {sbNoteBlocks.length > 0 && (
                  <button type="button" className="icon-btn-text" onClick={removeLastSbNoteBlock}>Deshacer</button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  title="Compartir por WhatsApp"
                  disabled={sharingNotes}
                  onClick={() => shareSbNote(seedBatches.find(b => b.id === currentNoteSeedBatchId))}
                >
                  📲
                </button>
                <button type="button" className="save-note-btn-inline" onClick={saveSbNote} disabled={savingSbNote}>
                  {savingSbNote ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      {fotoGrande && createPortal(
        <div onClick={() => setFotoGrande(null)} style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.9)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 12, gap: 8 }}>
          <img src={fotoGrande.url} alt={fotoGrande.nombre} style={{ maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain' }} />
          <span style={{ color: '#fff', fontSize: 14 }}>{fotoGrande.nombre} · toca para cerrar</span>
        </div>,
        document.body
      )}
    </>
  )
}
