import { supabase } from '../../supabaseClient'

function seedBatchDisplayName(sb) {
  if (!sb) return ''
  return `🌰 ${sb.es_noid ? 'NOID' : (sb.nombre || 'Lote de semillas')}`
}

function seedBatchRawName(sb) {
  return sb.es_noid ? 'NOID' : (sb.nombre || 'Lote de semillas')
}

// "En venta" (o estado "catalogado") ahora solo controla si el lote se ve en la Tienda del Cliente.
// Si ya se convirtió en planta (converted_plant_id), NO se muestra como semilla: ya existe como planta viva.
function isSeedBatchForSale(sb) {
  if (sb.converted_plant_id) return false
  return !!sb.en_venta || sb.estado === 'catalogado'
}

// Todo lote ingresado se ve en Galería y Tabla (salvo que ya se haya convertido en planta viva).
// El check "En venta" ya no es requisito aquí: solo decide la visibilidad en Tienda Cliente.
function isSeedBatchVisibleInAdmin(sb) {
  return !sb.converted_plant_id
}

// Las semillas se seleccionan con ids "seed:<id del lote>"; las tablas de plantas no las conocen.
function isSeedId(id) { return String(id).startsWith('seed:') }

// Copia el seguimiento del lote (germinación, replanteo, notas, fotos) a las notas de la planta,
// para seguir anotando ahí hasta que florezca y se venda.
async function traerSeguimientoSemillas(sb, plantId, avisar = true) {
  const bl = Array.isArray(sb.content_blocks) ? sb.content_blocks : []
  const cab = { type: 'text', fromSeedBatch: sb.id, at: new Date().toISOString(), content: `🌰 Seguimiento desde semillas — ${seedBatchRawName(sb)} (${sb.fecha ? new Date(sb.fecha + 'T00:00:00').toLocaleDateString() : 'sin fecha'}${sb.proveedor ? ` · ${sb.proveedor}` : ''}, ${Number(sb.cantidad_semillas) || 0} semillas)` }
  const { error } = await supabase.from('plant_notes').insert({ plant_id: plantId, content_blocks: [cab, ...bl] })
  if (error) { if (avisar) alert('No se pudo copiar el seguimiento: ' + error.message); return false }
  return true
}

export { seedBatchDisplayName, seedBatchRawName, isSeedBatchForSale, isSeedBatchVisibleInAdmin, isSeedId, traerSeguimientoSemillas }
