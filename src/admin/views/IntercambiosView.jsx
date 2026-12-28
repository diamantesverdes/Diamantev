import { createPortal } from 'react-dom'
import { INT_ESTADOS, INT_SQL, folioInt } from '../utils/intercambios'
import { coincideBusqueda, normalizarBusqueda } from '../utils/busqueda'
import { compararPlantasNumeradas, siguienteNumeroPlanta } from '../utils/plantas'

export default function IntercambiosView(props) {
  const {
    abrirEditarIntercambio, abrirNuevoIntercambio, cambiarEntregaIntercambio, cambiarEstadoIntercambio,
    categories, crearCategoriaParaIntercambio, eliminarIntercambio, guardarIntercambio, intEstadoFilter, intFocus, intForm, intFormOpen,
    intPicker, intSaving, intSearch, intercambioItems, intercambios, intercambiosOk, lotes,
    openCards, plants, resolverPlantaFila, seedItems, setIntEstadoFilter, setIntFocus, setIntForm,
    setIntFormOpen, setIntPicker, setIntSearch, toggleCard, ventaLotes,
  } = props

  // Las plantas y los lotes de semillas (🌰) se pueden elegir igual en un intercambio
  const todos = [...plants, ...(seedItems || [])]
  const coincideItem = (x, t) => coincideBusqueda(x.name, t) || !!(x.isSeed && String(t || '').trim().length >= 3 && normalizarBusqueda('semillas').includes(normalizarBusqueda(String(t).trim())))
  const term = normalizarBusqueda(intSearch.trim())
  const itemsDe = i => intercambioItems.filter(x => x.intercambio_id === i.id)
  const DIAS_REVISAR = 90 // 3 meses en cuarentena → avisar para revisar
  const diasEstado = x => (x.estado_fecha ? Math.max(0, Math.floor((Date.now() - new Date(x.estado_fecha).getTime()) / 86400000)) : null)
  const revisar = x => x.direccion === 'recibido' && (x.estado || 'cuarentena') === 'cuarentena' && diasEstado(x) !== null && diasEstado(x) >= DIAS_REVISAR
  const textoDias = d => (d === 0 ? 'hoy' : `${d} día${d === 1 ? '' : 's'}`)
  const cuenta = e => intercambioItems.filter(x => x.direccion === 'recibido' && x.estado === e).length
  const porEntregar = intercambioItems.filter(x => x.direccion === 'entregado' && !x.entregado).length
  const porRecibir = intercambioItems.filter(x => x.direccion === 'recibido' && !x.entregado).length
  const casilla = (x, texto) => (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: x.entregado ? '#2f6b3a' : '#b06a00' }}>
      <input type="checkbox" checked={!!x.entregado} onChange={e => cambiarEntregaIntercambio(x, e.target.checked)} style={{ width: 20, height: 20, margin: 0 }} />
      {texto}
    </label>
  )
  const plantaDe = x => todos.find(q => String(q.id) === String(x.plant_id)) || todos.find(q => normalizarBusqueda(q.name) === normalizarBusqueda(x.plant_name || ''))
  const filaNombre = x => {
    const url = (plantaDe(x) || {}).image_url
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {url
          ? <img src={url} alt="" loading="lazy" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} />
          : <div style={{ width: 48, height: 48, borderRadius: 8, flexShrink: 0, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#bbb' }}>🌱</div>}
        <span style={{ flex: 1, minWidth: 0 }}>{x.plant_name}</span>
        <span>× {x.quantity}</span>
      </div>
    )
  }
  const thI = { padding: '4px', fontSize: 11, fontWeight: 700, color: '#7a7060', textAlign: 'left', borderBottom: '2px solid #d8cfb8' }
  const tdI = { padding: '6px 4px', borderBottom: '1px solid #eee', verticalAlign: 'middle', fontSize: 14 }
  const fotoNombre = x => {
    const url = (plantaDe(x) || {}).image_url
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {url
          ? <img src={url} alt="" loading="lazy" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid #ddd', display: 'block' }} />
          : <div style={{ width: 64, height: 64, borderRadius: 8, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, color: '#bbb' }}>🌱</div>}
        <span style={{ fontSize: 12.5, lineHeight: 1.2, fontWeight: 600, color: '#3b3b32' }}>{String(x.plant_id).startsWith('seed:') ? '🌰 ' : ''}{x.plant_name}{Number(x.quantity) !== 1 && <span style={{ fontWeight: 400, color: '#7a7060' }}> × {x.quantity}</span>}</span>
      </div>
    )
  }
  const fotoCelda = x => {
    const url = (plantaDe(x) || {}).image_url
    return url
      ? <img src={url} alt="" loading="lazy" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, border: '1px solid #ddd', display: 'block' }} />
      : <div style={{ width: 48, height: 48, borderRadius: 8, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#bbb' }}>🌱</div>
  }
  const checkCelda = (x, etiqueta) => (
    <input type="checkbox" aria-label={etiqueta} checked={!!x.entregado} onChange={e => cambiarEntregaIntercambio(x, e.target.checked)} style={{ width: 24, height: 24, margin: 0 }} />
  )
  const fechaDe = i => (i.fecha ? new Date(`${i.fecha}T12:00:00`).toLocaleDateString() : '')
  const filtrados = intercambios.filter(i => {
    const its = itemsDe(i)
    if (intEstadoFilter === 'revisar') { if (!its.some(revisar)) return false }
    else if (intEstadoFilter === 'por_entregar') { if (!its.some(x => x.direccion === 'entregado' && !x.entregado)) return false }
    else if (intEstadoFilter === 'por_recibir') { if (!its.some(x => x.direccion === 'recibido' && !x.entregado)) return false }
    else if (intEstadoFilter !== 'all' && !its.some(x => x.direccion === 'recibido' && x.estado === intEstadoFilter)) return false
    if (!term) return true
    return [folioInt(i), i.contacto, i.nota, ...its.map(x => x.plant_name)].some(t => normalizarBusqueda(t).includes(term))
  })
  const chip = (key, texto) => (
    <button key={key} type="button" onClick={() => setIntEstadoFilter(key)}
      style={{ padding: '6px 12px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 16, boxShadow: 'none', whiteSpace: 'nowrap', fontWeight: intEstadoFilter === key ? 700 : 500, background: intEstadoFilter === key ? '#E8F1E0' : '#fff', border: `2px solid ${intEstadoFilter === key ? '#4a5d3a' : '#d8cfb8'}`, color: '#5B4636' }}>
      {texto}
    </button>
  )
  const lineaForm = (lado, r, idx) => {
    const pl = resolverPlantaFila(r)
    const setRow = patch => setIntForm(f => ({ ...f, [lado]: f[lado].map((x, j) => (j === idx ? { ...x, ...patch } : x)) }))
    let pista = ''
    let colorPista = '#7a7060'
    if (r.name.trim()) {
      if (lado === 'entregados') {
        if (!pl) { pista = '⚠️ No existe en tu galería'; colorPista = '#b03434' }
        else {
          // al editar, lo que esta misma línea ya entregó cuenta como disponible
          const disp = (Number(pl.stock) || 0) + (r.itemId && r.origPlantId === String(pl.id) ? (Number(r.origQty) || 0) : 0)
          if (disp < (Number(r.qty) || 0)) { pista = `⚠️ Solo tienes ${disp} disponible${disp === 1 ? '' : 's'}`; colorPista = '#b03434' }
          else pista = `${pl.isSeed ? '🌰 Semillas · ' : ''}Stock: ${pl.stock || 0}${r.itemId ? ` (+${Number(r.origQty) || 0} de este intercambio)` : ''}`
        }
      } else pista = pl ? (pl.isSeed ? `🌰 Las semillas se suman a este lote (stock ${pl.stock || 0}).` : `Ya existe (stock ${pl.stock || 0}). Lo recibido no se suma hasta que quede Establecida.`) : r.esSemilla ? `🌰 Se crea un lote de semillas nuevo con ${Number(r.qty) || 0} semillas.${r.file ? ' Con foto ✓' : ' Toca "🖼️ Foto" para subirla.'}` : `🌱 Planta nueva: se crea oculta y sin stock.${r.file ? ' Con foto ✓' : ' Toca "🖼️ Foto" para subirla desde tu celular.'}`
    }
    const clave = `${lado}-${idx}`
    const escrito = r.name.trim()
    const sugerencias = (intFocus === clave && escrito && !(pl && normalizarBusqueda(pl.name) === normalizarBusqueda(escrito)))
      ? todos.filter(x => coincideItem(x, escrito)).sort(compararPlantasNumeradas).slice(0, 40)
      : []
    const miniatura = (pl2, size) => (pl2 && pl2.image_url
      ? <img src={pl2.image_url} alt="" loading="lazy" style={{ width: size, height: size, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} />
      : <div style={{ width: size, height: size, borderRadius: 8, flexShrink: 0, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.45, color: '#bbb' }}>🌱</div>)
    return (
      <div key={idx} style={{ position: 'relative', display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        {pl ? miniatura(pl, 40) : (r.file ? <img src={URL.createObjectURL(r.file)} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} /> : null)}
        <input placeholder={lado === 'entregados' ? 'Planta que entregas' : 'Planta que recibes'} value={r.name}
          onChange={e => setRow({ name: e.target.value, seedBatchId: null })}
          onFocus={() => setIntFocus(clave)}
          onBlur={() => setTimeout(() => setIntFocus(f => (f === clave ? null : f)), 200)}
          style={{ flex: '1 1 130px', minWidth: 0, boxSizing: 'border-box' }} />
        <button type="button" aria-label="Elegir entre mis plantas" title="Elegir entre mis plantas"
          onClick={() => setIntPicker({ lado, idx, term: '' })}
          style={{ width: 36, height: 36, minHeight: 0, padding: 0, fontSize: 18, borderRadius: 10, boxShadow: 'none', cursor: 'pointer' }}>📋</button>
        {lado === 'recibidos' && !pl && (
          <label title="Subir foto desde tu celular" style={{ height: 36, padding: '0 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 13, fontWeight: 700, borderRadius: 10, border: '2px solid #aaa', cursor: 'pointer', background: '#fff', boxSizing: 'border-box' }}>
            🖼️ Foto
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { setRow({ file: e.target.files[0] || null }); e.target.value = '' }} />
          </label>
        )}
        <input type="number" inputMode="numeric" min="1" value={r.qty} onChange={e => setRow({ qty: e.target.value })} style={{ width: 62, boxSizing: 'border-box' }} aria-label="Cantidad" />
        <button type="button" aria-label="Quitar fila" onClick={() => setIntForm(f => ({ ...f, [lado]: f[lado].filter((_, j) => j !== idx) }))}
          style={{ width: 28, border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer' }}>✕</button>
        {sugerencias.length > 0 && (
          <div style={{ flex: '1 0 100%', background: '#fff', border: '1px solid #d8cfb8', borderRadius: 10, overflowY: 'auto', maxHeight: 280, boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }}>
            {sugerencias.map(x => (
              <button key={x.id} type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => { setRow({ name: x.name, seedBatchId: x.isSeed ? x.seedBatchId : null }); setIntFocus(null) }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', background: '#fff', border: 'none', borderBottom: '1px solid #f0eadb', borderRadius: 0, boxShadow: 'none', padding: '6px 8px', minHeight: 0, color: '#3b3b32', cursor: 'pointer' }}>
                {miniatura(x, 44)}
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.2 }}>{x.name}</span>
                  <small style={{ color: '#7a7060' }}>{x.isSeed ? '🌰 ' : ''}Stock {x.stock || 0}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        {pista && <small style={{ flex: '1 0 100%', color: colorPista }}>{pista}</small>}
        {r.name.trim() && (
          <label style={{ flex: '1 0 100%', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer', color: r.entregado ? '#2f6b3a' : '#b06a00' }}>
            <input type="checkbox" checked={!!r.entregado} onChange={e => setRow({ entregado: e.target.checked })} style={{ width: 22, height: 22, margin: 0 }} />
            {lado === 'entregados' ? (r.entregado ? '✅ Ya la entregué' : 'Ya la entregué') : (r.entregado ? '✅ Ya la recibí' : 'Ya la recibí')}
          </label>
        )}
        {lado === 'recibidos' && !pl && r.name.trim() && (
          <div style={{ flex: '1 0 100%', display: 'flex', gap: 6, alignItems: 'center' }}>
            <select value={r.category_id || ''} onChange={e => setRow({ category_id: e.target.value })} aria-label="Categoría de la planta nueva"
              style={{ flex: '1 1 0', minWidth: 0, boxSizing: 'border-box', padding: '8px', borderRadius: 6 }}>
              <option value="">{r.esSemilla ? 'Categoría (obligatoria)' : 'Categoría (opcional)'}</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.emoji ? `${c.emoji} ` : ''}{c.name}</option>)}
            </select>
            <button type="button" onClick={() => crearCategoriaParaIntercambio(lado, idx)}
              style={{ flexShrink: 0, padding: '8px 10px', fontSize: 13, minHeight: 0, borderRadius: 6, cursor: 'pointer' }}>➕ Nueva</button>
          </div>
        )}
        {lado === 'recibidos' && !pl && r.name.trim() && (
          <label style={{ flex: '1 0 100%', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer', color: '#5B4636' }}>
            <input type="checkbox" checked={!!r.esSemilla} onChange={e => setRow({ esSemilla: e.target.checked })} style={{ width: 22, height: 22, margin: 0 }} />
            🌰 Son semillas (crear un lote de semillas)
          </label>
        )}
        {(() => {
          if (!r.name.trim() || (pl && normalizarBusqueda(pl.name) === normalizarBusqueda(r.name))) return null
          const sig = siguienteNumeroPlanta(r.name, plants)
          if (!sig || normalizarBusqueda(sig.siguiente) === normalizarBusqueda(r.name)) return null
          return (
            <button type="button" onClick={() => setRow({ name: sig.siguiente })}
              style={{ flex: '1 0 100%', textAlign: 'left', background: '#eef5e6', border: '1px solid #b9d3a3', borderRadius: 8, padding: '6px 10px', minHeight: 0, boxShadow: 'none', color: '#3b3b32', cursor: 'pointer', fontSize: 13 }}>
              🔢 Último: <strong>{sig.ultimo}</strong> → usar <strong>{sig.siguiente}</strong>
            </button>
          )
        })()}
      </div>
    )
  }
  return (
    <div>
      {!intercambiosOk && (
        <div style={{ background: '#fff8e1', border: '1px solid #e0c97a', borderRadius: 10, padding: 12 }}>
          <strong>Falta crear las tablas de Intercambios</strong>
          <p style={{ fontSize: 13, margin: '6px 0' }}>Se hace una sola vez: abre Supabase → SQL Editor, pega esto y toca Run. Después recarga la app.</p>
          <pre style={{ fontSize: 11, whiteSpace: 'pre-wrap', background: '#fff', padding: 8, borderRadius: 8, border: '1px solid #eee', maxHeight: 220, overflow: 'auto' }}>{INT_SQL}</pre>
          <button type="button" onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(INT_SQL).then(() => alert('SQL copiado.')) }}>📋 Copiar SQL</button>
        </div>
      )}
      {intercambiosOk && (
        <>
          <button type="button" className="save-note-btn-inline" onClick={abrirNuevoIntercambio} style={{ marginBottom: 8 }}>➕ Nuevo intercambio</button>
          <div style={{ position: 'relative', marginBottom: 8 }}>
            <input className="order-search" placeholder="🔍 Folio, persona o planta…" value={intSearch} onChange={e => setIntSearch(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', margin: 0, paddingRight: 44 }} />
            {intSearch && (
              <button type="button" aria-label="Borrar búsqueda" onClick={() => setIntSearch('')}
                style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 34, height: 34, minHeight: 0, padding: 0, border: 'none', background: 'none', boxShadow: 'none', fontSize: 20, color: '#7a7060', cursor: 'pointer' }}>✕</button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {chip('all', 'Todos')}
            {chip('por_entregar', `📤 Por entregar (${porEntregar})`)}
            {chip('por_recibir', `📥 Por recibir (${porRecibir})`)}
            {chip('revisar', `⚠️ Revisar (${intercambioItems.filter(revisar).length})`)}
            {chip('cuarentena', `🌱 En cuarentena (${cuenta('cuarentena')})`)}
            {chip('establecida', `✅ Establecidas (${cuenta('establecida')})`)}
            {chip('baja', `🥀 Bajas (${cuenta('baja')})`)}
          </div>
          {filtrados.length === 0 && <p className="status-msg">{intercambios.length === 0 ? 'Todavía no hay intercambios. Toca "Nuevo intercambio".' : 'No se encontraron intercambios.'}</p>}
          {filtrados.map(i => {
            const its = itemsDe(i)
            const ent = its.filter(x => x.direccion === 'entregado')
            const rec = its.filter(x => x.direccion === 'recibido')
            const pendEnt = ent.filter(x => !x.entregado).length
            const pendRec = rec.filter(x => !x.entregado).length
            const key = `int-${i.id}`
            const abierto = openCards.has(key)
            const resumen = Object.keys(INT_ESTADOS).map(e => ({ e, n: rec.filter(x => (x.estado || 'cuarentena') === e).length })).filter(x => x.n > 0).map(x => `${INT_ESTADOS[x.e].icon} ${x.n}`).join(' ')
            return (
              <div key={i.id} className="admin-item lote-group collapsible-card" data-open={abierto ? 'true' : 'false'}
                style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box', background: '#FBF7EC', marginBottom: 8 }}>
                <div className="admin-item-info" style={{ width: '100%' }}>
                  <div className="card-title-row" onClick={() => toggleCard(key)} style={{ cursor: 'pointer' }}>
                    <strong>{abierto ? '▾' : '▸'} 🔄 {folioInt(i)} — {i.contacto || 'Sin nombre'}</strong>
                    <div style={{ fontSize: 12, color: '#7a7060' }}>{fechaDe(i)} · {ent.length} entregada{ent.length === 1 ? '' : 's'} · {rec.length} recibida{rec.length === 1 ? '' : 's'}{resumen ? ` · ${resumen}` : ''}{rec.filter(revisar).length ? ` · ⚠️ ${rec.filter(revisar).length} para revisar` : ''}{(pendEnt || pendRec) ? ` · ⏳${pendEnt ? ` ${pendEnt} por entregar` : ''}${pendRec ? ` ${pendRec} por recibir` : ''}` : ''}</div>
                  </div>
                  {i.nota && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#5a5040' }}>📝 {i.nota}</p>}
                  <p className="attr-label" style={{ margin: '12px 0 4px', color: '#14A89E', fontWeight: 700 }}>📤 Lo que entregué</p>
                  {ent.length === 0 ? <small style={{ color: '#7a7060' }}>— nada —</small> : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                      <colgroup><col /><col style={{ width: 84 }} /></colgroup>
                      <thead><tr><th style={thI}>Planta</th><th style={{ ...thI, textAlign: 'center' }}>Entregada</th></tr></thead>
                      <tbody>
                        {ent.map(x => (
                          <tr key={x.id} style={{ background: x.entregado ? '#EEF5E6' : 'transparent' }}>
                            <td style={tdI}>{fotoNombre(x)}</td>
                            <td style={{ ...tdI, textAlign: 'center' }}>{checkCelda(x, 'Entregada')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <p className="attr-label" style={{ margin: '12px 0 4px', color: '#14A89E', fontWeight: 700 }}>📥 Lo que recibí</p>
                  {rec.length === 0 ? <small style={{ color: '#7a7060' }}>— nada —</small> : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                      <colgroup><col style={{ width: 104 }} /><col style={{ width: 64 }} /><col /></colgroup>
                      <thead><tr><th style={thI}>Planta</th><th style={{ ...thI, textAlign: 'center' }}>Recibido</th><th style={thI}>Estado</th></tr></thead>
                      <tbody>
                        {rec.map(x => {
                          const est = INT_ESTADOS[x.estado] || INT_ESTADOS.cuarentena
                          const dias = diasEstado(x)
                          const enCuarentena = (x.estado || 'cuarentena') === 'cuarentena'
                          const alerta = revisar(x)
                          return (
                            <tr key={x.id} style={{ background: alerta ? '#FDECEA' : (x.entregado ? '#EEF5E6' : 'transparent') }}>
                              <td style={tdI}>{fotoNombre(x)}</td>
                              <td style={{ ...tdI, textAlign: 'center' }}>{checkCelda(x, 'Recibida')}</td>
                              <td style={tdI}>
                                <select value={x.estado || 'cuarentena'} onChange={e => cambiarEstadoIntercambio(x, e.target.value)}
                                  style={{ width: '100%', boxSizing: 'border-box', background: est.bg, color: est.color, fontWeight: 700, fontSize: 11, border: `1px solid ${est.color}`, borderRadius: 8, padding: '5px 0' }}>
                                  {Object.entries(INT_ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.corto || v.label}</option>)}
                                </select>
                                {dias !== null && (enCuarentena
                                  ? <small style={{ display: 'block', marginTop: 2, fontSize: 12, fontWeight: 700, color: alerta ? '#b03434' : '#7a7060' }}>{alerta ? '⚠️ ' : '⏱ '}{textoDias(dias)}{alerta ? ' · revisar si ya sale de cuarentena' : ''}</small>
                                  : <small style={{ display: 'block', marginTop: 2, fontSize: 11, color: '#7a7060' }}>desde {new Date(x.estado_fecha).toLocaleDateString()}</small>)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                    <button type="button" onClick={() => abrirEditarIntercambio(i)} style={{ background: '#fff', color: '#4a5d3a', border: '1px solid #4a5d3a' }}>✏️ Editar intercambio</button>
                    <button type="button" onClick={() => eliminarIntercambio(i)} style={{ background: '#fff', color: '#b03434', border: '1px solid #b03434' }}>🗑️ Eliminar intercambio</button>
                  </div>
                </div>
              </div>
            )
          })}
        </>
      )}

      {intPicker && createPortal(
        (() => {
          const lista = todos
            .filter(x => coincideItem(x, intPicker.term))
            .sort(compararPlantasNumeradas)
          const elegir = x => {
            const { lado, idx } = intPicker
            setIntForm(f => ({ ...f, [lado]: f[lado].map((q, j) => (j === idx ? { ...q, name: x.name, seedBatchId: x.isSeed ? x.seedBatchId : null } : q)) }))
            setIntPicker(null)
          }
          return (
            <div className="admin-sheet-overlay" onClick={() => setIntPicker(null)}
              style={{ position: 'fixed', inset: 0, zIndex: 3100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 520, width: '100%', height: '88vh', display: 'flex', flexDirection: 'column' }}>
                <div className="free-note-modal-header">
                  <h4>📋 Mis plantas y semillas ({lista.length})</h4>
                  <button type="button" className="modal-close-btn" onClick={() => setIntPicker(null)}>✕</button>
                </div>
                <input autoFocus className="order-search" placeholder="🔍 Buscar por nombre…" value={intPicker.term}
                  onChange={e => setIntPicker(v => ({ ...v, term: e.target.value }))}
                  style={{ width: '100%', maxWidth: 'none', boxSizing: 'border-box', marginBottom: 8 }} />
                <div style={{ overflowY: 'auto', flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 8, alignContent: 'start', paddingBottom: 8 }}>
                  {lista.length === 0 && <p className="status-msg" style={{ gridColumn: '1 / -1' }}>No se encontraron plantas.</p>}
                  {lista.slice(0, 150).map(x => (
                    <button key={x.id} type="button" onClick={() => elegir(x)}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 6, background: '#fff', border: '1px solid #E8DFC8', borderRadius: 10, boxShadow: 'none', minHeight: 0, color: '#3b3b32', cursor: 'pointer' }}>
                      {x.image_url
                        ? <img src={x.image_url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8 }} />
                        : <div style={{ width: '100%', aspectRatio: '1', borderRadius: 8, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, color: '#bbb' }}>🌱</div>}
                      <span style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.15, textAlign: 'center', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.name}</span>
                      <small style={{ color: '#7a7060' }}>{x.isSeed ? '🌰 ' : ''}Stock {x.stock || 0}</small>
                    </button>
                  ))}
                  {lista.length > 150 && <p className="status-msg" style={{ gridColumn: '1 / -1' }}>Mostrando 150. Escribe para acotar la búsqueda.</p>}
                </div>
              </div>
            </div>
          )
        })(),
        document.body
      )}

      {intFormOpen && createPortal(
        <div className="admin-sheet-overlay" onClick={() => setIntFormOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="free-note-modal-header">
              <h4>{intForm.id ? '✏️ Editar intercambio' : '🔄 Nuevo intercambio'}</h4>
              <button type="button" className="modal-close-btn" onClick={() => setIntFormOpen(false)}>✕</button>
            </div>
            <datalist id="int-plantas">{plants.map(pl => <option key={pl.id} value={pl.name} />)}</datalist>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
              {(() => {
                const conocidos = [...new Set([
                  ...lotes.map(l => l.proveedor),
                  ...plants.map(p => p.proveedor),
                  ...intercambios.map(i => i.contacto),
                  ...ventaLotes.map(l => l.cliente),
                ].map(n => String(n || '').trim()).filter(Boolean))]
                const escritoC = intForm.contacto.trim()
                const sugC = intFocus === 'contacto'
                  ? conocidos.filter(n => normalizarBusqueda(n) !== normalizarBusqueda(escritoC) && (!escritoC || coincideBusqueda(n, escritoC))).sort((a, b) => a.localeCompare(b)).slice(0, 30)
                  : []
                return (
                  <div style={{ flex: '1 1 180px', minWidth: 0, position: 'relative' }}>
                    <input placeholder="Persona o contacto" value={intForm.contacto}
                      onChange={e => setIntForm(f => ({ ...f, contacto: e.target.value }))}
                      onFocus={() => setIntFocus('contacto')}
                      onBlur={() => setTimeout(() => setIntFocus(f => (f === 'contacto' ? null : f)), 200)}
                      style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }} />
                    {sugC.length > 0 && (
                      <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 5, background: '#fff', border: '1px solid #d8cfb8', borderRadius: 10, overflowY: 'auto', maxHeight: 220, boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }}>
                        {sugC.map(n => (
                          <button key={n} type="button"
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => { setIntForm(f => ({ ...f, contacto: n })); setIntFocus(null) }}
                            style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', border: 'none', borderBottom: '1px solid #f0eadb', borderRadius: 0, boxShadow: 'none', padding: '8px 10px', minHeight: 0, color: '#3b3b32', cursor: 'pointer', fontSize: 14 }}>
                            🚚 {n}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}
              <input type="date" value={intForm.fecha} onChange={e => setIntForm(f => ({ ...f, fecha: e.target.value }))} style={{ flex: '0 1 150px', boxSizing: 'border-box' }} />
            </div>
            <input placeholder="Nota (opcional)" value={intForm.nota} onChange={e => setIntForm(f => ({ ...f, nota: e.target.value }))} style={{ width: '100%', boxSizing: 'border-box', marginBottom: 6 }} />

            <p style={{ margin: '12px 2px 6px', fontSize: 13, fontWeight: 700, color: '#5B4636' }}>📤 Lo que entregué <span style={{ fontWeight: 400, color: '#7a7060' }}>(sale del stock)</span></p>
            {intForm.entregados.map((r, idx) => lineaForm('entregados', r, idx))}
            <button type="button" onClick={() => setIntForm(f => ({ ...f, entregados: [...f.entregados, { name: '', qty: 1 }] }))} style={{ padding: '6px 12px', fontSize: 13, minHeight: 0 }}>➕ Agregar planta</button>

            <p style={{ margin: '16px 2px 6px', fontSize: 13, fontWeight: 700, color: '#5B4636' }}>📥 Lo que recibí <span style={{ fontWeight: 400, color: '#7a7060' }}>(entra en cuarentena)</span></p>
            {intForm.recibidos.map((r, idx) => lineaForm('recibidos', r, idx))}
            <button type="button" onClick={() => setIntForm(f => ({ ...f, recibidos: [...f.recibidos, { name: '', qty: 1 }] }))} style={{ padding: '6px 12px', fontSize: 13, minHeight: 0 }}>➕ Agregar planta</button>

            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => setIntFormOpen(false)}>Cancelar</button>
              <button type="button" className="save-note-btn-inline" disabled={intSaving} onClick={guardarIntercambio} style={{ flex: 1 }}>{intSaving ? 'Guardando…' : (intForm.id ? '💾 Guardar cambios' : '💾 Guardar intercambio')}</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
