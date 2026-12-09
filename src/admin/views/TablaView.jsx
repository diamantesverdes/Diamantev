import { QUICK_FILTER_TONES } from '../components/FilterButtons'
import { coincideBusqueda, textoBuscableItem } from '../utils/busqueda'
import { esNombreCodigo, faltaInfo } from '../utils/plantas'
import { exportTableToExcel } from '../utils/tabla'
import { loteProration } from '../utils/ventas'

export default function TablaView(props) {
  const {
    categories, compras, decrementos, floraciones, gallerySearch, lotes, openSeedSheet,
    orders, plants, seedBatchesAsItems, setGallerySearch, setPhotoModalIndex,
    setPhotoModalPlantId, setPhotoModalSection, setTableFilter, setTableSort, tableFilters,
    tableSort, toggleComingSoon, toggleIsNew, toggleTableSort, updateDescuentoRapido,
    updateDisponibleRapido, updatePrecioRapido, updateStockRapido, ventaLotes,
  } = props

  const tableRows = [...plants, ...seedBatchesAsItems()].map(p => {
    const compraDePlanta = compras.find(c => c.plant_id === p.id)
    const loteDePlanta = compraDePlanta ? lotes.find(l => l.id === compraDePlanta.lote_id) : null
    let precioSugerido = null
    let costoSinEnvio = compraDePlanta && Number(compraDePlanta.unit_cost) > 0 ? Number(compraDePlanta.unit_cost) : null
    if (compraDePlanta && loteDePlanta) {
      const lineasDelLote = compras.filter(c => c.lote_id === loteDePlanta.id)
      const { lineas: lineasProrrateadas } = loteProration(loteDePlanta, lineasDelLote)
      const miLinea = lineasProrrateadas.find(l => l.id === compraDePlanta.id)
      if (miLinea && Number(miLinea.quantity) > 0) {
        precioSugerido = miLinea._lineTotal / Number(miLinea.quantity)
      }
    }
    if (p.isSeed && p.costoSemilla != null) { costoSinEnvio = p.costoSemilla.solo; precioSugerido = p.costoSemilla.conEnvio }
    const decrementoDePlanta = decrementos.find(d => d.plant_id === p.id)
    const ventaLoteDePlanta = decrementoDePlanta ? ventaLotes.find(l => l.id === decrementoDePlanta.lote_id) : null
    const orderDePlanta = orders.find(o => (o.order_items || []).some(it => it.plant_id === p.id))
    const categoria = categories.find(cat => cat.id === p.category_id)
    const vendido = !!(orderDePlanta || decrementoDePlanta)
    const florecio = floraciones.some(f => f.plant_id === p.id)
    const discountPercent = Number(p.discount_percent) || 0
    const price = Number(p.price) || 0
    return {
      id: p.id,
      image_url: p.image_url,
      hasPhoto: !!p.image_url,
      name: p.name || '',
      codigo: p.codigo || '',
      albumUrl: p.album_url || '',
      isSeed: !!p.isSeed,
      seedBatchId: p.seedBatchId || null,
      categoria: p.isSeed ? `🌰 Semilla${categoria ? ` · ${categoria.name}` : ''}` : (categoria ? categoria.name : ''),
      categoriaEmoji: p.isSeed ? '' : (categoria ? categoria.emoji : ''),
      categoriaId: p.category_id || '',
      categoriaParentId: categoria?.parent_id || '',
      proveedor: compraDePlanta?.proveedor || p.proveedor || '',
      price,
      precioSugerido,
      costoSinEnvio,
      discountPercent,
      priceWithDiscount: discountPercent > 0 ? price * (1 - discountPercent / 100) : price,
      stock: Number(p.stock) || 0,
      stockDisponible: p.stock_disponible != null ? Number(p.stock_disponible) || 0 : (Number(p.stock) || 0),
      height: p.height || '',
      is_new: !!p.is_new,
      on_sale: !!p.on_sale,
      coming_soon: !!p.coming_soon,
      flagged: faltaInfo(p).length > 0,
      florecio,
      vendido,
      loteNumero: loteDePlanta ? loteDePlanta.numero : null,
      fechaCompra: loteDePlanta ? loteDePlanta.created_at : (compraDePlanta ? compraDePlanta.created_at : null),
      ventaNumero: ventaLoteDePlanta ? ventaLoteDePlanta.numero : null,
      fechaVenta: ventaLoteDePlanta ? ventaLoteDePlanta.created_at : (orderDePlanta ? orderDePlanta.created_at : (decrementoDePlanta ? decrementoDePlanta.created_at : null)),
    }
  })

  const f = tableFilters
  const filteredRows = tableRows.filter(r => {
    if (gallerySearch && !coincideBusqueda(textoBuscableItem(r), gallerySearch)) return false
    if (f.categoria === '__seed__') { if (!r.isSeed) return false }
    else if (f.categoria === '__plants__') { if (r.isSeed) return false }
    else if (f.categoria !== 'all' && r.categoriaId !== f.categoria && r.categoriaParentId !== f.categoria) return false
    if (f.proveedor && !r.proveedor.toLowerCase().includes(f.proveedor.trim().toLowerCase())) return false
    if (f.precioMin !== '' && r.price < Number(f.precioMin)) return false
    if (f.precioMax !== '' && r.price > Number(f.precioMax)) return false
    if (f.stockMin !== '' && r.stock < Number(f.stockMin)) return false
    if (f.stockMax !== '' && r.stock > Number(f.stockMax)) return false
    if (f.altura && !r.height.toLowerCase().includes(f.altura.trim().toLowerCase())) return false
    if (f.nueva !== 'all' && (f.nueva === 'si') !== r.is_new) return false
    if (f.descuento !== 'all' && (f.descuento === 'si') !== r.on_sale) return false
    if (f.proximamente !== 'all' && (f.proximamente === 'si') !== r.coming_soon) return false
    if (f.revisar !== 'all' && (f.revisar === 'si') !== r.flagged) return false
    if (f.florecio !== 'all' && (f.florecio === 'si') !== r.florecio) return false
    if (f.vendido !== 'all' && (f.vendido === 'si') !== r.vendido) return false
    if (f.foto !== 'all' && (f.foto === 'si') !== r.hasPhoto) return false
    return true
  })

  // Orden natural (Epidendrum 2 antes que Epidendrum 10); los vacíos siempre quedan al final.
  const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })
  const isDateField = tableSort.field === 'fechaCompra' || tableSort.field === 'fechaVenta'
  const normSortValue = v => {
    if (v == null || v === '') return null
    if (tableSort.field === 'name' && esNombreCodigo(v)) return null
    if (isDateField) return new Date(v).getTime()
    if (typeof v === 'boolean') return v ? 1 : 0
    return v
  }
  const sortedRows = [...filteredRows].sort((a, b) => {
    const av = normSortValue(a[tableSort.field])
    const bv = normSortValue(b[tableSort.field])
    if (av === null && bv === null) return collator.compare(a.name, b.name)
    if (av === null) return 1
    if (bv === null) return -1
    const cmp = (typeof av === 'string' || typeof bv === 'string')
      ? collator.compare(String(av), String(bv))
      : av - bv
    if (cmp !== 0) return tableSort.dir === 'asc' ? cmp : -cmp
    return collator.compare(a.name, b.name)
  })

  const arrow = field => tableSort.field === field
    ? <span style={{ color: '#4a5d3a' }}>{tableSort.dir === 'asc' ? ' ▲' : ' ▼'}</span>
    : <span style={{ opacity: 0.35 }}> ⇅</span>
  const sortOptions = [
    ['name', 'Nombre'], ['categoria', 'Categoría'], ['proveedor', 'Proveedor'], ['price', 'Precio'],
    ['priceWithDiscount', 'Precio con desc.'], ['costoSinEnvio', 'Costo'], ['precioSugerido', 'Costo + envío'], ['stock', 'Stock'], ['stockDisponible', 'Disponible'], ['height', 'Altura'],
    ['loteNumero', 'N° compra'], ['fechaCompra', 'Fecha compra'], ['ventaNumero', 'N° venta'], ['fechaVenta', 'Fecha venta'],
  ]
  const thStyle = { padding: '6px 8px', border: '1px solid #ddd', background: '#F3ECDD', cursor: 'pointer', textAlign: 'left', verticalAlign: 'top', position: 'sticky', top: 0, zIndex: 2, boxShadow: 'inset 0 -1px 0 #ddd', userSelect: 'none' }
  const thTitleStyle = { display: 'block', whiteSpace: 'nowrap', fontWeight: 700, marginBottom: 4 }
  const tdStyle = { padding: '6px 8px', border: '1px solid #ddd', whiteSpace: 'nowrap', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'middle' }
  // Columnas fijas a la izquierda (Foto + Nombre) para saber qué planta es al deslizar de lado.
  const FOTO_W = 76, NOMBRE_W = 110
  const stickyBg = '#FBF7EE'
  const thFotoStyle = { ...thStyle, width: FOTO_W, left: 0, zIndex: 4 }
  const thNombreStyle = { ...thStyle, width: NOMBRE_W, left: FOTO_W, zIndex: 4, boxShadow: '3px 0 4px -2px rgba(0,0,0,0.18), inset 0 -1px 0 #ddd' }
  const tdFotoStyle = { ...tdStyle, position: 'sticky', left: 0, zIndex: 1, background: stickyBg }
  const tdNombreStyle = { ...tdStyle, position: 'sticky', left: FOTO_W, zIndex: 1, background: stickyBg, whiteSpace: 'normal', wordBreak: 'break-word', boxShadow: '3px 0 4px -2px rgba(0,0,0,0.18)' }
  const filterInputStyle = { display: 'block', width: 90, maxWidth: '100%', boxSizing: 'border-box', fontSize: 12, padding: '3px 4px' }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <p style={{ margin: 0, color: '#7a7060', fontSize: 13 }}>
          {sortedRows.length} de {tableRows.length} ítem(s) — toca un encabezado (⇅) para ordenar
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
          <label style={{ fontSize: 13, fontWeight: 600, color: '#5B4636', whiteSpace: 'nowrap' }}>Ordenar por</label>
          <select
            value={tableSort.field}
            onChange={e => setTableSort(prev => ({ ...prev, field: e.target.value }))}
            style={{ flex: 1, minWidth: 0, padding: '8px 6px', fontSize: 14 }}
          >
            {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button
            type="button"
            onClick={() => setTableSort(prev => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))}
            style={{ padding: '8px 12px', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }}
            aria-label="Cambiar dirección del orden"
          >
            {tableSort.dir === 'asc' ? '▲ Ascendente' : '▼ Descendente'}
          </button>
        </div>
        <button
          type="button"
          onClick={() => exportTableToExcel(sortedRows)}
          style={{
            background: QUICK_FILTER_TONES.sage.bg, border: `2px solid ${QUICK_FILTER_TONES.sage.border}`,
            borderRadius: 18, padding: '9px 14px', fontWeight: 700, color: '#5B4636', fontSize: 13.5, cursor: 'pointer',
          }}
        >
          ⬇️ Exportar a Excel ({sortedRows.length})
        </button>
      </div>
      <div style={{ overflow: 'auto', maxHeight: '75vh', WebkitOverflowScrolling: 'touch', border: '1px solid #E8DFC8', borderRadius: 8 }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%', minWidth: 1806, tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={thFotoStyle} onClick={() => toggleTableSort('hasPhoto')}>
                <span style={thTitleStyle}>Foto{arrow('hasPhoto')}</span>
                <select onClick={e => e.stopPropagation()} value={f.foto} onChange={e => setTableFilter('foto', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Con foto</option><option value="no">Sin foto</option>
                </select>
              </th>
              <th style={thNombreStyle} onClick={() => toggleTableSort('name')}>
                <span style={thTitleStyle}>Nombre{arrow('name')}</span>
                <input onClick={e => e.stopPropagation()} value={gallerySearch} onChange={e => setGallerySearch(e.target.value)} placeholder="Buscar..." style={filterInputStyle} />
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('codigo')}>
                <span style={thTitleStyle}>Código{arrow('codigo')}</span>
              </th>
              <th style={{ ...thStyle, width: 120 }} onClick={() => toggleTableSort('categoria')}>
                <span style={thTitleStyle}>Categoría{arrow('categoria')}</span>
                <select onClick={e => e.stopPropagation()} value={f.categoria} onChange={e => setTableFilter('categoria', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option>
                  <option value="__seed__">🌰 Semillas</option>
                  <option value="__plants__">🪴 Solo plantas</option>
                  {categories.filter(c => !c.parent_id).map(parent => {
                    const children = categories.filter(c => c.parent_id === parent.id)
                    if (children.length === 0) {
                      return <option key={parent.id} value={parent.id}>{parent.emoji} {parent.name}</option>
                    }
                    return (
                      <optgroup key={parent.id} label={`${parent.emoji} ${parent.name}`}>
                        <option value={parent.id}>{parent.emoji} {parent.name} (todas)</option>
                        {children.map(ch => <option key={ch.id} value={ch.id}>　↳ {ch.emoji} {ch.name}</option>)}
                      </optgroup>
                    )
                  })}
                </select>
              </th>
              <th style={{ ...thStyle, width: 110 }} onClick={() => toggleTableSort('proveedor')}>
                <span style={thTitleStyle}>Proveedor{arrow('proveedor')}</span>
                <input onClick={e => e.stopPropagation()} value={f.proveedor} onChange={e => setTableFilter('proveedor', e.target.value)} placeholder="Buscar..." style={filterInputStyle} />
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('costoSinEnvio')}>
                <span style={thTitleStyle}>Costo{arrow('costoSinEnvio')}</span>
              </th>
              <th style={{ ...thStyle, width: 100 }} onClick={() => toggleTableSort('precioSugerido')}>
                <span style={thTitleStyle}>Costo + envío{arrow('precioSugerido')}</span>
              </th>
              <th style={{ ...thStyle, width: 100 }} onClick={() => toggleTableSort('price')}>
                <span style={thTitleStyle}>Precio{arrow('price')}</span>
                <div style={{ display: 'flex', gap: 3 }}>
                  <input onClick={e => e.stopPropagation()} type="number" value={f.precioMin} onChange={e => setTableFilter('precioMin', e.target.value)} placeholder="Min" style={{ ...filterInputStyle, width: 44 }} />
                  <input onClick={e => e.stopPropagation()} type="number" value={f.precioMax} onChange={e => setTableFilter('precioMax', e.target.value)} placeholder="Max" style={{ ...filterInputStyle, width: 44 }} />
                </div>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('priceWithDiscount')}>
                <span style={thTitleStyle}>Con desc.{arrow('priceWithDiscount')}</span>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('stock')}>
                <span style={thTitleStyle}>Stock{arrow('stock')}</span>
                <div style={{ display: 'flex', gap: 3 }}>
                  <input onClick={e => e.stopPropagation()} type="number" value={f.stockMin} onChange={e => setTableFilter('stockMin', e.target.value)} placeholder="Min" style={{ ...filterInputStyle, width: 40 }} />
                  <input onClick={e => e.stopPropagation()} type="number" value={f.stockMax} onChange={e => setTableFilter('stockMax', e.target.value)} placeholder="Max" style={{ ...filterInputStyle, width: 40 }} />
                </div>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('stockDisponible')}>
                <span style={thTitleStyle}>Disponible{arrow('stockDisponible')}</span>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('height')}>
                <span style={thTitleStyle}>Altura{arrow('height')}</span>
                <input onClick={e => e.stopPropagation()} value={f.altura} onChange={e => setTableFilter('altura', e.target.value)} placeholder="Buscar..." style={filterInputStyle} />
              </th>
              <th style={{ ...thStyle, width: 80 }} onClick={() => toggleTableSort('is_new')}>
                <span style={thTitleStyle}>Nueva{arrow('is_new')}</span>
                <select onClick={e => e.stopPropagation()} value={f.nueva} onChange={e => setTableFilter('nueva', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Sí</option><option value="no">No</option>
                </select>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('on_sale')}>
                <span style={thTitleStyle}>Descuento{arrow('on_sale')}</span>
                <select onClick={e => e.stopPropagation()} value={f.descuento} onChange={e => setTableFilter('descuento', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Sí</option><option value="no">No</option>
                </select>
              </th>
              <th style={{ ...thStyle, width: 80 }} onClick={() => toggleTableSort('coming_soon')}>
                <span style={thTitleStyle}>Próx.{arrow('coming_soon')}</span>
                <select onClick={e => e.stopPropagation()} value={f.proximamente} onChange={e => setTableFilter('proximamente', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Sí</option><option value="no">No</option>
                </select>
              </th>
              <th style={{ ...thStyle, width: 80 }} onClick={() => toggleTableSort('flagged')}>
                <span style={thTitleStyle}>Falta info{arrow('flagged')}</span>
                <select onClick={e => e.stopPropagation()} value={f.revisar} onChange={e => setTableFilter('revisar', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Sí</option><option value="no">No</option>
                </select>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('florecio')}>
                <span style={thTitleStyle}>Floreció{arrow('florecio')}</span>
                <select onClick={e => e.stopPropagation()} value={f.florecio} onChange={e => setTableFilter('florecio', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Sí</option><option value="no">No</option>
                </select>
              </th>
              <th style={{ ...thStyle, width: 80 }} onClick={() => toggleTableSort('vendido')}>
                <span style={thTitleStyle}>Vendió{arrow('vendido')}</span>
                <select onClick={e => e.stopPropagation()} value={f.vendido} onChange={e => setTableFilter('vendido', e.target.value)} style={filterInputStyle}>
                  <option value="all">Todas</option><option value="si">Sí</option><option value="no">No</option>
                </select>
              </th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('loteNumero')}>N° compra{arrow('loteNumero')}</th>
              <th style={{ ...thStyle, width: 100 }} onClick={() => toggleTableSort('fechaCompra')}>Fecha compra{arrow('fechaCompra')}</th>
              <th style={{ ...thStyle, width: 90 }} onClick={() => toggleTableSort('ventaNumero')}>N° venta{arrow('ventaNumero')}</th>
              <th style={{ ...thStyle, width: 100 }} onClick={() => toggleTableSort('fechaVenta')}>Fecha venta{arrow('fechaVenta')}</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map(r => (
              <tr
                key={r.id}
                onClick={() => { if (r.isSeed) { openSeedSheet(r.seedBatchId); return } setPhotoModalPlantId(r.id); setPhotoModalIndex(0); setPhotoModalSection('fotos') }}
                style={{ cursor: 'pointer' }}
              >
                <td style={tdFotoStyle}>{r.image_url ? <img src={r.image_url} alt={r.name} loading="lazy" style={{ width: 55, height: 55, objectFit: 'cover', borderRadius: 8, display: 'block' }} /> : <div style={{ width: 55, height: 55, borderRadius: 8, background: '#F3ECDD', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#aaa' }}>—</div>}</td>
                <td style={tdNombreStyle}>{r.isSeed ? '🌰 ' : ''}{r.name}</td>
                <td style={tdStyle}>{r.codigo || '—'}</td>
                <td style={tdStyle}>{r.categoriaEmoji} {r.categoria || '—'}</td>
                <td style={tdStyle}>{r.proveedor || '—'}</td>
                <td style={tdStyle}>{r.costoSinEnvio != null ? `$${r.costoSinEnvio.toFixed(2)}` : '—'}</td>
                <td style={tdStyle}>{r.precioSugerido != null ? `$${r.precioSugerido.toFixed(2)}` : '—'}</td>
                <td style={tdStyle}>
                  {r.isSeed ? `$${r.price.toFixed(2)}` : (
                    <input
                      key={`${r.id}-p-${r.price}`}
                      type="number" inputMode="decimal" min="0" step="0.01"
                      defaultValue={r.price}
                      onClick={e => e.stopPropagation()}
                      onFocus={e => e.target.select()}
                      onBlur={e => updatePrecioRapido(r, e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
                      style={{ width: 72, padding: '4px 6px', fontSize: 14, boxSizing: 'border-box', borderRadius: 6, border: '1px solid #d8cfb8', background: '#fff' }}
                    />
                  )}
                </td>
                <td style={tdStyle}>
                  {r.isSeed ? '—' : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <input
                        key={`${r.id}-dc-${r.discountPercent}`}
                        type="number" inputMode="numeric" min="0" max="100" step="1" placeholder="0"
                        defaultValue={r.discountPercent || ''}
                        onClick={e => e.stopPropagation()}
                        onFocus={e => e.target.select()}
                        onBlur={e => updateDescuentoRapido(r, e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
                        style={{ width: 52, padding: '4px 6px', fontSize: 14, boxSizing: 'border-box', borderRadius: 6, border: '1px solid #d8cfb8', background: '#fff' }}
                      />%
                      {r.discountPercent > 0 && <strong>${r.priceWithDiscount.toFixed(2)}</strong>}
                    </span>
                  )}
                </td>
                <td style={tdStyle}>
                  <input
                    key={`${r.id}-${r.stock}`}
                    type="number" inputMode="numeric" min="0" step="1"
                    defaultValue={r.stock}
                    onClick={e => e.stopPropagation()}
                    onFocus={e => e.target.select()}
                    onBlur={e => updateStockRapido(r, e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
                    style={{ width: 56, padding: '4px 6px', fontSize: 14, boxSizing: 'border-box', borderRadius: 6, border: '1px solid #d8cfb8', background: '#fff' }}
                  />
                </td>
                <td style={tdStyle}>
                  {r.isSeed ? '—' : (
                    <input
                      key={`${r.id}-d-${r.stockDisponible}-${r.stock}`}
                      type="number" inputMode="numeric" min="0" step="1"
                      defaultValue={r.stockDisponible}
                      onClick={e => e.stopPropagation()}
                      onFocus={e => e.target.select()}
                      onBlur={e => updateDisponibleRapido(r, e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
                      style={{ width: 56, padding: '4px 6px', fontSize: 14, boxSizing: 'border-box', borderRadius: 6, border: '1px solid #d8cfb8', background: '#fff' }}
                    />
                  )}
                </td>
                <td style={tdStyle}>{r.height || '—'}</td>
                <td style={tdStyle}>
                  {r.is_new ? (
                    <button type="button" onClick={e => { e.stopPropagation(); toggleIsNew(r.id, true) }} style={{ background: 'none', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer', fontSize: 11, padding: '1px 5px' }}>✓ ✕</button>
                  ) : ''}
                </td>
                <td style={tdStyle}>{r.on_sale ? '✓' : ''}</td>
                <td style={tdStyle}>
                  {r.coming_soon ? (
                    <button type="button" onClick={e => { e.stopPropagation(); toggleComingSoon(r.id, true) }} style={{ background: 'none', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer', fontSize: 11, padding: '1px 5px' }}>✓ ✕</button>
                  ) : ''}
                </td>
                <td style={tdStyle}>{r.flagged ? '🚩' : ''}</td>
                <td style={tdStyle}>{r.florecio ? '🌸' : ''}</td>
                <td style={tdStyle}>{r.vendido ? '🛒' : ''}</td>
                <td style={tdStyle}>{r.loteNumero ?? '—'}</td>
                <td style={tdStyle}>{r.fechaCompra ? new Date(r.fechaCompra).toLocaleDateString() : '—'}</td>
                <td style={tdStyle}>{r.ventaNumero ?? '—'}</td>
                <td style={tdStyle}>{r.fechaVenta ? new Date(r.fechaVenta).toLocaleDateString() : '—'}</td>
              </tr>
            ))}
            {sortedRows.length === 0 && (
              <tr><td colSpan={21} style={{ ...tdStyle, textAlign: 'center' }}>No hay plantas con esos filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
