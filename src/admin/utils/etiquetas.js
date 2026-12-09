// Color de cada botón de acción (Etiquetas, Tienda, Fotos, Carrusel)
const modeColors = { etiquetas: '#d9363e', tienda: '#f08a24', fotos: '#2f7fd0', carrusel: '#8b4fc2' }

// ---------- Borrador de etiquetas: plantas y cantidades guardadas para revisarlas antes de construir el PDF ----------
const LABELS_DRAFT_KEY = 'diamantev_labels_draft'

function readLabelsDraft() {
  try {
    const v = JSON.parse(localStorage.getItem(LABELS_DRAFT_KEY) || 'null')
    return v && Array.isArray(v.ids) && v.ids.length ? v : null
  } catch (e) { return null }
}

// ---------- Último PDF de etiquetas: se guarda en este navegador hasta que se marque como impreso ----------
function openLabelsDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('diamantev-etiquetas', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('pdf')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function labelsDbRun(mode, fn) {
  const db = await openLabelsDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pdf', mode)
    const req = fn(tx.objectStore('pdf'))
    tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined) }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

const saveLastLabelsPDF = (blob, meta) => labelsDbRun('readwrite', st => st.put({ blob, ...meta }, 'last'))

const loadLastLabelsPDF = () => labelsDbRun('readonly', st => st.get('last'))

const clearLastLabelsPDF = () => labelsDbRun('readwrite', st => st.delete('last'))

// Etiquetas: en vez de un solo estado, cada planta lleva dos contadores.
// "Impresas" = cuántas copias de su etiqueta salieron de la imprenta en total.
// "Colocadas" = cuántas de esas ya están puestas en el jardín.
// La resta (impresas - colocadas) es el "stock" de etiquetas sin pegar todavía.
function labelStatusOf(p) {
  const printed = (Number(p.label_printed_count) || 0) + (Number(p.label_name_printed_count) || 0)
  const placed = (Number(p.label_placed_count) || 0) + (Number(p.label_name_placed_count) || 0)
  if (printed === 0) return 'disponible' // nunca se generó
  if (placed < printed) return 'sobrante' // tiene de sobra sin pegar
  return 'colocada' // todo lo impreso ya está colocado
}

export { modeColors, LABELS_DRAFT_KEY, readLabelsDraft, openLabelsDB, labelsDbRun, saveLastLabelsPDF, loadLastLabelsPDF, clearLastLabelsPDF, labelStatusOf }
