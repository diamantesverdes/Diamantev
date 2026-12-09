import { dateToInputValue } from './fechas'
import { supabase } from '../../supabaseClient'

async function renumberLotesAfterDelete(table, list, deletedNumero) {
  if (deletedNumero == null) return
  const toShift = list.filter(l => l.numero > deletedNumero).sort((a, b) => a.numero - b.numero)
  for (const l of toShift) {
    await supabase.from(table).update({ numero: l.numero - 1 }).eq('id', l.id)
  }
}

// ¿La planta tiene algo propio que se perdería si la borramos? (otras compras, ventas, notas, crías,
// floraciones, intercambios, fotos extra, video o descripción). Ante cualquier duda: se conserva.
async function plantaTieneHistorial(plantId) {
  const tablas = ['compras', 'decrementos', 'plant_notes', 'plant_pups', 'plant_stock_log', 'floraciones', 'intercambio_items']
  for (const t of tablas) {
    const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true }).eq('plant_id', plantId)
    if (error || (count ?? 0) > 0) return true
  }
  const { data: p } = await supabase.from('plants').select('*').eq('id', plantId).single()
  if (!p) return true
  return !!(p.extra_image_1 || p.extra_image_2 || p.extra_image_3 || p.video_url || String(p.description || '').trim())
}

// Renombra una planta y deja sincronizado el nombre guardado en todas sus compras.
async function syncPlantName(plantId, name) {
  const { error } = await supabase.from('plants').update({ name }).eq('id', plantId)
  if (error) { alert('No se pudo renombrar la planta: ' + error.message); return false }
  await supabase.from('compras').update({ plant_name: name }).eq('plant_id', plantId)
  return true
}

// Aplica un cambio a filas del estado local (se ve al instante, sin recargar nada) y devuelve
// una función para deshacerlo si Supabase falla.
function patchLocal(setter, currentList, ids, patch) {
  const before = currentList.filter(r => ids.includes(r.id))
  setter(prev => prev.map(r => (ids.includes(r.id) ? { ...r, ...patch } : r)))
  return () => setter(prev => prev.map(r => before.find(b => b.id === r.id) || r))
}

// Campos de compra del borrador para la compra elegida. Si la compra pertenece a un lote
// (compra agrupada), N.°, fecha y proveedor son los del lote; si fue registrada a mano, los de la línea.
function invCompraFields(cs, ls, compraId) {
  const c = cs.find(x => String(x.id) === String(compraId))
  if (!c) return { compraId: '', numero: '', fecha: '', proveedor: '' }
  const l = c.lote_id ? ls.find(x => x.id === c.lote_id) : null
  return {
    compraId: c.id,
    numero: l && l.numero != null ? String(l.numero) : '',
    fecha: dateToInputValue(l ? l.created_at : c.created_at),
    proveedor: (l ? l.proveedor : c.proveedor) || c.proveedor || '',
  }
}

// Escribe el motivo en el último cambio de stock de la planta (el que acaba de registrar la base de datos)
async function anotarUltimoMovimiento(plantId, texto) {
  if (!texto) return
  try {
    const { data } = await supabase.from('plant_stock_history').select('id, created_at, motivo').eq('plant_id', plantId).order('created_at', { ascending: false }).limit(1)
    const r = data && data[0]
    if (r && !r.motivo && Math.abs(Date.now() - new Date(r.created_at).getTime()) < 300000) {
      await supabase.from('plant_stock_history').update({ motivo: texto }).eq('id', r.id)
    }
  } catch (e) { /* si el historial aún no existe, no pasa nada */ }
}

export { renumberLotesAfterDelete, plantaTieneHistorial, syncPlantName, patchLocal, invCompraFields, anotarUltimoMovimiento }
