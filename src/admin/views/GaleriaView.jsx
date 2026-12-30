import { createPortal } from 'react-dom'
import { PLANT_COLORS, chipsColor, colorDotStyle, colorIndex } from '../utils/colores'
import { QUICK_FILTER_TONES } from '../components/FilterButtons'
import { coincideBusqueda, normalizarBusqueda, textoBuscableItem } from '../utils/busqueda'
import { esNombreCodigo, faltaInfo } from '../utils/plantas'
import { folioInt } from '../utils/intercambios'
import { isSeedBatchForSale } from '../utils/semillas'
import { labelStatusOf, modeColors } from '../utils/etiquetas'

export default function GaleriaView(props) {
  const {
    PRESENTACIONES_ADMIN, actionMode, activeSelector, applyDiscountPercent,
    carouselModalOpen, carouselPickFor, catFilterSearch, categories, clearLabels,
    colorPickerFor, colorScan, compartirParaCliente, compras, copySharedLink,
    customColorText, decrementos, discardLastLabelsPdf, expandedCategoryGroups, filterGroup,
    floraciones, galleryActionFilter, galleryColorFilter, galleryCompraStatus, galleryFilter,
    galleryFiltersOpen, galleryLabelStatus, galleryLoteNumero, galleryMissingFilters,
    galleryProveedor, gallerySearch, gallerySortBy, galleryVentaLoteNumero,
    galleryVentaStatus, galleryVisibleRef, globalSearchOpen, globalSearchTerm,
    highlightPlantId, iconRowEdge, iconRowRef, intercambioItems, intercambios, isWideScreen,
    labelItemsList, labelSheetFor, lastLabelsPdf, loteFilterSearch, lotes,
    markLastLabelsPrinted, markSeedBatchesCliente, markSelectedCliente,
    markSelectedClienteAll, modeSets, openLastLabelsPdf, openSeedSheet, openSelector, orders,
    plantNotes, plants, provFilterSearch, redetectColors, runColorDetection, saveLabelSheet,
    scrollIconRow, seedBatches, seedBatchesAsItems, selectAllLabels, selectAndClose,
    selectedLabels, sendStoreLink, setActionMode, setActiveSelector, setCarouselModalOpen,
    setCarouselPhoto, setCarouselPickFor, setCatFilterSearch, setColorPickerFor,
    setComingSoonBulk, setCustomColorText, setFilterGroup, setGalleryActionFilter,
    setGalleryColorFilter, setGalleryCompraStatus, setGalleryFilter, setGalleryFiltersOpen,
    setGalleryLabelStatus, setGalleryLoteNumero, setGalleryMissingFilters,
    setGalleryProveedor, setGallerySearch, setGallerySortBy, setGalleryVentaLoteNumero,
    setGalleryVentaStatus, setGlobalNoteSearch, setGlobalSearchOpen, setGlobalSearchTerm,
    setHighlightPlantId, setIngresosMenuOpen, setIngresosSearch, setIntEstadoFilter,
    setIntSearch, setLabelQtyModalOpen, setLabelQuantities, setLabelSheetFor,
    setLoteFilterSearch, setModeSets, setMovMenuOpen, setMovSearch, setPendingLabelAction,
    setPhotoModalIndex, setPhotoModalMenuOpen, setPhotoModalPlantId, setPhotoModalSection,
    setPlantsColor, setProvFilterSearch, setSeedVentasFilter, setShareModalOpen,
    setStoreDiscount, setStoreEditId, setStoreListSearch, setStoreModalOpen,
    setVentaLoteFilterSearch, setView, shareLastLabelsPdf, shareModalOpen,
    shareSelectedPhotosDirect, sharingNotes, storeDiscount, storeEditId, storeListSearch,
    storeModalOpen, tiendaListaItems, toggleCategoryGroupExpanded,
    toggleGalleryMissingFilter, toggleLabelSelect, updateIconEdge, updateMinimoRapido,
    updatePrecioTienda, updatePresentacionRapido, ventaLoteFilterSearch, ventaLotes,
  } = props

  const galleryPlants = [...plants, ...seedBatchesAsItems()]
    .filter(p => galleryFilter === 'all' || p.category_id === galleryFilter || categories.find(c => c.id === p.category_id)?.parent_id === galleryFilter)
    .filter(p => coincideBusqueda(textoBuscableItem(p), gallerySearch))
    .filter(p => {
      if (galleryProveedor === 'all') return true
      const comprasDePlanta = compras.filter(c => c.plant_id === p.id)
      if (galleryProveedor === '__none__') return comprasDePlanta.length === 0
      return comprasDePlanta.some(c => c.proveedor === galleryProveedor)
    })
    .filter(p => {
      if (galleryCompraStatus === 'all') return true
      return compras.some(c => c.plant_id === p.id && c.status === galleryCompraStatus)
    })
    .filter(p => {
      if (galleryLoteNumero === 'all') return true
      return compras.some(c => c.plant_id === p.id && c.lote_id === galleryLoteNumero)
    })
    .filter(p => {
      if (galleryVentaLoteNumero === 'all') return true
      return decrementos.some(d => d.plant_id === p.id && d.lote_id === galleryVentaLoteNumero)
    })
    .filter(p => {
      if (galleryVentaStatus === 'all') return true
      const enOrdenes = orders.some(o => o.status === galleryVentaStatus && (o.order_items || []).some(it => it.plant_id === p.id))
      const enDecrementos = decrementos.some(d => d.plant_id === p.id && d.status === galleryVentaStatus)
      return enOrdenes || enDecrementos
    })
    .filter(p => {
      if (galleryActionFilter === 'shared') return p.shared_visible
      if (galleryActionFilter === 'printed') return !!p.printed_at
      if (galleryActionFilter === 'pdf') return !!p.pdf_generated_at
      if (galleryActionFilter === 'whatsapp') return !!p.whatsapp_shared_at
      return true
    })
    .filter(p => {
      if (galleryColorFilter === 'all') return true
      if (galleryColorFilter === '__none__') return !p.isSeed && !p.color
      return p.color === galleryColorFilter
    })
    .filter(p => {
      if (galleryMissingFilters.has('nombreCodigo') && !esNombreCodigo(p.name)) return false
      if (galleryMissingFilters.has('soloSemillas') && !p.isSeed) return false
      if (galleryMissingFilters.has('sinSemillas') && p.isSeed) return false
      if (galleryMissingFilters.has('noPhoto') && p.image_url) return false
      if (galleryMissingFilters.has('hasPhoto') && !p.image_url) return false
      if (galleryMissingFilters.has('noCategory') && p.category_id) return false
      if (galleryMissingFilters.has('noPrice') && Number(p.price) > 0) return false
      if (galleryMissingFilters.has('hasPrice') && !(Number(p.price) > 0)) return false
      if (galleryMissingFilters.has('noStock') && Number(p.stock) > 0) return false
      if (galleryMissingFilters.has('hasStock') && !(Number(p.stock) > 0)) return false
      if (galleryMissingFilters.has('flowered') && !floraciones.some(f => f.plant_id === p.id)) return false
      if (galleryMissingFilters.has('noFlowered') && floraciones.some(f => f.plant_id === p.id)) return false
      if (galleryMissingFilters.has('hasCategory') && !p.category_id) return false
      if (galleryMissingFilters.has('sold')) {
        const vendida = orders.some(o => (o.order_items || []).some(it => it.plant_id === p.id)) || decrementos.some(d => d.plant_id === p.id)
        if (!vendida) return false
      }
      if (galleryMissingFilters.has('hasNotes') && !plantNotes.some(n => n.plant_id === p.id)) return false
      if (galleryMissingFilters.has('noNotes') && plantNotes.some(n => n.plant_id === p.id)) return false
      if (galleryMissingFilters.has('hasVideo') && !p.video_url) return false
      if (galleryMissingFilters.has('noVideo') && p.video_url) return false
      if (galleryMissingFilters.has('flagged') && faltaInfo(p).length === 0) return false
      if (galleryMissingFilters.has('marcadoCliente') && !p.marcado_cliente) return false
      if (galleryLabelStatus !== 'all' && labelStatusOf(p) !== galleryLabelStatus) return false
      return true
    })
    .sort((a, b) => {
      // Primero se agrupa por categoría (si se ven todas); dentro de cada categoría, "Por color" ordena por color.
      if (galleryFilter === 'all') {
        const catA = categories.find(c => c.id === a.category_id)?.name || 'zzz'
        const catB = categories.find(c => c.id === b.category_id)?.name || 'zzz'
        const catCompare = catA.localeCompare(catB, 'es', { numeric: true, sensitivity: 'base' })
        if (catCompare !== 0) return catCompare
      }
      if (gallerySortBy === 'color') {
        const ia = colorIndex(a.color), ib = colorIndex(b.color)
        if (ia !== ib) return ia - ib
      }
      // Los nombres que son solo un código van al final
      const codeA = esNombreCodigo(a.name), codeB = esNombreCodigo(b.name)
      if (codeA !== codeB) return codeA ? 1 : -1
      // Orden natural: "Epidendrum 2" antes que "Epidendrum 10"
      return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    })

  // Las semillas se muestran pero no entran en etiquetas / PDF / enviar / marcar cliente (solo aplican a plantas).
  const galleryRealPlants = galleryPlants.filter(p => !p.isSeed)
  galleryVisibleRef.current = galleryPlants

  const activeChips = []
  if (gallerySearch.trim()) {
    activeChips.push({ key: 'search', label: `🔍 ${gallerySearch.trim()}`, onRemove: () => setGallerySearch('') })
  }
  if (galleryFilter !== 'all') {
    const cat = categories.find(c => c.id === galleryFilter)
    activeChips.push({ key: 'cat', label: cat ? `Categoría: ${cat.emoji} ${cat.name}` : 'Categoría', onRemove: () => setGalleryFilter('all') })
  }
  if (galleryProveedor !== 'all') {
    activeChips.push({ key: 'prov', label: galleryProveedor === '__none__' ? 'Sin proveedor' : `🚚 ${galleryProveedor}`, onRemove: () => setGalleryProveedor('all') })
  }
  if (galleryCompraStatus !== 'all') {
    activeChips.push({ key: 'cstatus', label: `📦 Compra: ${galleryCompraStatus === 'pedido' ? 'Pedido' : galleryCompraStatus === 'pagado' ? 'Pagado' : 'Recibido'}`, onRemove: () => setGalleryCompraStatus('all') })
  }
  if (galleryLoteNumero !== 'all') {
    const l = lotes.find(x => x.id === galleryLoteNumero)
    activeChips.push({ key: 'lote', label: `Compra #${l?.numero ?? '?'}`, onRemove: () => setGalleryLoteNumero('all') })
  }
  if (galleryVentaLoteNumero !== 'all') {
    const vl = ventaLotes.find(x => x.id === galleryVentaLoteNumero)
    activeChips.push({ key: 'ventalote', label: `Venta #${vl?.numero ?? '?'}`, onRemove: () => setGalleryVentaLoteNumero('all') })
  }
  if (galleryVentaStatus !== 'all') {
    activeChips.push({ key: 'vstatus', label: `🛒 Venta: ${galleryVentaStatus === 'pedido' ? 'Pedido' : galleryVentaStatus === 'pagado' ? 'Pagado' : 'Entregado'}`, onRemove: () => setGalleryVentaStatus('all') })
  }
  if (galleryActionFilter !== 'all') {
    const actionLabels = { shared: '📤 Compartidas', printed: '🏷️ Impresas', pdf: '📄 En PDF', whatsapp: '📲 Por WhatsApp' }
    activeChips.push({ key: 'action', label: actionLabels[galleryActionFilter], onRemove: () => setGalleryActionFilter('all') })
  }
  if (galleryLabelStatus !== 'all') {
    const labelStatusLabels = { disponible: '🟢 Etiqueta: Nunca impresa', sobrante: '📦 Etiqueta: Faltan por colocar', colocada: '✅ Etiqueta: Todo colocado' }
    activeChips.push({ key: 'labelstatus', label: labelStatusLabels[galleryLabelStatus], onRemove: () => setGalleryLabelStatus('all') })
  }
  if (galleryColorFilter !== 'all') {
    activeChips.push({ key: 'color', label: galleryColorFilter === '__none__' ? '🎨 Sin color' : `🎨 ${galleryColorFilter}`, onRemove: () => setGalleryColorFilter('all') })
  }
  if (gallerySortBy === 'color') {
    activeChips.push({ key: 'sortcolor', label: '↕️ Orden: por color', onRemove: () => setGallerySortBy('nombre') })
  }
  const missingLabels = {
    noPhoto: '🖼️ Sin foto', hasPhoto: '🖼️ Con foto',
    noCategory: '📂 Sin categoría', hasCategory: '📂 Con categoría', noPrice: 'Sin precio', hasPrice: '💲 Con precio', soloSemillas: '🌰 Solo semillas', sinSemillas: '🪴 Sin semillas', nombreCodigo: '🔤 Nombre con código',
    noStock: '📦 Sin stock', hasStock: '📦 Con stock',
    flowered: '🌸 Floreció', noFlowered: '🌸 No ha florecido', sold: '🛒 Se vendió',
    hasNotes: '📓 Con notas', noNotes: '📓 Sin notas',
    hasVideo: '🎥 Con video', noVideo: '🎥 Sin video',
    flagged: '🚩 Falta información',
    marcadoCliente: '🟢 Marcadas para cliente',
  }
  galleryMissingFilters.forEach(key => {
    activeChips.push({ key, label: missingLabels[key] || key, onRemove: () => toggleGalleryMissingFilter(key) })
  })

  function clearAllGalleryFilters() {
    setGallerySearch('')
    setGalleryFilter('all')
    setGalleryProveedor('all')
    setGalleryCompraStatus('all')
    setGalleryLoteNumero('all')
    setGalleryVentaLoteNumero('all')
    setGalleryVentaStatus('all')
    setGalleryActionFilter('all')
    setGalleryLabelStatus('all')
    setGalleryColorFilter('all')
    setGallerySortBy('nombre')
    setGalleryMissingFilters(new Set())
  }

  const filteredCats = categories.filter(c => c.name.toLowerCase().includes(catFilterSearch.trim().toLowerCase()))
  const provList = [...new Set(compras.map(c => c.proveedor).filter(Boolean))].sort()
  const filteredProvs = provList.filter(p => p.toLowerCase().includes(provFilterSearch.trim().toLowerCase()))
  const loteList = lotes.slice().sort((a, b) => (b.numero || 0) - (a.numero || 0))
  const filteredLotes = loteList.filter(l => `${l.numero}${l.proveedor || ''}`.toLowerCase().includes(loteFilterSearch.trim().toLowerCase()))
  const ventaLoteList = ventaLotes.slice().sort((a, b) => (b.numero || 0) - (a.numero || 0))
  const filteredVentaLotes = ventaLoteList.filter(l => `${l.numero}${l.cliente || ''}`.toLowerCase().includes(ventaLoteFilterSearch.trim().toLowerCase()))

  const verActivo = galleryFilter !== 'all' || galleryCompraStatus !== 'all' || galleryVentaStatus !== 'all'
  const modeBtnStyle = (active, activeBg, activeColor) => ({
    border: 'none', margin: 0, borderRadius: 0, cursor: 'pointer', whiteSpace: 'nowrap',
    padding: '8px 10px', fontSize: 13, fontWeight: active ? 700 : 600,
    background: active ? activeBg : 'transparent', color: active ? activeColor : '#5B4636',
  })
  const colorCounts = {}
  plants.forEach(p => { if (p.color) colorCounts[p.color] = (colorCounts[p.color] || 0) + 1 })
  const plantsSinColor = plants.filter(p => !p.color)
  const plantsPorDetectar = plantsSinColor.filter(p => p.image_url && !p.color_manual)
  const clienteCount = plants.filter(p => p.marcado_cliente).length + seedBatches.filter(sb => isSeedBatchForSale(sb) && sb.marcado_cliente).length

  // ----- Panel "Atributos rápidos": pastillas de filtro (estilo pergamino) -----
  function cycleTri(posKey, negKey) {
    // Todas → (positivo) → (negativo) → Todas
    setGalleryMissingFilters(prev => {
      const next = new Set(prev)
      if (next.has(posKey)) { next.delete(posKey); next.add(negKey) }
      else if (next.has(negKey)) { next.delete(negKey) }
      else { next.add(posKey) }
      return next
    })
  }
  function toggleExclusive(key, otherKey) {
    setGalleryMissingFilters(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else { next.add(key); if (otherKey) next.delete(otherKey) }
      return next
    })
  }
  const triPill = (icon, label, posKey, negKey, posText, negText) => {
    const pos = galleryMissingFilters.has(posKey)
    const neg = galleryMissingFilters.has(negKey)
    const active = pos || neg
    const estado = pos ? posText : neg ? negText : 'Todas'
    // Apagado: solo el ícono. Encendido: ícono + nombre + estado (Con / Sin).
    return (
      <button key={label} type="button" onClick={() => cycleTri(posKey, negKey)}
        title={label} aria-label={`${label}: ${estado}`}
        className={`attr-pill${pos ? ' is-active' : ''}${neg ? ' is-active is-neg' : ''}`}
        style={{ width: 'auto', minWidth: 0, minHeight: 0, flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', padding: active ? '4px 12px' : '4px 9px' }}>
        <span className="attr-icon" style={{ fontSize: 19 }}>{icon}</span>
        {active && (
          <span style={{ display: 'inline-flex', flexDirection: 'column', textAlign: 'left', lineHeight: 1.15, marginLeft: 8 }}>
            <span style={{ fontWeight: 700 }}>{label}</span>
            <small className="attr-state">{estado}</small>
          </span>
        )}
      </button>
    )
  }
  const smallPill = (icon, label, key, otherKey, neg = false) => {
    const on = galleryMissingFilters.has(key)
    return (
      <button key={key} type="button" onClick={() => toggleExclusive(key, otherKey)}
        title={label} aria-label={label}
        className={`attr-pill${on ? ' is-active' : ''}${on && neg ? ' is-neg' : ''}`}
        style={{ width: 'auto', minWidth: 0, minHeight: 0, flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', padding: on ? '4px 12px' : '4px 9px' }}>
        <span className="attr-icon" style={{ fontSize: 19 }}>{icon}</span>
        {on && <span style={{ marginLeft: 8, fontWeight: 600 }}>{label} ✓</span>}
      </button>
    )
  }
  const cap = t => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '')
  // Botón de grupo: solo el ícono; al estar activo muestra el nombre y lo elegido
  const groupPill = (key, icon, label, active, summary, onClick) => (
    <button key={key} type="button" onClick={onClick} title={label} aria-label={label}
      className={`attr-pill${active ? ' is-active' : ''}`}
      style={{ width: 'auto', minWidth: 0, minHeight: 0, flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', padding: active ? '4px 12px' : '4px 9px', outline: filterGroup === key ? '2px solid #8b7a52' : 'none', outlineOffset: 1 }}>
      <span className="attr-icon" style={{ fontSize: 19 }}>{icon}</span>
      {active && (
        <span style={{ display: 'inline-flex', flexDirection: 'column', textAlign: 'left', lineHeight: 1.15, marginLeft: 8 }}>
          <span style={{ fontWeight: 700 }}>{label}</span>
          {summary ? <small className="attr-state">{summary}</small> : null}
        </span>
      )}
    </button>
  )
  function setClienteParaVisibles(value) {
    const ids = new Set(galleryRealPlants.map(p => p.id))
    const seedIds = galleryPlants.filter(p => p.isSeed).map(p => p.seedBatchId)
    const total = ids.size + seedIds.length
    if (total === 0) return
    if (!confirm(`¿${value ? 'Marcar para el cliente' : 'Quitar del cliente'} ${total} ítem(s) visibles en esta lista?`)) return
    markSelectedCliente(ids, value)
    markSeedBatchesCliente(seedIds, value)
  }

  // ----- Íconos de filtro compartidos (celular: fila rápida; hoja de Filtros) -----
  const iconPills = (
    <>
                  {triPill('📦', 'Stock', 'hasStock', 'noStock', 'Con stock', 'Sin stock')}
                  {triPill('📷', 'Foto', 'hasPhoto', 'noPhoto', 'Con foto', 'Sin foto')}
                  {triPill('📓', 'Notas', 'hasNotes', 'noNotes', 'Con notas', 'Sin notas')}
                  {triPill('🌸', 'Floreció', 'flowered', 'noFlowered', 'Sí', 'No')}
                  {triPill('💲', 'Precio', 'hasPrice', 'noPrice', 'Con precio', 'Sin precio')}
                  {triPill('🎥', 'Video', 'hasVideo', 'noVideo', 'Con video', 'Sin video')}
                  {triPill('📂', 'Categoría', 'hasCategory', 'noCategory', 'Con categoría', 'Sin categoría')}
                  {smallPill('🛒', 'Se vendió alguna vez', 'sold')}
                  {smallPill('🔤', 'Nombre con código', 'nombreCodigo', null, true)}
                  {smallPill('🚩', 'Falta información', 'flagged')}
                  {smallPill('🟢', 'Marcadas para cliente', 'marcadoCliente')}
                  {groupPill('compra', '🧺', 'Compra',
                    galleryCompraStatus !== 'all' || galleryLoteNumero !== 'all',
                    [galleryCompraStatus !== 'all' ? cap(galleryCompraStatus) : null, galleryLoteNumero !== 'all' ? `N° ${(lotes.find(x => x.id === galleryLoteNumero) || {}).numero ?? ''}` : null].filter(Boolean).join(' · '),
                    () => setFilterGroup(g => (g === 'compra' ? null : 'compra')))}
                  {groupPill('venta', '🧾', 'Venta',
                    galleryVentaStatus !== 'all' || galleryVentaLoteNumero !== 'all',
                    [galleryVentaStatus !== 'all' ? cap(galleryVentaStatus) : null, galleryVentaLoteNumero !== 'all' ? `N° ${(ventaLotes.find(x => x.id === galleryVentaLoteNumero) || {}).numero ?? ''}` : null].filter(Boolean).join(' · '),
                    () => setFilterGroup(g => (g === 'venta' ? null : 'venta')))}
                  {groupPill('proveedor', '🚚', 'Proveedor',
                    galleryProveedor !== 'all',
                    galleryProveedor === '__none__' ? 'Sin proveedor' : galleryProveedor,
                    () => openSelector('proveedor'))}
                  {groupPill('etiquetas', '🏷️', 'Etiquetas',
                    galleryLabelStatus !== 'all',
                    ({ disponible: 'Nunca impresa', sobrante: 'Faltan', colocada: 'Colocado' })[galleryLabelStatus] || '',
                    () => setFilterGroup(g => (g === 'etiquetas' ? null : 'etiquetas')))}
    </>
  )
  const colorChip = groupPill('color', '🎨', 'Color',
    galleryColorFilter !== 'all',
    galleryColorFilter === '__none__' ? 'Sin color' : galleryColorFilter,
    () => setFilterGroup(g => (g === 'color' ? null : 'color')))
  const renderGroupPanels = withColor => (
    <>
                {filterGroup === 'compra' && (
                  <div className="attr-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    <button key="pedido" type="button" onClick={() => setGalleryCompraStatus(galleryCompraStatus === 'pedido' ? 'all' : 'pedido')} className={`attr-pill${galleryCompraStatus === 'pedido' ? ' is-active' : ''}`}>Pedido{galleryCompraStatus === 'pedido' ? ' ✓' : ''}</button>
                    <button key="pagado" type="button" onClick={() => setGalleryCompraStatus(galleryCompraStatus === 'pagado' ? 'all' : 'pagado')} className={`attr-pill${galleryCompraStatus === 'pagado' ? ' is-active' : ''}`}>Pagado{galleryCompraStatus === 'pagado' ? ' ✓' : ''}</button>
                    <button key="recibido" type="button" onClick={() => setGalleryCompraStatus(galleryCompraStatus === 'recibido' ? 'all' : 'recibido')} className={`attr-pill${galleryCompraStatus === 'recibido' ? ' is-active' : ''}`}>Recibido{galleryCompraStatus === 'recibido' ? ' ✓' : ''}</button>
                    <button type="button" onClick={() => openSelector('compra')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    background: galleryLoteNumero !== 'all' ? QUICK_FILTER_TONES.sage.active : QUICK_FILTER_TONES.sage.bg,
                    border: `2px solid ${QUICK_FILTER_TONES.sage.border}`, borderRadius: 18,
                    padding: '9px 14px', fontWeight: galleryLoteNumero !== 'all' ? 700 : 600,
                    color: '#5B4636', fontSize: 13.5, cursor: 'pointer',
                  }}>
                  <span style={{ fontSize: 16 }}>🧾</span>
                  {galleryLoteNumero === 'all' ? 'N° de compra: Cualquiera' : (() => { const l = lotes.find(x => x.id === galleryLoteNumero); return l ? `Compra #${l.numero}${l.proveedor ? ` — ${l.proveedor}` : ''}` : 'Compra' })()}
                  <span style={{ fontSize: 11, opacity: 0.6 }}>⌄</span>
                </button>
                  </div>
                )}
                {filterGroup === 'venta' && (
                  <div className="attr-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    <button key="pedido" type="button" onClick={() => setGalleryVentaStatus(galleryVentaStatus === 'pedido' ? 'all' : 'pedido')} className={`attr-pill${galleryVentaStatus === 'pedido' ? ' is-active' : ''}`}>Pedido{galleryVentaStatus === 'pedido' ? ' ✓' : ''}</button>
                    <button key="pagado" type="button" onClick={() => setGalleryVentaStatus(galleryVentaStatus === 'pagado' ? 'all' : 'pagado')} className={`attr-pill${galleryVentaStatus === 'pagado' ? ' is-active' : ''}`}>Pagado{galleryVentaStatus === 'pagado' ? ' ✓' : ''}</button>
                    <button key="entregado" type="button" onClick={() => setGalleryVentaStatus(galleryVentaStatus === 'entregado' ? 'all' : 'entregado')} className={`attr-pill${galleryVentaStatus === 'entregado' ? ' is-active' : ''}`}>Entregado{galleryVentaStatus === 'entregado' ? ' ✓' : ''}</button>
                    <button type="button" onClick={() => openSelector('ventaLote')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    background: galleryVentaLoteNumero !== 'all' ? QUICK_FILTER_TONES.rose.active : QUICK_FILTER_TONES.rose.bg,
                    border: `2px solid ${QUICK_FILTER_TONES.rose.border}`, borderRadius: 18,
                    padding: '9px 14px', fontWeight: galleryVentaLoteNumero !== 'all' ? 700 : 600,
                    color: '#5B4636', fontSize: 13.5, cursor: 'pointer',
                  }}>
                  <span style={{ fontSize: 16 }}>🧾</span>
                  {galleryVentaLoteNumero === 'all' ? 'N° de venta: Cualquiera' : (() => { const vl = ventaLotes.find(x => x.id === galleryVentaLoteNumero); return vl ? `Venta #${vl.numero}${vl.cliente ? ` — ${vl.cliente}` : ''}` : 'Venta' })()}
                  <span style={{ fontSize: 11, opacity: 0.6 }}>⌄</span>
                </button>
                  </div>
                )}
                {filterGroup === 'etiquetas' && (
                  <div className="attr-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    <button key="disponible" type="button" onClick={() => setGalleryLabelStatus(galleryLabelStatus === 'disponible' ? 'all' : 'disponible')} className={`attr-pill${galleryLabelStatus === 'disponible' ? ' is-active' : ''}`}>Nunca impresa{galleryLabelStatus === 'disponible' ? ' ✓' : ''}</button>
                    <button key="sobrante" type="button" onClick={() => setGalleryLabelStatus(galleryLabelStatus === 'sobrante' ? 'all' : 'sobrante')} className={`attr-pill${galleryLabelStatus === 'sobrante' ? ' is-active' : ''}`}>Faltan por colocar{galleryLabelStatus === 'sobrante' ? ' ✓' : ''}</button>
                    <button key="colocada" type="button" onClick={() => setGalleryLabelStatus(galleryLabelStatus === 'colocada' ? 'all' : 'colocada')} className={`attr-pill${galleryLabelStatus === 'colocada' ? ' is-active' : ''}`}>Todo colocado{galleryLabelStatus === 'colocada' ? ' ✓' : ''}</button>
                  </div>
                )}
      {withColor && filterGroup === 'color' && (
        <>
    <div className="attr-row" style={{ display: 'flex', flexWrap: 'nowrap', gap: 6, marginTop: 8, overflowX: 'auto', paddingBottom: 4, WebkitOverflowScrolling: 'touch' }}>
      {chipsColor(colorCounts, galleryColorFilter).map(c => {
        const on = galleryColorFilter === c.name
        return (
          <button key={c.name} type="button" onClick={() => setGalleryColorFilter(on ? 'all' : c.name)}
            className={`attr-pill${on ? ' is-active' : ''}`}
            style={{ padding: '5px 10px', minHeight: 0, fontSize: 13, flexShrink: 0, whiteSpace: 'nowrap' }}>
            <span style={{ ...colorDotStyle(c.name, 13), marginRight: 6, verticalAlign: 'middle' }} />
            {c.name} ({colorCounts[c.name] || 0}){on ? ' ✓' : ''}
          </button>
        )
      })}
      <button type="button" onClick={() => setGalleryColorFilter(galleryColorFilter === '__none__' ? 'all' : '__none__')}
        className={`attr-pill${galleryColorFilter === '__none__' ? ' is-active is-neg' : ''}`}
        style={{ padding: '5px 10px', minHeight: 0, fontSize: 13, flexShrink: 0, whiteSpace: 'nowrap' }}>
        <span className="attr-icon">❔</span>Sin color ({plantsSinColor.length}){galleryColorFilter === '__none__' ? ' ✓' : ''}
      </button>
    </div>
        <div className="attr-row" style={{ display: 'flex', flexWrap: 'nowrap', gap: 6, marginTop: 4, overflowX: 'auto', alignItems: 'center', WebkitOverflowScrolling: 'touch' }}>
          <span style={{ fontSize: 12, color: '#7a7060', flexShrink: 0 }}>Ordenar:</span>
          <button type="button" onClick={() => { setGallerySortBy('nombre'); setFilterGroup(null) }} className={`attr-pill${gallerySortBy === 'nombre' ? ' is-active' : ''}`} style={{ padding: '5px 10px', minHeight: 0, fontSize: 13, flexShrink: 0, whiteSpace: 'nowrap' }}>
            <span className="attr-icon">🔤</span>Por nombre{gallerySortBy === 'nombre' ? ' ✓' : ''}
          </button>
          <button type="button" onClick={() => { setGallerySortBy('color'); setFilterGroup(null) }} className={`attr-pill${gallerySortBy === 'color' ? ' is-active' : ''}`} style={{ padding: '5px 10px', minHeight: 0, fontSize: 13, flexShrink: 0, whiteSpace: 'nowrap' }}>
            <span className="attr-icon">🎨</span>Por color{gallerySortBy === 'color' ? ' ✓' : ''}
          </button>
          <button type="button" disabled={!!colorScan || plantsPorDetectar.length === 0}
            onClick={() => runColorDetection(plantsPorDetectar)}
            className="attr-pill" style={{ padding: '5px 10px', minHeight: 0, fontSize: 13, flexShrink: 0, whiteSpace: 'nowrap' }}>
            <span className="attr-icon">🪄</span>
            {colorScan ? `Detectando ${colorScan.done}/${colorScan.total}...` : `Detectar colores (${plantsPorDetectar.length})`}
          </button>
        </div>
        </>
      )}
    </>
  )

  return (
    <>
      <div id="gallery-sticky-bar" style={{ position: 'sticky', top: 0, zIndex: 40, background: '#fff', border: '1px solid #E8DFC8', borderRadius: 14, boxShadow: '0 2px 8px rgba(0,0,0,0.08)', padding: '8px 8px 6px', marginBottom: 8, maxHeight: '46vh', overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
      <div className="filter-bar" style={{ flexWrap: 'wrap', rowGap: 8 }}>
        <button
          type="button"
          className="filter-trigger-btn"
          onClick={() => { setGlobalSearchTerm(gallerySearch); setGlobalSearchOpen(true) }}
          aria-label="Buscar"
          title="Buscar planta, proveedor, nota, cliente…"
          style={{ fontSize: 22, lineHeight: 1, padding: '8px 14px', flex: '0 0 auto' }}
        >
          🔍
        </button>
        {(() => {
          const selCat = categories.find(x => x.id === galleryFilter)
          const todasSel = !!actionMode && galleryPlants.length > 0 && galleryPlants.every(p => selectedLabels.has(p.id))
          return (
            <>
              <button
                type="button"
                className={selCat ? 'filter-trigger-btn has-filters' : 'filter-trigger-btn'}
                onClick={() => openSelector('categoria')}
                aria-label="Elegir categoría"
                style={{ flex: '1 1 0', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '8px 10px', fontSize: 15 }}
              >
                🏷️ {selCat ? `${selCat.emoji} ${selCat.name}` : 'Categorías'} <span style={{ fontSize: 11, opacity: 0.6 }}>⌄</span>
              </button>
              <button
                type="button"
                className={todasSel ? 'filter-trigger-btn has-filters' : 'filter-trigger-btn'}
                onClick={() => {
                  if (!actionMode) { alert('Primero toca Etiquetas, Tienda, Fotos o Carrusel y luego elige las plantas.'); return }
                  if (todasSel) clearLabels()
                  else selectAllLabels(galleryPlants)
                }}
                title={todasSel ? 'Quitar la selección' : 'Seleccionar todas las plantas visibles'}
                style={{ flex: '0 0 auto', padding: '8px 10px', fontSize: 15, opacity: actionMode ? 1 : 0.55 }}
              >
                {todasSel ? '☐ Ninguna' : '☑ Todas'}
              </button>
            </>
          )
        })()}
      </div>


      {globalSearchOpen && createPortal(
        (() => {
          const raw = globalSearchTerm.trim()
          const term = normalizarBusqueda(raw)
          const cierra = () => setGlobalSearchOpen(false)
          const fila = (key, icon, titulo, sub, onClick) => (
            <button key={key} type="button" onClick={onClick}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', background: '#fff', border: '1px solid #E8DFC8', borderRadius: 10, padding: '10px 12px', margin: '0 0 6px', boxShadow: 'none', minHeight: 0, color: '#3b3b32' }}>
              <span style={{ fontSize: 20 }}>{icon}</span>
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{titulo}</span>
                {sub ? <small style={{ color: '#7a7060' }}>{sub}</small> : null}
              </span>
            </button>
          )
          const titulo = txt => <p style={{ margin: '10px 2px 6px', fontSize: 12, fontWeight: 700, color: '#7a7060', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{txt}</p>
          const coincide = t => term && coincideBusqueda(t, raw)
          const itemsBusq = [...plants, ...seedBatchesAsItems()].filter(x => coincide(textoBuscableItem(x)))
          const proveedoresRes = [...new Set([...compras.map(c => c.proveedor), ...lotes.map(l => l.proveedor)].filter(Boolean))].filter(coincide).sort()
          const intRes = intercambios.filter(i => coincide([folioInt(i), i.contacto, i.nota, ...intercambioItems.filter(x => x.intercambio_id === i.id).map(x => x.plant_name)].join(' '))).slice(0, 6)
          const clientesRes = [...new Set([...ventaLotes.map(v => v.cliente), ...orders.map(o => o.customer_name)].filter(Boolean))].filter(coincide).sort()
          return (
            <div onClick={cierra} style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.35)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
              <div onClick={e => e.stopPropagation()} style={{ width: 'min(640px, 96vw)', maxHeight: '88vh', overflowY: 'auto', background: '#FBF3E6', borderRadius: 14, boxShadow: '0 10px 30px rgba(0,0,0,0.25)', padding: 12, boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    autoFocus
                    className="order-search"
                    value={globalSearchTerm}
                    onChange={e => setGlobalSearchTerm(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') cierra() }}
                    placeholder="Buscar planta, proveedor, nota, cliente…"
                    style={{ flex: 1, minWidth: 0, boxSizing: 'border-box' }}
                  />
                  <button type="button" onClick={cierra} aria-label="Cerrar búsqueda" style={{ border: 'none', background: 'none', boxShadow: 'none', fontSize: 20, padding: 6, minHeight: 0 }}>✕</button>
                </div>

                {!term && (
                  <p style={{ color: '#7a7060', fontSize: 13, margin: '12px 2px 4px' }}>Escribe para buscar en plantas, proveedores, clientes, notas, ventas e ingresos.</p>
                )}

                {term && itemsBusq.length > 0 && (
                  <>
                    {titulo(`🪴 Plantas (${itemsBusq.length})`)}
                    {fila('ver-galeria', '🖼️', `Ver las ${itemsBusq.length} en la galería`, `Filtra la galería por «${raw}»`, () => { clearAllGalleryFilters(); setGallerySearch(raw); setView('galeria'); cierra() })}
                    {itemsBusq.slice(0, 6).map(x => fila(`p-${x.id}`, x.isSeed ? '🌰' : '🪴', x.name, x.isSeed ? 'Semillas' : `Stock ${x.stock ?? 0}`, () => {
                      clearAllGalleryFilters(); setGallerySearch(x.isSeed ? raw : x.name); setHighlightPlantId(x.isSeed ? null : x.id); setView('galeria'); cierra()
                    }))}
                  </>
                )}

                {term && proveedoresRes.length > 0 && (
                  <>
                    {titulo('🚚 Proveedores')}
                    {proveedoresRes.slice(0, 6).map(n => fila(`prov-${n}`, '🚚', n, 'Ver sus plantas en la galería', () => { setGallerySearch(''); setGalleryProveedor(n); setView('galeria'); cierra() }))}
                  </>
                )}

                {term && clientesRes.length > 0 && (
                  <>
                    {titulo('🧾 Clientes')}
                    {clientesRes.slice(0, 6).map(n => fila(`cli-${n}`, '🧾', n, 'Ver sus ventas', () => { setMovSearch(n); setMovMenuOpen(true); setView('pedidos'); cierra() }))}
                  </>
                )}

                {term && intRes.length > 0 && (
                  <>
                    {titulo('🔄 Intercambios')}
                    {intRes.map(i => fila(`int-${i.id}`, '🔄', `${folioInt(i)} — ${i.contacto || 'Sin nombre'}`, 'Ver el intercambio', () => { setIntSearch(raw); setIntEstadoFilter('all'); setView('intercambios'); cierra() }))}
                  </>
                )}

                {term && (
                  <>
                    {titulo('Buscar «' + raw + '» también en…')}
                    {fila('en-notas', '📝', 'Notas', 'Plantas, compras, semillas y categorías', () => { setGlobalNoteSearch(raw); setView('notas'); cierra() })}
                    {fila('en-ventas', '🧾', 'Ventas y decrementos', 'Por cliente, planta o motivo', () => { setMovSearch(raw); setMovMenuOpen(true); setView('pedidos'); cierra() })}
                    {fila('en-ingresos', '📦', 'Ingresos (compras)', 'Por proveedor o planta', () => { setIngresosSearch(raw); setIngresosMenuOpen(true); setView('ingresos'); cierra() })}
                  </>
                )}
              </div>
            </div>
          )
        })(),
        document.body
      )}
      <div
        ref={el => { iconRowRef.current = el; if (el) requestAnimationFrame(updateIconEdge) }}
        onScroll={updateIconEdge}
        style={{ display: 'flex', flexWrap: 'nowrap', gap: 6, overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', paddingTop: 6, paddingBottom: 2 }}
      >
        {colorChip}
        {iconPills}
      </div>
      {!(iconRowEdge.start && iconRowEdge.end) && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 2 }}>
          {[['◀', -1, iconRowEdge.start, 'Ver los filtros anteriores'], ['▶', 1, iconRowEdge.end, 'Ver más filtros']].map(([txt, dir, off, label]) => (
            <button key={txt} type="button" aria-label={label} title={label} disabled={off} onClick={() => scrollIconRow(dir)}
              style={{ padding: '2px 22px', fontSize: 14, minHeight: 0, lineHeight: 1.3, borderRadius: 12, boxShadow: 'none', background: '#F3ECDD', border: '1px solid #d8cfb8', color: '#5B4636', opacity: off ? 0.35 : 1 }}>
              {txt}
            </button>
          ))}
        </div>
      )}
      {renderGroupPanels(true)}

      {/* ---------- Barra fija: conmutador de modo + acciones ---------- */}
      <style>{`
                          .gallery-actions-row > button { flex: 0 0 auto !important; width: auto !important; margin: 0 !important; white-space: nowrap !important; }
                        `}</style>
        {(() => {
          const MODOS = [
            { key: 'etiquetas', nombre: 'Etiquetas', color: '#d9363e' },
            { key: 'tienda', nombre: 'Tienda', color: '#f08a24' },
            { key: 'fotos', nombre: 'Fotos', color: '#2f7fd0' },
            { key: 'carrusel', nombre: 'Carrusel', color: '#8b4fc2' },
          ]
          const activo = MODOS.find(m => m.key === actionMode)
          const terminar = () => {
            const n = selectedLabels.size
            if (n === 0 && actionMode !== 'tienda') { alert('Marca las casillas de las plantas que quieras y luego toca "Terminar".'); return }
            if (actionMode === 'etiquetas') {
              setLabelQuantities(prev => { const next = { ...prev }; selectedLabels.forEach(id => { if (!next[id]) next[id] = 1 }); return next })
              setPendingLabelAction('pdf')
              setLabelQtyModalOpen(true)
            } else if (actionMode === 'tienda') setStoreModalOpen(true)
            else if (actionMode === 'fotos') setShareModalOpen(true)
            else if (actionMode === 'carrusel') setCarouselModalOpen(true)
          }
          return (
            <div style={{ paddingTop: 8 }}>
              <div style={{ display: 'flex', gap: 4 }}>
                {MODOS.map(m => {
                  const on = actionMode === m.key
                  return (
                    <button key={m.key} type="button" aria-pressed={on}
                      onClick={() => {
                        if (!on && m.key === 'tienda') setModeSets(prev => ({ ...prev, tienda: new Set(labelItemsList().filter(x => x.marcado_cliente && !x.coming_soon).map(x => x.id)) }))
                        setActionMode(on ? null : m.key)
                      }}
                      style={{ flex: '1 1 0', minWidth: 0, padding: '6px 2px', minHeight: 0, borderRadius: 10, boxShadow: 'none', lineHeight: 1.15, fontSize: 13, fontWeight: 700, whiteSpace: 'normal', background: on ? m.color : '#F3ECDD', color: on ? '#fff' : '#5B4636', border: `2px solid ${on ? m.color : '#d8cfb8'}`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span>{m.nombre}</span>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>({m.key === 'tienda' ? (actionMode === 'tienda' ? modeSets.tienda.size : labelItemsList().filter(x => x.marcado_cliente && !x.coming_soon).length) : modeSets[m.key].size})</span>
                    </button>
                  )
                })}
              </div>
              {activo && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span style={{ flex: 1, fontSize: 12, color: '#7a7060' }}>{actionMode === 'tienda' ? 'Marcadas = las que estarán en la tienda. Marca para agregar, desmarca para sacar.' : 'Marca las casillas de las plantas que quieras.'}</span>
                  <button type="button" onClick={terminar}
                    style={{ padding: '6px 16px', fontSize: 14, fontWeight: 700, minHeight: 0, lineHeight: 1.2, borderRadius: 10, boxShadow: 'none', background: activo.color, color: '#fff', border: 'none', whiteSpace: 'nowrap' }}>
                    ✔ Terminar ({selectedLabels.size})
                  </button>
                </div>
              )}
            </div>
          )
        })()}
      </div>

      {lastLabelsPdf && (
        <div style={{ margin: '8px 0', padding: '10px 12px', background: '#fff8e1', border: '1px solid #e0c97a', borderRadius: 10, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <strong>📄 PDF de etiquetas guardado</strong>
            <div style={{ fontSize: 12, color: '#7a7060' }}>
              {[lastLabelsPdf.idCount ? `${lastLabelsPdf.idCount} identificaciones` : null, lastLabelsPdf.nameCount ? `${lastLabelsPdf.nameCount} etiquetas` : null, new Date(lastLabelsPdf.createdAt).toLocaleString()].filter(Boolean).join(' · ')}
            </div>
          </div>
          <button type="button" onClick={openLastLabelsPdf} style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }}>📄 Abrir</button>
          {!isWideScreen && typeof navigator !== 'undefined' && navigator.share && (
            <button type="button" onClick={shareLastLabelsPdf} style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }}>📤 Compartir</button>
          )}
          <button type="button" onClick={markLastLabelsPrinted} style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', background: '#4a5d3a', color: '#fff', border: 'none' }}>🖨️ Ya se imprimió</button>
          <button type="button" onClick={discardLastLabelsPdf} aria-label="Descartar PDF guardado" title="Descartar sin marcar como impreso" style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', background: '#fff', border: '1px solid #ccc' }}>🗑️</button>
        </div>
      )}
      {activeChips.length > 0 && (
        <div className="filter-chips-row">
          {activeChips.map(chip => (
            <span key={chip.key} className="filter-chip">
              {chip.label}
              <button type="button" onClick={chip.onRemove}>✕</button>
            </span>
          ))}
          <button type="button" className="filter-chip filter-chip-clear" onClick={clearAllGalleryFilters}>Limpiar todo</button>
        </div>
      )}

      {galleryFiltersOpen && (
        <div className="filter-sheet-overlay" onClick={() => setGalleryFiltersOpen(false)}>
          <div className="filter-sheet" onClick={e => e.stopPropagation()}>
            <div className="filter-sheet-header">
              <h3>🎛️ Filtros</h3>
              <button type="button" onClick={() => setGalleryFiltersOpen(false)}>✕</button>
            </div>

            <div className="filter-sheet-body">
              <details className="attr-panel" open>
                <summary className="attr-title" style={{ cursor: 'pointer' }}>Atributos rápidos</summary>
                <div className="attr-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {iconPills}
                </div>

                {renderGroupPanels(false)}
              </details>
              <details className="attr-panel">
                <summary className="attr-title" style={{ cursor: 'pointer' }}>🎨 Color y orden</summary>
                <div className="attr-row">
                  {chipsColor(colorCounts, galleryColorFilter).map(c => {
                    const on = galleryColorFilter === c.name
                    return (
                      <button key={c.name} type="button" onClick={() => setGalleryColorFilter(on ? 'all' : c.name)}
                        className={`attr-pill${on ? ' is-active' : ''}`}>
                        <span style={{ ...colorDotStyle(c.name, 13), marginRight: 6, verticalAlign: 'middle' }} />
                        {c.name} ({colorCounts[c.name] || 0}){on ? ' ✓' : ''}
                      </button>
                    )
                  })}
                  <button type="button" onClick={() => setGalleryColorFilter(galleryColorFilter === '__none__' ? 'all' : '__none__')}
                    className={`attr-pill${galleryColorFilter === '__none__' ? ' is-active is-neg' : ''}`}>
                    <span className="attr-icon">❔</span>Sin color ({plantsSinColor.length}){galleryColorFilter === '__none__' ? ' ✓' : ''}
                  </button>
                </div>

                <p className="attr-label">Ordenar</p>
                <div className="attr-row">
                  <button type="button" onClick={() => setGallerySortBy('nombre')} className={`attr-pill${gallerySortBy === 'nombre' ? ' is-active' : ''}`}>
                    <span className="attr-icon">🔤</span>Por nombre{gallerySortBy === 'nombre' ? ' ✓' : ''}
                  </button>
                  <button type="button" onClick={() => setGallerySortBy('color')} className={`attr-pill${gallerySortBy === 'color' ? ' is-active' : ''}`}>
                    <span className="attr-icon">🎨</span>Por color{gallerySortBy === 'color' ? ' ✓' : ''}
                  </button>
                </div>

                <p className="attr-label">Detección automática</p>
                <div className="attr-row">
                  <button type="button" disabled={!!colorScan || plantsPorDetectar.length === 0}
                    onClick={() => runColorDetection(plantsPorDetectar)}
                    className="attr-pill attr-pill--big">
                    <span className="attr-icon">🪄</span>
                    <span className="attr-text">
                      <span>{colorScan ? `Detectando ${colorScan.done}/${colorScan.total}...` : 'Detectar colores'}</span>
                      <small className="attr-state">{plantsPorDetectar.length} con foto sin color</small>
                    </span>
                  </button>
                </div>
                <p style={{ fontSize: 12, color: '#8a7a5c', margin: '6px 2px 0' }}>
                  Si alguna sale mal, toca el 🎨 de su tarjeta para corregirla. Las que corrijas a mano no se vuelven a cambiar.
                </p>
              </details>
              </div>


            <div className="filter-sheet-footer">

              <button type="button" className="clear-btn" onClick={clearAllGalleryFilters}>Limpiar todo</button>
              <button type="button" className="apply-btn" onClick={() => setGalleryFiltersOpen(false)}>
                Aplicar filtros ({galleryPlants.length} resultado{galleryPlants.length === 1 ? '' : 's'})
              </button>
            </div>
          </div>

        </div>
      )}
      {activeSelector && (() => {
            const config = {
              categoria: {
                title: 'Seleccionar categoría',
                placeholder: 'Buscar categoría...',
                search: catFilterSearch,
                setSearch: setCatFilterSearch,
                currentValue: galleryFilter,
                options: [
                  { value: 'all', label: 'Todas las categorías' },
                  ...(() => {
                    const term = catFilterSearch.trim().toLowerCase()
                    const result = []
                    ;[...categories.filter(c => !c.parent_id)].sort((a, b) => (/semilla/i.test(b.name) ? 1 : 0) - (/semilla/i.test(a.name) ? 1 : 0)).forEach(parent => {
                      const children = categories.filter(c => c.parent_id === parent.id)
                      const parentMatches = parent.name.toLowerCase().includes(term)
                      const matchingChildren = children.filter(ch => term === '' || ch.name.toLowerCase().includes(term))
                      if (term === '' || parentMatches || matchingChildren.length > 0) {
                        if (children.length === 0) {
                          result.push({ value: parent.id, label: `${parent.emoji} ${parent.name}` })
                        } else {
                          const expanded = term !== '' || expandedCategoryGroups.has(parent.id)
                          result.push({
                            value: parent.id,
                            label: `${parent.emoji} ${parent.name} — todas (${children.length})`,
                            isGroupHeader: true,
                            expanded,
                          })
                          if (expanded) {
                            const childrenToShow = parentMatches ? children : matchingChildren
                            childrenToShow.forEach(ch => result.push({ value: ch.id, label: `　↳ ${ch.emoji} ${ch.name}` }))
                          }
                        }
                      }
                    })
                    return result
                  })(),
                ],
              },
              proveedor: {
                title: 'Seleccionar proveedor',
                placeholder: 'Buscar proveedor...',
                search: provFilterSearch,
                setSearch: setProvFilterSearch,
                currentValue: galleryProveedor,
                options: [
                  { value: 'all', label: 'Todos los proveedores' },
                  { value: '__none__', label: 'Sin proveedor registrado' },
                  ...filteredProvs.map(p => ({ value: p, label: p })),
                ],
              },
              compra: {
                title: 'Seleccionar compra',
                placeholder: 'Buscar compra...',
                search: loteFilterSearch,
                setSearch: setLoteFilterSearch,
                currentValue: galleryLoteNumero,
                options: [
                  { value: 'all', label: 'Cualquier compra' },
                  ...filteredLotes.map(l => ({ value: l.id, label: `Compra #${l.numero}${l.proveedor ? ` — ${l.proveedor}` : ''}` })),
                ],
              },
              ventaLote: {
                title: 'Seleccionar venta',
                placeholder: 'Buscar venta...',
                search: ventaLoteFilterSearch,
                setSearch: setVentaLoteFilterSearch,
                currentValue: galleryVentaLoteNumero,
                options: [
                  { value: 'all', label: 'Cualquier venta' },
                  ...filteredVentaLotes.map(l => ({ value: l.id, label: `Venta #${l.numero}${l.cliente ? ` — ${l.cliente}` : ''}` })),
                ],
              },
            }[activeSelector]

            return createPortal(
              <div
                className="sub-sheet-overlay"
                onClick={() => setActiveSelector(null)}
                style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
              >
                <div className="sub-sheet" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480 }}>
                  <div className="sub-sheet-handle" />
                  <h4 className="sub-sheet-title">{config.title}</h4>
                  <div className="sub-sheet-search">
                    <span>🔍</span>
                    <input
                      placeholder={config.placeholder}
                      value={config.search}
                      onChange={e => config.setSearch(e.target.value)}
                    />
                  </div>
                  <div className="sub-sheet-list" onTouchStart={() => { const a = document.activeElement; if (a && a.tagName === 'INPUT') a.blur() }}>
                    {config.options.map(opt => (
                      <div
                        key={opt.value}
                        className={config.currentValue === opt.value ? 'sub-sheet-option selected' : 'sub-sheet-option'}
                        onClick={() => selectAndClose(activeSelector, opt.value)}
                        style={{ cursor: 'pointer', fontWeight: opt.isGroupHeader ? 700 : undefined, display: opt.isGroupHeader ? 'flex' : undefined, alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                      >
                        <span>{config.currentValue === opt.value ? '✓ ' : ''}{opt.label}</span>
                        {opt.isGroupHeader && (
                          <button
                            type="button"
                            aria-label={opt.expanded ? 'Ocultar subcategorías' : 'Ver subcategorías'}
                            onClick={e => { e.stopPropagation(); toggleCategoryGroupExpanded(opt.value) }}
                            style={{ border: 'none', background: 'transparent', fontSize: 16, padding: '2px 10px', cursor: 'pointer' }}
                          >{opt.expanded ? '▾' : '▸'}</button>
                        )}
                      </div>
                    ))}
                    {config.options.length === 1 && (
                      <p className="status-msg" style={{ padding: '10px 14px' }}>Sin resultados</p>
                    )}
                  </div>
                </div>
              </div>,
              document.body
            )
          })()}

      {galleryPlants.length === 0 ? (
        <p className="status-msg">No se encontraron plantas con esos criterios.</p>
      ) : (
        <>
        <div className="gallery-grid">
          {galleryPlants.map(p => (
            <div
              key={p.id}
              className="gallery-item"
              data-plant-id={p.id}
              onClick={() => {
                if (p.isSeed) { openSeedSheet(p.seedBatchId); return }
                setPhotoModalPlantId(p.id); setPhotoModalIndex(0); setPhotoModalMenuOpen(false); setPhotoModalSection('fotos'); setSeedVentasFilter('all')
              }}
              style={{
                position: 'relative',
                cursor: 'pointer',
                ...(actionMode && selectedLabels.has(p.id) ? { boxShadow: `0 0 0 3px ${modeColors[actionMode]}`, borderRadius: 8 } : null),
                ...(highlightPlantId === p.id ? { boxShadow: '0 0 0 4px #E6007E', borderRadius: 8 } : null),
              }}
            >
              {actionMode && (
                <label className="gallery-checkbox" title="Elegir esta planta" onClick={e => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selectedLabels.has(p.id)}
                    onChange={() => toggleLabelSelect(p.id)}
                    style={{ accentColor: modeColors[actionMode], outline: `2px solid ${modeColors[actionMode]}`, outlineOffset: 1 }}
                  />
                </label>
              )}
              {p.isSeed && <span title="Semilla" style={{ pointerEvents: 'none', position: 'absolute', top: 6, right: 6, zIndex: 2, background: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: '0.85rem', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }}>🌰</span>}
              {faltaInfo(p).length > 0 && <span title={`Falta: ${faltaInfo(p).join(', ')}`} style={{ pointerEvents: 'none', position: 'absolute', top: 4, right: 4, zIndex: 2, fontSize: '1.1rem' }}>🚩</span>}
              <div style={{ position: 'relative' }}>
                {p.image_url ? <img src={p.image_url} alt={p.name} /> : <div className="no-img-sm">{p.isSeed ? '🌰 Semillas' : 'Sin foto'}</div>}
              </div>
              <span>{p.name}</span>
              {p.codigo && <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#7a7060', letterSpacing: 0.5 }}>{p.codigo}</span>}
              {!p.isSeed && (() => {
                const idP = Number(p.label_printed_count) || 0, idC = Number(p.label_placed_count) || 0
                const nP = Number(p.label_name_printed_count) || 0, nC = Number(p.label_name_placed_count) || 0
                const hay = idP + nP > 0
                const falta = idP > idC || nP > nC
                const stockN = Number(p.stock) || 0
                // Lo que se muestra es lo DISPONIBLE para la venta (el total queda en el título al mantener presionado)
                const dispN = p.stock_disponible != null ? Number(p.stock_disponible) || 0 : stockN
                return (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: 2, margin: '1px auto 0' }}>
                  <span
                    title={`Disponible para la venta ${dispN} · Stock total ${stockN}`}
                    style={{ fontSize: '0.68rem', padding: '0 6px', lineHeight: 1.3, color: dispN > 0 ? '#8a7d66' : '#c0392b', whiteSpace: 'nowrap' }}
                  >📦 {dispN}</span>
                  <button
                    type="button"
                    title="Identificaciones y etiquetas: tengo disponibles · colocadas"
                    onClick={e => { e.stopPropagation(); setLabelSheetFor({ id: p.id, title: p.name, idP: String(Math.max(0, idP - idC)), idC: String(idC), nameP: String(Math.max(0, nP - nC)), nameC: String(nC) }) }}
                    style={{ display: 'block', margin: 0, padding: '0 6px', width: 'auto', minHeight: 0, lineHeight: 1.3, fontSize: '0.68rem', border: 'none', background: 'transparent', boxShadow: 'none', cursor: 'pointer', color: hay ? '#8a7d66' : '#c9bda3', opacity: hay ? 0.95 : 0.8 }}
                  >
                    {hay ? (<>
                      {idP > 0 && <>🪪 {Math.max(0, idP - idC)} · ✅{idC}</>}{idP > 0 && nP > 0 && '  '}{nP > 0 && <>🏷️ {Math.max(0, nP - nC)} · ✅{nC}</>}
                      {' '}<span style={{ color: falta ? '#d9a13a' : '#6f9a5a' }}>●</span>
                    </>) : '🏷️ ＋'}
                  </button>
                  </div>
                )
              })()}
              {p.isSeed && <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#6b5a45' }}>🌰 Semilla · Stock {p.stock} · ${p.price.toFixed(2)}</span>}
              {!p.isSeed && (
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); setColorPickerFor({ ids: [p.id], title: p.name }) }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5, margin: '3px auto 0', padding: '2px 9px',
                    width: 'auto', minHeight: 0, lineHeight: 1.3, fontSize: '0.75rem', fontWeight: 600,
                    border: '1px solid #E8DFC8', borderRadius: 12, background: p.color ? '#fff' : 'transparent',
                    boxShadow: 'none', color: p.color ? '#5B4636' : '#a89878', cursor: 'pointer',
                  }}
                >
                  {p.color ? (<><span style={colorDotStyle(p.color, 11)} />{p.color}</>) : '🎨 Sin color'}
                </button>
              )}
            </div>
          ))}
        </div>
        </>
      )}

      {labelSheetFor && createPortal(
        <div
          className="admin-sheet-overlay"
          onClick={() => saveLabelSheet(labelSheetFor, true)}
          style={{ position: 'fixed', inset: 0, zIndex: 3100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}
        >
          <div onClick={e => e.stopPropagation()} style={{ background: '#FBF6EA', width: '100%', maxWidth: 520, borderRadius: '18px 18px 0 0', padding: '14px 14px 22px', maxHeight: '80vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <strong style={{ color: '#5B4636', fontSize: 15 }}>🏷️ Etiquetas — {labelSheetFor.title}</strong>
              <button type="button" onClick={() => saveLabelSheet(labelSheetFor, true)} style={{ border: 'none', background: 'none', boxShadow: 'none', fontSize: 18, cursor: 'pointer', width: 'auto' }}>✕</button>
            </div>
            {[
              { title: '🪪 Identificación (foto grande)', p: 'idP', c: 'idC' },
              { title: '🏷️ Etiqueta con nombre (grapar)', p: 'nameP', c: 'nameC' },
            ].map(row => {
              const tengo = parseInt(labelSheetFor[row.p], 10) || 0
              const col = parseInt(labelSheetFor[row.c], 10) || 0
              return (
                <div key={row.p} style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap', margin: '8px 0' }}>
                  <span style={{ fontSize: 13, color: '#5B4636', flexBasis: '100%' }}>{row.title}</span>
                  <label style={{ fontSize: 12, color: '#5B4636' }}>Tengo (disponibles)<br /><input type="number" min="0" step="1" inputMode="numeric" value={labelSheetFor[row.p]} onChange={e => setLabelSheetFor(d => ({ ...d, [row.p]: e.target.value }))} onBlur={() => saveLabelSheet(labelSheetFor, false)} style={{ width: 70 }} /></label>
                  <button type="button" title="Pasar una de disponibles a colocadas" aria-label="Pasar una de disponibles a colocadas" disabled={tengo <= 0} style={{ width: 'auto', minHeight: 0, padding: '5px 12px', fontSize: 20, lineHeight: 1.2, opacity: tengo > 0 ? 1 : 0.35 }} onClick={() => { const nd = { ...labelSheetFor, [row.p]: String(tengo - 1), [row.c]: String(col + 1) }; setLabelSheetFor(nd); saveLabelSheet(nd, false) }}>➡️</button>
                  <label style={{ fontSize: 12, color: '#5B4636' }}>Colocadas (puestas)<br /><input type="number" min="0" step="1" inputMode="numeric" value={labelSheetFor[row.c]} onChange={e => setLabelSheetFor(d => ({ ...d, [row.c]: e.target.value }))} onBlur={() => saveLabelSheet(labelSheetFor, false)} style={{ width: 70 }} /></label>
                </div>
              )
            })}
            <div className="admin-item-actions" style={{ marginTop: 12 }}>
              <button type="button" className="full-form-btn" onClick={() => saveLabelSheet(labelSheetFor, true)}>✔ Listo</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {colorPickerFor && createPortal(
        <div
          className="admin-sheet-overlay"
          onClick={() => setColorPickerFor(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 3100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}
        >
          <div onClick={e => e.stopPropagation()} style={{ background: '#FBF6EA', width: '100%', maxWidth: 520, borderRadius: '18px 18px 0 0', padding: '14px 14px 22px', maxHeight: '80vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <strong style={{ color: '#5B4636', fontSize: 15 }}>🎨 Color — {colorPickerFor.title}</strong>
              <button type="button" onClick={() => setColorPickerFor(null)} style={{ border: 'none', background: 'none', boxShadow: 'none', fontSize: 18, cursor: 'pointer', width: 'auto' }}>✕</button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {PLANT_COLORS.map(c => {
                const current = colorPickerFor.ids.length === 1 && plants.find(x => x.id === colorPickerFor.ids[0])?.color === c.name
                return (
                  <button key={c.name} type="button"
                    onClick={() => { setPlantsColor(colorPickerFor.ids, c.name); setColorPickerFor(null) }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 7, width: 'auto', padding: '9px 14px',
                      border: `2px solid ${current ? '#2E8B57' : '#E8DFC8'}`, borderRadius: 18, background: current ? '#E6F3EA' : '#fff',
                      boxShadow: 'none', fontSize: 14, fontWeight: current ? 700 : 600, color: '#5B4636', cursor: 'pointer',
                    }}>
                    <span style={colorDotStyle(c.name, 16)} />{c.name}
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
              <input value={customColorText} onChange={e => setCustomColorText(e.target.value)} placeholder="Otro color (escríbelo, ej. Salmón)"
                style={{ flex: 1, minWidth: 0, boxSizing: 'border-box' }} />
              <button type="button" disabled={!customColorText.trim()}
                onClick={() => { const c = customColorText.trim(); const nombre = c.charAt(0).toUpperCase() + c.slice(1); setPlantsColor(colorPickerFor.ids, nombre); setCustomColorText(''); setColorPickerFor(null) }}
                style={{ width: 'auto', padding: '8px 14px' }}>Guardar</button>
            </div>
            <button type="button"
              onClick={() => { const ids = colorPickerFor.ids; setColorPickerFor(null); redetectColors(ids) }}
              style={{ marginTop: 14, width: '100%', padding: '10px 14px', border: '2px dashed #C9B98E', borderRadius: 14, background: 'transparent', boxShadow: 'none', fontSize: 14, fontWeight: 600, color: '#5B4636', cursor: 'pointer' }}>
              🪄 Detectar de nuevo con la foto
            </button>
          </div>
        </div>,
        document.body
      )}

      {shareModalOpen && (() => {
        const items = labelItemsList().filter(x => selectedLabels.has(x.id))
        const conFoto = items.filter(x => !x.isSeed && x.image_url).length
        const chico = { padding: '6px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }
        return createPortal(
          <div
            className="admin-sheet-overlay"
            onClick={() => setShareModalOpen(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460, width: '100%', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}>
              <div className="free-note-modal-header">
                <h4>📲 Fotos ({items.length})</h4>
                <button type="button" className="modal-close-btn" onClick={() => setShareModalOpen(false)}>✕</button>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '2px 2px 8px', borderBottom: '2px solid #E8DFC8' }}>
                <button type="button" onClick={() => selectAllLabels(galleryPlants)} style={chico}>☑ Todas</button>
                <button type="button" onClick={() => clearLabels()} style={chico}>🧹 Limpiar</button>
                <span style={{ flex: 1, textAlign: 'right', fontSize: 12, color: '#7a7060' }}>Con foto: {conFoto}</span>
              </div>
              <div style={{ overflowY: 'auto', maxHeight: '42vh', padding: '2px' }}>
                {items.length === 0 && <p className="status-msg">No hay plantas en la lista.</p>}
                {items.map(x => (
                  <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 2px', borderBottom: '1px solid #eee' }}>
                    {x.image_url ? (
                      <img src={x.image_url} alt="" loading="lazy" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} />
                    ) : (
                      <div style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#bbb' }}>🌱</div>
                    )}
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.name}</span>
                    <button type="button" aria-label="Quitar de la lista" title="Quitar de la lista" onClick={() => toggleLabelSelect(x.id)}
                      style={{ width: 24, border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer' }}>✕</button>
                  </div>
                ))}
              </div>
              <p style={{ margin: '8px 2px 0', fontSize: 12, color: '#7a7060' }}>Se envían las fotos con el nombre de cada planta, sin precio.</p>
              <button type="button" className="save-note-btn-inline" disabled={conFoto === 0 || sharingNotes} onClick={() => shareSelectedPhotosDirect(galleryRealPlants)} style={{ marginTop: 8 }}>
                {sharingNotes ? 'Preparando...' : `📲 Enviar fotos (${conFoto})`}
              </button>
            </div>
          </div>,
          document.body
        )
      })()}

      {carouselModalOpen && (() => {
        const items = labelItemsList().filter(x => selectedLabels.has(x.id))
        const idsReales = items.filter(x => !x.isSeed).map(x => x.id)
        const fotoDe = x => x.carousel_image_url || x.image_url
        const enCarrusel = plants.filter(x => x.coming_soon).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'))
        const visibles = enCarrusel.filter(x => x.marcado_cliente && fotoDe(x)).slice(0, 8)
        const visiblesIds = new Set(visibles.map(x => x.id))
        const motivo = x => (!x.marcado_cliente ? 'No se ve: no está en la tienda' : !fotoDe(x) ? 'No se ve: no tiene foto' : !visiblesIds.has(x.id) ? 'No se ve: ya hay 8' : '✓ Se ve en la tienda')
        const chico = { padding: '6px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }
        const titulo = txt => <p style={{ margin: '12px 2px 6px', fontSize: 12, fontWeight: 700, color: '#7a7060', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{txt}</p>
        const guardar = async () => {
          const marcadas = new Set(idsReales)
          const aQuitar = enCarrusel.filter(x => !marcadas.has(x.id)).map(x => x.id)
          const aPoner = idsReales.filter(id => !enCarrusel.some(x => x.id === id))
          if (aQuitar.length === 0 && aPoner.length === 0) { alert('El carrusel ya está igual a lo que marcaste.'); return }
          if (idsReales.length === 0 && !confirm('No marcaste ninguna planta: se quitarán todas del carrusel. ¿Seguro?')) return
          if (aPoner.length) await setComingSoonBulk(aPoner, true)
          if (aQuitar.length) await setComingSoonBulk(aQuitar, false)
          const fuera = items.filter(x => !x.isSeed && !x.marcado_cliente)
          if (fuera.length && confirm(`${fuera.length} planta(s) no están en la tienda y no se verían en el carrusel. ¿Ponerlas también en la tienda?`)) {
            markSelectedClienteAll(new Set(fuera.map(x => x.id)), true)
          }
        }
        return createPortal(
          <div
            className="admin-sheet-overlay"
            onClick={() => { setCarouselModalOpen(false); setCarouselPickFor(null) }}
            style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460, width: '100%', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}>
              <div className="free-note-modal-header">
                <h4>🎠 Carrusel ({visibles.length} de 8)</h4>
                <button type="button" className="modal-close-btn" onClick={() => { setCarouselModalOpen(false); setCarouselPickFor(null) }}>✕</button>
              </div>
              <p style={{ margin: '0 2px 6px', fontSize: 12, color: '#7a7060' }}>Es el carrusel de arriba de la tienda (🔜 Próximamente). Sale una foto por planta, hasta 8, en orden alfabético, y deben estar en la tienda.</p>

              <div style={{ overflowY: 'auto', maxHeight: '46vh', padding: '2px' }}>
                {enCarrusel.length === 0 && <p className="status-msg">Todavía no hay plantas en el carrusel.</p>}
                {enCarrusel.map(x => {
                  const fotos = [['Foto 1', x.image_url], ['Foto 2', x.extra_image_1], ['Foto 3', x.extra_image_2], ['Foto 4', x.extra_image_3]].filter(f => f[1])
                  return (
                    <div key={x.id} style={{ borderBottom: '1px solid #eee', padding: '6px 2px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {fotoDe(x) ? (
                          <img src={fotoDe(x)} alt="" loading="lazy" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} />
                        ) : (
                          <div style={{ width: 44, height: 44, borderRadius: 8, flexShrink: 0, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#bbb' }}>🌱</div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</div>
                          <small style={{ color: visiblesIds.has(x.id) ? '#2E6B47' : '#b06a00' }}>{motivo(x)}</small>
                        </div>
                        <button type="button" aria-label="Elegir la foto del carrusel" title="Elegir la foto" onClick={() => setCarouselPickFor(carouselPickFor === x.id ? null : x.id)} style={chico}>📷</button>
                        <button type="button" aria-label="Quitar del carrusel" title="Quitar del carrusel" onClick={() => { setComingSoonBulk([x.id], false); setModeSets(prev => ({ ...prev, carrusel: new Set(Array.from(prev.carrusel).filter(id => id !== x.id)) })) }}
                          style={{ width: 24, border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer' }}>✕</button>
                      </div>
                      {carouselPickFor === x.id && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 0 2px' }}>
                          {fotos.length === 0 && <small style={{ color: '#7a7060' }}>Esta planta no tiene fotos.</small>}
                          {fotos.map(([nombre, url]) => (
                            <button key={nombre} type="button" onClick={() => setCarouselPhoto(x.id, url)}
                              style={{ padding: 3, width: 'auto', minHeight: 0, borderRadius: 10, boxShadow: 'none', background: '#fff', border: `3px solid ${fotoDe(x) === url ? '#4a5d3a' : '#E8DFC8'}`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                              <img src={url} alt={nombre} style={{ width: 62, height: 62, objectFit: 'cover', borderRadius: 7 }} />
                              <small style={{ fontSize: 11 }}>{nombre}{fotoDe(x) === url ? ' ✓' : ''}</small>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {titulo(`Marcadas (${items.length})`)}
              <button type="button" className="save-note-btn-inline" onClick={guardar}>💾 Guardar carrusel ({idsReales.length})</button>
              <p style={{ margin: '6px 2px 0', fontSize: 12, color: '#7a7060' }}>El carrusel queda con las plantas que marcaste: las nuevas se agregan y las que desmarcaste se quitan.</p>
            </div>
          </div>,
          document.body
        )
      })()}

      {storeModalOpen && (() => {
        const items = tiendaListaItems()
        // Nada se guarda hasta tocar "Aceptar". Casilla marcada / círculo verde = quedará en la tienda; blanco = no.
        const deseada = x => modeSets.tienda.has(x.id)
        const idsReales = items.filter(x => !x.isSeed).map(x => x.id)
        const enTienda = items.filter(x => x.marcado_cliente).length
        const qLista = normalizarBusqueda(storeListSearch.trim())
        const listaVisible = qLista ? items.filter(x => normalizarBusqueda(x.name || '').includes(qLista)) : items
        const entran = items.filter(x => deseada(x) && !x.marcado_cliente)
        const salen = items.filter(x => !deseada(x) && x.marcado_cliente)
        const quedan = items.filter(deseada).length
        const cerrar = () => setStoreModalOpen(false)
        const enTiendaAhora = () => new Set(labelItemsList().filter(x => x.marcado_cliente && !x.coming_soon).map(x => x.id))
        const cancelarCambios = () => { setModeSets(prev => ({ ...prev, tienda: enTiendaAhora() })); setStoreModalOpen(false) }
        const marcarVisibles = valor => setModeSets(prev => { const n = new Set(prev.tienda); listaVisible.forEach(x => { if (valor) n.add(x.id); else n.delete(x.id) }); return { ...prev, tienda: n } })
        // Aplica los cambios de la lista a la tienda. Devuelve false si se cancela.
        const aplicarCambios = () => {
          if (quedan === 0 && !window.confirm('La tienda quedará vacía: el cliente no verá ninguna planta. ¿Continuar?')) return false
          if (faltanDatos > 0 && !window.confirm(`${faltanDatos} planta(s) quedarán en la tienda sin precio o sin tipo (el cliente las vería incompletas). ¿Continuar de todos modos?`)) return false
          if (entran.length) markSelectedClienteAll(new Set(entran.map(x => x.id)), true)
          if (salen.length) markSelectedClienteAll(new Set(salen.map(x => x.id)), false)
          setModeSets(prev => ({ ...prev, tienda: new Set() }))
          return true
        }
        // 1) Solo aceptar los cambios (no comparte nada)
        const aceptar = () => {
          if (!aplicarCambios()) return
          setStoreModalOpen(false)
          setActionMode(null)
        }
        // 2) y 3) Copiar o compartir el link. Si hay cambios sin aceptar, se pregunta antes: el link muestra la tienda ya guardada.
        const hayCambios = entran.length > 0 || salen.length > 0
        const conLinkActualizado = () => {
          if (!hayCambios) return true
          if (!window.confirm('Hay cambios sin aceptar: el link mostraría la tienda como está hoy. ¿Aceptarlos primero?')) return false
          return aplicarCambios()
        }
        const copiarLink = () => { if (conLinkActualizado()) copySharedLink() }
        const compartirLink = () => {
          if (!conLinkActualizado()) return
          setStoreModalOpen(false)
          setActionMode(null)
          sendStoreLink()
        }
        const fueraDeLista = labelItemsList().filter(x => x.marcado_cliente && !x.coming_soon && !selectedLabels.has(x.id)).length
        const faltaPrecio = x => !(Number(x.price) > 0)
        const faltaTipo = x => !x.isSeed && !x.presentacion
        const faltanDatos = items.filter(x => deseada(x) && (faltaPrecio(x) || faltaTipo(x))).length
        const campoMal = { border: '2px solid #b03434', background: '#fdeeee' }
        const chico = { padding: '6px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap' }
        const titulo = txt => <p style={{ margin: '12px 2px 6px', fontSize: 12, fontWeight: 700, color: '#7a7060', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{txt}</p>
        return createPortal(
          <div
            className="admin-sheet-overlay"
            onClick={cerrar}
            style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460, width: '100%', maxHeight: '94vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
              <div className="free-note-modal-header" style={{ position: 'sticky', top: 0, zIndex: 3, background: '#FBF6EA', paddingBottom: 4 }}>
                <h4>🛍️ Tienda ({items.length})</h4>
                <button type="button" className="modal-close-btn" onClick={cerrar}>✕</button>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '2px 2px 8px', borderBottom: '2px solid #E8DFC8' }}>
                <button type="button" onClick={() => marcarVisibles(true)} style={chico}>🟢 Marcar todas</button>
                <button type="button" onClick={() => marcarVisibles(false)} style={chico}>⚪ Quitar todas</button>
                <span style={{ flex: 1, textAlign: 'right', fontSize: 12, color: '#7a7060' }}>Quedarán en la tienda: <strong>{quedan}</strong></span>
              </div>
              <input
                type="search"
                placeholder="🔍 Buscar en la lista de la tienda..."
                value={storeListSearch}
                onChange={e => setStoreListSearch(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', margin: '8px 0 0', padding: '8px 10px', fontSize: 14, borderRadius: 10, border: '1px solid #ccc' }}
              />
                                              {faltanDatos > 0 && (
                <p style={{ margin: '6px 2px 0', fontSize: 12.5, color: '#b03434', fontWeight: 600 }}>
                  ⚠️ {faltanDatos} sin precio o sin tipo (en rojo): tócales el nombre para completarlos.
                </p>
              )}

              <div style={{ padding: '2px', flexShrink: 0 }}>
                {items.length === 0 && <p className="status-msg">No hay plantas en la lista.</p>}
                {listaVisible.length === 0 && items.length > 0 && <p className="status-msg">Ninguna coincide con "{storeListSearch}".</p>}
                {listaVisible.map(x => {
                  const abierto = storeEditId === x.id
                  const emojiTipo = x.isSeed ? '🌰' : String((PRESENTACIONES_ADMIN.find(([v]) => v === x.presentacion) || [])[1] || '').split(' ')[0]
                  const rojo = { color: '#b03434', fontWeight: 700 }
                  return (
                    <div key={x.id} style={{ borderBottom: '1px solid #eee' }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 6, padding: '5px 2px' }}>
                        {x.image_url ? (
                          <img src={x.image_url} alt="" loading="lazy" style={{ width: 30, height: 30, objectFit: 'cover', borderRadius: 6, flexShrink: 0, border: '1px solid #ddd' }} />
                        ) : (
                          <div style={{ width: 30, height: 30, borderRadius: 6, flexShrink: 0, border: '1px dashed #ccc' }} />
                        )}
                        <button type="button" onClick={() => setStoreEditId(abierto ? null : x.id)} title="Toca para editar tipo, precio y venta mínima"
                          style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 13, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'inherit', cursor: 'pointer' }}>
                          {x.name}
                        </button>
                        <span style={{ fontSize: 14, flexShrink: 0, ...(faltaTipo(x) ? rojo : {}) }}>{faltaTipo(x) ? '❓' : emojiTipo}</span>
                        {(() => {
                          // Lo que el cliente ve como stock: el "disponible" (en semillas, el stock del lote)
                          const dispCliente = x.isSeed ? (Number(x.stock) || 0) : (x.stock_disponible != null ? Number(x.stock_disponible) || 0 : Number(x.stock) || 0)
                          const minV = !x.isSeed ? Math.max(1, Number(x.venta_minima) || 1) : 1
                          const color = dispCliente <= 0 ? '#b03434' : (dispCliente < minV ? '#b86e00' : '#4a5d3a')
                          return (
                            <span title={`Disponible para el cliente: ${dispCliente}${dispCliente > 0 && dispCliente < minV ? ` (menos de la venta mínima de ${minV})` : ''}`}
                              style={{ fontSize: 12, fontWeight: 700, flexShrink: 0, minWidth: 34, textAlign: 'right', color }}>📦{dispCliente}</span>
                          )
                        })()}
                        <span style={{ fontSize: 13, flexShrink: 0, minWidth: 38, textAlign: 'right', ...(faltaPrecio(x) ? rojo : {}) }}>
                          {faltaPrecio(x) ? '$?' : `$${Number(x.price)}`}
                        </span>
                        <span style={{ fontSize: 11, color: '#7a7060', flexShrink: 0, minWidth: 20 }}>{!x.isSeed && Number(x.venta_minima) > 1 ? `×${x.venta_minima}` : ''}</span>
                        {!x.marcado_cliente && deseada(x) && <span style={{ fontSize: 11, color: '#2f7a3a', fontWeight: 700, flexShrink: 0 }}>nueva</span>}
                        {x.marcado_cliente && !deseada(x) && <span style={{ fontSize: 11, color: '#b03434', fontWeight: 700, flexShrink: 0 }}>sale</span>}
                        <button type="button" aria-label={deseada(x) ? 'Quitar de la tienda' : 'Poner en la tienda'} title={deseada(x) ? 'Quedará en la tienda: toca para quitarla' : 'No quedará en la tienda: toca para ponerla'}
                          onClick={() => setModeSets(prev => { const n = new Set(prev.tienda); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return { ...prev, tienda: n } })}
                          style={{ border: 'none', background: 'none', boxShadow: 'none', padding: '0 2px', minHeight: 0, fontSize: 20, lineHeight: 1, cursor: 'pointer', flexShrink: 0 }}>{deseada(x) ? '🟢' : '⚪'}</button>
                      </div>
                      {abierto && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '0 2px 8px 36px' }}>
                          {x.isSeed ? (
                            <span style={{ flex: 1, fontSize: 13, color: '#6b5a45', fontWeight: 600 }}>🌰 Semilla</span>
                          ) : (
                            <select
                              value={x.presentacion || ''}
                              onChange={e => updatePresentacionRapido(x.id, e.target.value)}
                              style={{ flex: '1 1 130px', minWidth: 0, fontSize: 13, padding: '5px 6px', borderRadius: 8, border: '1px solid #ccc', ...(faltaTipo(x) ? campoMal : {}) }}
                            >
                              <option value="">¿Qué es? (tipo)</option>
                              {PRESENTACIONES_ADMIN.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                            </select>
                          )}
                          <span style={{ fontSize: 13 }}>$</span>
                          <input
                            key={`${x.id}-${x.price}`}
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            placeholder="Precio"
                            defaultValue={Number(x.price) > 0 ? x.price : ''}
                            onBlur={e => updatePrecioTienda(x, e.target.value)}
                            style={{ width: 84, boxSizing: 'border-box', fontSize: 13, padding: '5px 6px', borderRadius: 8, border: '1px solid #ccc', ...(faltaPrecio(x) ? campoMal : {}) }}
                          />
                          {!x.isSeed && (
                            <>
                              <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>Se vende de a</span>
                              <input
                                key={`min-${x.id}-${x.venta_minima}`}
                                type="number"
                                inputMode="numeric"
                                step="1"
                                min="1"
                                placeholder="1"
                                defaultValue={Number(x.venta_minima) > 1 ? x.venta_minima : ''}
                                onBlur={e => updateMinimoRapido(x, e.target.value)}
                                style={{ width: 56, boxSizing: 'border-box', fontSize: 13, padding: '5px 6px', borderRadius: 8, border: '1px solid #ccc' }}
                              />
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {titulo('Descuento')}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100"
                  placeholder="% (0 lo quita)"
                  value={storeDiscount}
                  onChange={e => setStoreDiscount(e.target.value)}
                  style={{ flex: 1, minWidth: 0, boxSizing: 'border-box' }}
                />
                <button type="button" disabled={idsReales.length === 0} onClick={() => { if (window.confirm(`¿Aplicar este descuento a las ${idsReales.length} plantas de la lista?`)) applyDiscountPercent(idsReales, storeDiscount) }}>Aplicar</button>
              </div>

              <div style={{ position: 'sticky', bottom: 0, zIndex: 3, background: '#F3E9D2', margin: '12px -4px 0', padding: '8px 4px 4px', borderTop: '2px solid #E8DFC8' }}>
                <p style={{ margin: '0 2px 6px', fontSize: 12.5, color: '#5a5040', fontWeight: 600 }}>
                  {entran.length === 0 && salen.length === 0 ? 'Sin cambios en la tienda.' : `Al aceptar: ${entran.length} entran, ${salen.length} salen. Quedan ${quedan}.`}
                </p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={cancelarCambios} style={{ flex: '0 0 auto' }}>Cancelar cambios</button>
                  <button type="button" className="save-note-btn-inline" onClick={aceptar} style={{ flex: 1 }}>✅ Aceptar cambios</button>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <button type="button" onClick={copiarLink} style={{ ...chico, flex: 1, padding: '10px 8px', fontSize: 14 }}>📋 Copiar el link</button>
                  <button type="button" onClick={compartirLink} style={{ ...chico, flex: 1, padding: '10px 8px', fontSize: 14 }}>📤 Compartir el link</button>
                </div>
                <p style={{ margin: '10px 2px 4px', fontSize: 12.5, color: '#5a5040', fontWeight: 600 }}>Enviar a un cliente nuevo (cada uno va en un mensaje aparte):</p>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={() => compartirParaCliente('presentacion')} style={{ ...chico, flex: 1, whiteSpace: 'normal' }}>👋 Presentación</button>
                  <button type="button" onClick={() => compartirParaCliente('catalogo')} style={{ ...chico, flex: 1, whiteSpace: 'normal' }}>📖 Catálogo</button>
                  <button type="button" onClick={() => compartirParaCliente('whatsapp')} style={{ ...chico, flex: 1, whiteSpace: 'normal' }}>💬 Mi WhatsApp</button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      })()}
    </>
  )
}
