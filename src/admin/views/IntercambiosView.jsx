import { useState } from 'react'
import { createPortal } from 'react-dom'
import { INT_ESTADOS, INT_SQL, folioInt } from '../utils/intercambios'
import { coincideBusqueda, normalizarBusqueda } from '../utils/busqueda'
import { compararPlantasNumeradas, siguienteNumeroPlanta } from '../utils/plantas'

// Los intercambios que ya existían quedan con el visto puesto (ya se hicieron); los nuevos empiezan sin visto.
const SQL_CONF = 'ALTER TABLE intercambio_items ADD COLUMN IF NOT EXISTS confirmado boolean NOT NULL DEFAULT true;'
const SQL_SEM = 'ALTER TABLE intercambio_items ALTER COLUMN plant_id DROP NOT NULL;\nALTER TABLE intercambio_items ADD COLUMN IF NOT EXISTS seed_batch_id text;'
const SQL_TIPO = "ALTER TABLE intercambio_items ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'planta';"
// Tipo de lo que se entrega o recibe: solo se muestra el icono
// Semillas: siempre son varias, así que se dibuja un puñado de semillitas (toma el color del texto)
const SemillasIcono = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" style={{ verticalAlign: '-0.15em', display: 'inline-block' }}>
    {[[6, 6, -30], [12, 4.5, 10], [18, 7, 40], [4.5, 13, 60], [10.5, 11.5, -20], [16.5, 13.5, 25], [8, 19, -50], [14, 19.5, 15], [20, 19, -35]].map(([cx, cy, rot], i) => (
      <ellipse key={i} cx={cx} cy={cy} rx="1.7" ry="2.7" transform={`rotate(${rot} ${cx} ${cy})`} />
    ))}
  </svg>
)
const TIPOS = [['planta', '🪴', 'Planta'], ['esqueje', '✂️', 'Esqueje'], ['bulbo', '🧅', 'Bulbo'], ['semilla', <SemillasIcono key="s" />, 'Semilla']]
const iconoTipo = t => (TIPOS.find(x => x[0] === t) || TIPOS[0])[1]

export default function IntercambiosView(props) {
  const [tipoPicker, setTipoPicker] = useState(null) // { lado, idx }: fila cuyo tipo se está escogiendo
  const {
    abrirEditarIntercambio, abrirNuevoIntercambio, cambiarEstadoIntercambio, eliminarItemIntercambio, intConfOk, intTipoOk, marcarItemIntercambio,
    categories, crearCategoriaParaIntercambio, eliminarIntercambio, guardarIntercambio, intEstadoFilter, intFocus, intForm, intFormOpen,
    intPicker, intSaving, intSearch, intercambioItems, intercambios, intercambiosOk, lotes,
    openCards, plants, resolverPlantaFila, setIntEstadoFilter, setIntFocus, setIntForm,
    setIntFormOpen, setIntPicker, setIntSearch, toggleCard, ventaLotes,
    intSemOk, resolverLoteFila, seedBatchesAsItems,
  } = props

  const semItems = intSemOk && typeof seedBatchesAsItems === 'function' ? seedBatchesAsItems() : []
  const esSem = r => intSemOk && intTipoOk && r.tipo === 'semilla'
  // En modo semilla se ofrecen los lotes de semillas y también las plantas que son semillas ("... semillas" en el nombre o en su categoría)
  const candidatosSemilla = () => [
    ...semItems,
    ...plants.filter(x => {
      const cat = categories.find(c => String(c.id) === String(x.category_id))
      return normalizarBusqueda(x.name).includes('semilla') || (cat && normalizarBusqueda(cat.name).includes('semilla'))
    }),
  ]
  const sqlPendiente = [!intConfOk ? SQL_CONF : '', !intTipoOk ? SQL_TIPO : '', !intSemOk ? SQL_SEM : ''].filter(Boolean).join('\n')
  const term = normalizarBusqueda(intSearch.trim())
  const itemsDe = i => intercambioItems.filter(x => x.intercambio_id === i.id)
  const cuenta = e => intercambioItems.filter(x => x.direccion === 'recibido' && x.estado === e).length
  const fechaDe = i => (i.fecha ? new Date(`${i.fecha}T12:00:00`).toLocaleDateString() : '')
  const filtrados = intercambios.filter(i => {
    const its = itemsDe(i)
    if (intEstadoFilter !== 'all' && !its.some(x => x.direccion === 'recibido' && x.estado === intEstadoFilter)) return false
    if (!term) return true
    return [folioInt(i), i.contacto, i.nota, ...its.map(x => { const q = plants.find(w => String(w.id) === String(x.plant_id)); return q ? q.name : x.plant_name })].some(t => normalizarBusqueda(t).includes(term))
  })
  const chip = (key, texto) => (
    <button key={key} type="button" onClick={() => setIntEstadoFilter(key)}
      style={{ padding: '6px 12px', fontSize: 13, minHeight: 0, lineHeight: 1.2, borderRadius: 16, boxShadow: 'none', whiteSpace: 'nowrap', fontWeight: intEstadoFilter === key ? 700 : 500, background: intEstadoFilter === key ? '#E8F1E0' : '#fff', border: `2px solid ${intEstadoFilter === key ? '#4a5d3a' : '#d8cfb8'}`, color: '#5B4636' }}>
      {texto}
    </button>
  )
  // Títulos de las columnas del formulario (foto · nombre · cantidad · visto · quitar)
  const encabezadoForm = texto => (
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, fontSize: 11, color: '#7a7060', margin: '0 0 2px' }}>
      <span style={{ marginRight: 'auto' }}>Foto y nombre</span>
      <span style={{ width: 62, textAlign: 'center' }}>Cant.</span>
      {intConfOk && <span style={{ width: 24, textAlign: 'center' }}>{texto}</span>}
      <span style={{ width: 28 }} />
    </div>
  )
  // Días desde una fecha, en palabras; y si pasaron 3 meses
  const diasDesde = f => (f ? Math.max(0, Math.floor((Date.now() - new Date(f).getTime()) / 86400000)) : null)
  const textoDias = d => (d === null ? '' : d === 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`)
  const pasaron3Meses = f => { if (!f) return false; const lim = new Date(f); lim.setMonth(lim.getMonth() + 3); return Date.now() >= lim.getTime() }
  const enAlerta = x => !x.seed_batch_id && x.direccion === 'recibido' && (x.estado || 'cuarentena') === 'cuarentena' && pasaron3Meses(x.estado_fecha)

  // Columnas de la tabla: [foto + nombre debajo] [estado] [cantidad] [visto] [quitar]
  const COL_FOTO = 72
  const encabezadoTabla = (texto, conEstado) => (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, fontSize: 11, color: '#7a7060', paddingBottom: 2, borderBottom: '1px solid #d8cfb8' }}>
      <span style={conEstado ? { width: COL_FOTO, textAlign: 'left', flexShrink: 0 } : { flex: 1, textAlign: 'left' }}>Planta</span>
      {conEstado && <span style={{ flex: 1, minWidth: 0 }}>Estado</span>}
      <span style={{ width: 26, textAlign: 'center', flexShrink: 0 }}>Cant.</span>
      {intConfOk && <span style={{ width: 42, textAlign: 'center', fontWeight: 700, flexShrink: 0 }}>{texto}</span>}
      <span style={{ width: 24, flexShrink: 0 }} />
    </div>
  )

  // Una fila de la tabla de un intercambio guardado
  const filaTabla = x => {
    const esLote = !!x.seed_batch_id
    const pl = esLote
      ? (semItems.find(q => String(q.seedBatchId) === String(x.seed_batch_id)) || { name: x.plant_name, image_url: null })
      : plants.find(q => String(q.id) === String(x.plant_id))
    const est = INT_ESTADOS[x.estado] || INT_ESTADOS.cuarentena
    const esRec = x.direccion === 'recibido'
    const dias = esRec && !esLote ? diasDesde(x.estado_fecha) : null
    const alerta = enAlerta(x)
    return (
      <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 0', borderBottom: '1px solid #eee' }}>
        <div style={esRec ? { width: COL_FOTO, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3 } : { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {pl && pl.image_url
            ? <img src={pl.image_url} alt="" loading="lazy" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid #ddd' }} />
            : <div style={{ width: 52, height: 52, borderRadius: 8, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#bbb' }}>🌱</div>}
          <span style={{ lineHeight: 1.15, textAlign: 'left', overflowWrap: 'anywhere', maxWidth: '100%', fontSize: esRec ? 12 : 14 }}>{intTipoOk && <>{iconoTipo(x.tipo)}{' '}</>}{pl ? pl.name : x.plant_name}</span>
        </div>
        {esRec && esLote && (
          <div style={{ flex: 1, minWidth: 0 }}><small style={{ color: '#7a7060', fontSize: 11 }}>Se sumó al lote de semillas</small></div>
        )}
        {esRec && !esLote && (
          <div style={{ flex: 1, minWidth: 0 }}>
            <select value={x.estado || 'cuarentena'} onChange={e => cambiarEstadoIntercambio(x, e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', background: est.bg, color: est.color, fontWeight: 700, fontSize: 10.5, border: `1px solid ${est.color}`, borderRadius: 8, padding: '6px 4px', appearance: 'none', WebkitAppearance: 'none', textOverflow: 'clip' }}>
              {Object.entries(INT_ESTADOS).map(([k, val]) => <option key={k} value={k}>{val.icon} {val.corto}</option>)}
            </select>
            {dias !== null && <small style={{ display: 'block', marginTop: 2, color: '#7a7060', fontSize: 11 }}>{textoDias(dias)}</small>}
            {alerta && <small style={{ display: 'block', color: '#b03434', fontWeight: 700, fontSize: 11 }}>⚠️ 3 meses en cuarentena</small>}
          </div>
        )}
        <span style={{ width: 26, textAlign: 'center', flexShrink: 0 }}>×{x.quantity}</span>
        {intConfOk && (
          <span style={{ width: 42, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
            <input type="checkbox" checked={x.confirmado !== false} onChange={e => marcarItemIntercambio(x, e.target.checked)}
              aria-label={esRec ? 'Ya recibida' : 'Ya entregada'} title={esRec ? 'Ya la recibí' : 'Ya la entregué'} style={{ width: 24, height: 24, accentColor: '#4a5d3a' }} />
          </span>
        )}
        <button type="button" aria-label="Quitar planta del intercambio" onClick={() => eliminarItemIntercambio(x)}
          style={{ width: 24, border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer', flexShrink: 0 }}>✕</button>
      </div>
    )
  }
  const lineaForm = (lado, r, idx) => {
    const modoSem = esSem(r)
    const lote0 = modoSem ? resolverLoteFila(r) : null
    const plantaCoincide = resolverPlantaFila(r)
    const sem = modoSem && (!!lote0 || !plantaCoincide) // sin lote pero con una planta del mismo nombre, va como planta
    const lote = sem ? lote0 : null
    const loteItem = lote ? (semItems.find(q => String(q.seedBatchId) === String(lote.id)) || { name: r.name, image_url: null, stock: lote.stock }) : null
    const pl = sem ? loteItem : plantaCoincide
    const setRow = patch => setIntForm(f => ({ ...f, [lado]: f[lado].map((x, j) => (j === idx ? { ...x, ...patch } : x)) }))
    let pista = ''
    let colorPista = '#7a7060'
    if (r.name.trim()) {
      if (lado === 'entregados') {
        if (!pl) { pista = modoSem ? '⚠️ No existe en tus semillas ni en tu galería' : '⚠️ No existe en tu galería'; colorPista = '#b03434' }
        else {
          // al editar, lo que esta misma línea ya entregó cuenta como disponible
          const mismo = sem ? (r.itemId && String(r.origBatchId) === String(lote.id)) : (r.itemId && r.origPlantId === String(pl.id))
          const disp = (Number(pl.stock) || 0) + (mismo ? (Number(r.origQty) || 0) : 0)
          if (disp < (Number(r.qty) || 0)) { pista = `⚠️ Solo tienes ${disp} disponible${disp === 1 ? '' : 's'}`; colorPista = '#b03434' }
          else {
            const cant = Number(r.qty) || 0
            const orig = mismo ? (Number(r.origQty) || 0) : 0
            if (orig) {
              // intercambio ya guardado: el stock mostrado ya tiene descontado lo entregado aquí
              pista = `Te quedan ${pl.stock || 0} (ya descontaste ${orig} aquí)${cant !== orig ? ` → con ${cant} quedarían ${disp - cant}` : ''}`
            } else {
              pista = `Stock ${pl.stock || 0} − ${cant} entregada${cant === 1 ? '' : 's'} = ${(Number(pl.stock) || 0) - cant}`
            }
          }
        }
      } else if (sem) pista = pl ? `Ya existe este lote (stock ${pl.stock || 0}). Lo recibido se suma a su stock.` : `🌰 Lote nuevo de semillas: se crea con ${Number(r.qty) || 0}.${r.file ? ' Con foto ✓' : ' Toca "🖼️ Foto" si quieres ponerle foto.'}`
      else pista = pl ? `Ya existe (stock ${pl.stock || 0}). Lo recibido no se suma hasta que quede Establecida.` : `🌱 Planta nueva: se crea oculta y sin stock.${r.file ? ' Con foto ✓' : ' Toca "🖼️ Foto" para subirla desde tu celular.'}`
    }
    const clave = `${lado}-${idx}`
    const escrito = r.name.trim()
    const sugerencias = (intFocus === clave && escrito && !(pl && normalizarBusqueda(pl.name) === normalizarBusqueda(escrito)))
      ? (modoSem ? candidatosSemilla().filter(x => coincideBusqueda(x.name, escrito)).slice(0, 40) : plants.filter(x => coincideBusqueda(x.name, escrito)).sort(compararPlantasNumeradas).slice(0, 40))
      : []
    const miniatura = (pl2, size) => (pl2 && pl2.image_url
      ? <img src={pl2.image_url} alt="" loading="lazy" style={{ width: size, height: size, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} />
      : <div style={{ width: size, height: size, borderRadius: 8, flexShrink: 0, border: '1px dashed #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.45, color: '#bbb' }}>🌱</div>)
    return (
      <div key={idx} style={{ position: 'relative', display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        {pl ? miniatura(pl, 36) : (r.file ? <img src={URL.createObjectURL(r.file)} alt="" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 8, flexShrink: 0, border: '1px solid #ddd' }} /> : null)}
        <input placeholder={modoSem ? (lado === 'entregados' ? 'Semillas que entregas' : 'Semillas que recibes') : (lado === 'entregados' ? 'Planta que entregas' : 'Planta que recibes')} value={r.name}
          onChange={e => setRow({ name: e.target.value })}
          onFocus={() => setIntFocus(clave)}
          onBlur={() => setTimeout(() => setIntFocus(f => (f === clave ? null : f)), 200)}
          style={{ flex: '1 1 70px', minWidth: 0, boxSizing: 'border-box' }} />
        <button type="button" aria-label={modoSem ? 'Elegir entre mis semillas' : 'Elegir entre mis plantas'} title={modoSem ? 'Elegir entre mis semillas' : 'Elegir entre mis plantas'}
          onClick={() => setIntPicker({ lado, idx, term: '' })}
          style={{ width: 32, height: 36, minHeight: 0, padding: 0, fontSize: 18, borderRadius: 10, boxShadow: 'none', cursor: 'pointer' }}>📋</button>
        {intTipoOk && (
          <button type="button" aria-label="Tipo" title={`Tipo: ${r.tipo || 'planta'} (toca para escoger)`} onClick={() => setTipoPicker({ lado, idx })}
            style={{ width: 32, height: 36, minHeight: 0, padding: 0, fontSize: 18, borderRadius: 10, boxShadow: 'none', cursor: 'pointer' }}>{iconoTipo(r.tipo || 'planta')}</button>
        )}
        {lado === 'recibidos' && !pl && (
          <label title="Subir foto desde tu celular" style={{ height: 36, padding: '0 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 13, fontWeight: 700, borderRadius: 10, border: '2px solid #aaa', cursor: 'pointer', background: '#fff', boxSizing: 'border-box' }}>
            🖼️ Foto
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { setRow({ file: e.target.files[0] || null }); e.target.value = '' }} />
          </label>
        )}
        <input type="number" inputMode="numeric" min="1" value={r.qty} onChange={e => setRow({ qty: e.target.value })} style={{ width: 46, boxSizing: 'border-box' }} aria-label="Cantidad" />
        {intConfOk && (
          <input type="checkbox" checked={!!r.ok} onChange={e => setRow({ ok: e.target.checked })} aria-label={lado === 'entregados' ? 'Ya entregada' : 'Ya recibida'}
            title={lado === 'entregados' ? 'Marca cuando ya la entregaste' : 'Marca cuando ya la recibiste'} style={{ width: 22, height: 22, flexShrink: 0, accentColor: '#4a5d3a' }} />
        )}
        <button type="button" aria-label="Quitar fila" onClick={() => setIntForm(f => ({ ...f, [lado]: f[lado].filter((_, j) => j !== idx) }))}
          style={{ width: 22, border: 'none', background: 'none', boxShadow: 'none', padding: 0, minHeight: 0, fontSize: 16, color: '#b03434', cursor: 'pointer' }}>✕</button>
        {sugerencias.length > 0 && (
          <div style={{ flex: '1 0 100%', background: '#fff', border: '1px solid #d8cfb8', borderRadius: 10, overflowY: 'auto', maxHeight: 280, boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }}>
            {sugerencias.map(x => (
              <button key={x.id} type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => { setRow({ name: x.name }); setIntFocus(null) }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', background: '#fff', border: 'none', borderBottom: '1px solid #f0eadb', borderRadius: 0, boxShadow: 'none', padding: '6px 8px', minHeight: 0, color: '#3b3b32', cursor: 'pointer' }}>
                {miniatura(x, 44)}
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.2 }}>{x.name}</span>
                  <small style={{ color: '#7a7060' }}>Stock {x.stock || 0}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        {pista && <small style={{ flex: '1 0 100%', color: colorPista }}>{pista}</small>}
        {lado === 'recibidos' && !pl && r.name.trim() && (
          <div style={{ flex: '1 0 100%', display: 'flex', gap: 6, alignItems: 'center' }}>
            <select value={r.category_id || ''} onChange={e => setRow({ category_id: e.target.value })} aria-label="Categoría de la planta nueva"
              style={{ flex: '1 1 0', minWidth: 0, boxSizing: 'border-box', padding: '8px', borderRadius: 6 }}>
              <option value="">Categoría (opcional)</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.emoji ? `${c.emoji} ` : ''}{c.name}</option>)}
            </select>
            <button type="button" onClick={() => crearCategoriaParaIntercambio(lado, idx)}
              style={{ flexShrink: 0, padding: '8px 10px', fontSize: 13, minHeight: 0, borderRadius: 6, cursor: 'pointer' }}>➕ Nueva</button>
          </div>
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
      {intercambiosOk && (!intConfOk || !intTipoOk || !intSemOk) && (
        <div style={{ background: '#fff8e1', border: '1px solid #e0c97a', borderRadius: 10, padding: 10, marginBottom: 8, fontSize: 13 }}>
          Para usar la casilla de visto, el tipo y las semillas, pega esto una sola vez en Supabase → SQL Editor y toca Run:
          <pre style={{ fontSize: 11, whiteSpace: 'pre-wrap', background: '#fff', padding: 6, borderRadius: 8, border: '1px solid #eee', margin: '6px 0' }}>{sqlPendiente}</pre>
          <button type="button" onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(sqlPendiente).then(() => alert('SQL copiado.')) }}>📋 Copiar SQL</button>
        </div>
      )}
      {intercambiosOk && (
        <>
          <button type="button" className="save-note-btn-inline" onClick={abrirNuevoIntercambio} style={{ marginBottom: 8 }}>➕ Nuevo intercambio</button>
          <input className="order-search" placeholder="🔍 Folio, persona o planta…" value={intSearch} onChange={e => setIntSearch(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', marginBottom: 8 }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {chip('all', 'Todos')}
            {chip('cuarentena', `🌱 En cuarentena (${cuenta('cuarentena')})`)}
            {chip('establecida', `✅ Establecidas (${cuenta('establecida')})`)}
            {chip('baja', `🥀 Bajas (${cuenta('baja')})`)}
          </div>
          {filtrados.length === 0 && <p className="status-msg">{intercambios.length === 0 ? 'Todavía no hay intercambios. Toca "Nuevo intercambio".' : 'No se encontraron intercambios.'}</p>}
          {filtrados.map(i => {
            const its = itemsDe(i)
            const ent = its.filter(x => x.direccion === 'entregado')
            const rec = its.filter(x => x.direccion === 'recibido')
            const key = `int-${i.id}`
            const abierto = openCards.has(key)
            const resumen = Object.keys(INT_ESTADOS).map(e => ({ e, n: rec.filter(x => (x.estado || 'cuarentena') === e).length })).filter(x => x.n > 0).map(x => `${INT_ESTADOS[x.e].icon} ${x.n}`).join(' ')
            return (
              <div key={i.id} className="admin-item lote-group collapsible-card" data-open={abierto ? 'true' : 'false'}
                style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box', background: '#FBF7EC', marginBottom: 8 }}>
                <div className="admin-item-info" style={{ width: '100%' }}>
                  <div className="card-title-row" onClick={() => toggleCard(key)} style={{ cursor: 'pointer' }}>
                    <strong>{abierto ? '▾' : '▸'} 🔄 {folioInt(i)} — {i.contacto || 'Sin nombre'}</strong>
                    <div style={{ fontSize: 12, color: '#7a7060' }}>{fechaDe(i)} · {ent.length} entregada{ent.length === 1 ? '' : 's'} · {rec.length} recibida{rec.length === 1 ? '' : 's'}{resumen ? ` · ${resumen}` : ''}{rec.some(enAlerta) ? ' · ⚠️ 3 meses en cuarentena' : ''}</div>
                  </div>
                  {i.nota && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#5a5040' }}>📝 {i.nota}</p>}
                  <p className="attr-label" style={{ margin: '12px 0 4px' }}>📤 Lo que entregué</p>
                  {ent.length === 0 ? <small style={{ color: '#7a7060' }}>— nada —</small> : <>{encabezadoTabla('Entregado', false)}{ent.map(x => filaTabla(x))}</>}
                  <p className="attr-label" style={{ margin: '12px 0 4px' }}>📥 Lo que recibí</p>
                  {rec.length === 0 ? <small style={{ color: '#7a7060' }}>— nada —</small> : <>{encabezadoTabla('Recibido', true)}{rec.map(x => filaTabla(x))}</>}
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

      {tipoPicker && createPortal(
        <div onClick={() => setTipoPicker(null)} style={{ position: 'fixed', inset: 0, zIndex: 10001, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#fbf3e6', borderRadius: 14, padding: 14, width: '100%', maxWidth: 280, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ color: '#4a3a2a' }}>¿Qué es?</strong>
            {TIPOS.map(([k, icono, nombre]) => {
              const actual = ((intForm[tipoPicker.lado] || [])[tipoPicker.idx] || {}).tipo || 'planta'
              return (
                <button key={k} type="button"
                  onClick={() => { setIntForm(f => ({ ...f, [tipoPicker.lado]: f[tipoPicker.lado].map((q, j) => (j === tipoPicker.idx ? { ...q, tipo: k } : q)) })); setTipoPicker(null) }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-start', fontSize: 16, padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontWeight: actual === k ? 800 : 500, border: `2px solid ${actual === k ? '#4a5d3a' : '#d8cfb8'}` }}>
                  <span style={{ fontSize: 24 }}>{icono}</span> {nombre}
                </button>
              )
            })}
          </div>
        </div>,
        document.body
      )}

      {intPicker && createPortal(
        (() => {
          const filaPick = (intForm[intPicker.lado] || [])[intPicker.idx]
          const pickSem = !!filaPick && esSem(filaPick)
          const lista = (pickSem ? candidatosSemilla() : plants)
            .filter(x => coincideBusqueda(x.name, intPicker.term))
            .sort(pickSem ? (a, b) => String(a.name).localeCompare(String(b.name)) : compararPlantasNumeradas)
          const elegir = x => {
            const { lado, idx } = intPicker
            setIntForm(f => ({ ...f, [lado]: f[lado].map((q, j) => (j === idx ? { ...q, name: x.name } : q)) }))
            setIntPicker(null)
          }
          return (
            <div className="admin-sheet-overlay" onClick={() => setIntPicker(null)}
              style={{ position: 'fixed', inset: 0, zIndex: 3100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 520, width: '100%', height: '88vh', display: 'flex', flexDirection: 'column' }}>
                <div className="free-note-modal-header">
                  <h4>{pickSem ? '🌰 Mis semillas' : '📋 Mis plantas'} ({lista.length})</h4>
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
                      <small style={{ color: '#7a7060' }}>Stock {x.stock || 0}</small>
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
            {encabezadoForm('Entregada')}
            {intForm.entregados.map((r, idx) => lineaForm('entregados', r, idx))}
            <button type="button" onClick={() => setIntForm(f => ({ ...f, entregados: [...f.entregados, { name: '', qty: 1, ok: false }] }))} style={{ padding: '6px 12px', fontSize: 13, minHeight: 0 }}>➕ Agregar planta</button>

            <p style={{ margin: '16px 2px 6px', fontSize: 13, fontWeight: 700, color: '#5B4636' }}>📥 Lo que recibí <span style={{ fontWeight: 400, color: '#7a7060' }}>(entra en cuarentena)</span></p>
            {encabezadoForm('Recibida')}
            {intForm.recibidos.map((r, idx) => lineaForm('recibidos', r, idx))}
            <button type="button" onClick={() => setIntForm(f => ({ ...f, recibidos: [...f.recibidos, { name: '', qty: 1, ok: false }] }))} style={{ padding: '6px 12px', fontSize: 13, minHeight: 0 }}>➕ Agregar planta</button>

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
