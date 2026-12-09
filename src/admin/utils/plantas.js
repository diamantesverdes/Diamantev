import { normalizarBusqueda } from './busqueda'

// Nombres que en realidad son un código (ej. "6d6430d1 4ac0 40...", de fotos cargadas en masa): se ordenan al final.
// Nombre "de código": el que quedó con el nombre del archivo de la foto (1000348625, IMG_1234, PXL_2026..., códigos tipo uuid).
// Detecta el código aunque tenga delante la categoría ("Amarillis 1000348625").
const esNombreCodigo = n => {
  const t = String(n || '').trim()
  if (/^[0-9a-f]{8}[\s_-]?[0-9a-f]{4}/i.test(t)) return true
  return t.split(/[\s]+/).some(w => /^(?:(?:IMG|PXL|DSC|DSCN|WP|MVIMG|PHOTO|FOTO|IMAGE)[_-]?)?[0-9a-f_-]{8,}$/i.test(w) && (w.match(/\d/g) || []).length >= 4)
}

function siguienteNumeroPlanta(texto, plantas) {
  const t = String(texto || '').trim().replace(/\s+\d+$/, '').trim()
  if (t.length < 3) return null
  const base = normalizarBusqueda(t)
  let max = 0, ultimo = null
  plantas.forEach(p => {
    const n = String(p.name || '').trim()
    const m = n.match(/^(.*\S)\s+(\d+)$/)
    if (!m) return
    const pref = normalizarBusqueda(m[1])
    if (pref === base || pref.endsWith(' ' + base)) {
      const num = Number(m[2])
      if (num >= max) { max = num; ultimo = n }
    }
  })
  if (!ultimo) return null
  const prefijoReal = ultimo.replace(/\s+\d+$/, '')
  return { ultimo, siguiente: `${prefijoReal} ${max + 1}` }
}

const naturalCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

// Orden para listas de elegir planta: alfabético, pero las numeradas ("Epidendrum 24, 23, 22…") de mayor a menor.
function compararPlantasNumeradas(a, b) {
  const parse = n => { const m = String(n || '').trim().match(/^(.*\S)\s+(\d+)$/); return m ? { base: m[1], num: Number(m[2]) } : { base: String(n || '').trim(), num: -1 } }
  const x = parse(a.name), y = parse(b.name)
  const c = new Intl.Collator('es', { sensitivity: 'base' }).compare(x.base, y.base)
  return c !== 0 ? c : y.num - x.num
}

// ---------- Vincular compras con plantas que ya existen (evita duplicarlas) ----------
// Compara nombres sin tildes, mayúsculas, comillas ni signos: "Iris 'Black Gamecock'" = "iris black gamecock".
function normalizarNombrePlanta(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['"`´‘’“”]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Devuelve { exacta, parecidas }: exacta = la misma planta (mismo nombre normalizado);
// parecidas = hasta 3 candidatas para que tú decidas si es la misma planta o una nueva.
function buscarPlantaParecida(nombre, plantas) {
  const lista = plantas || []
  const n = normalizarNombrePlanta(nombre)
  if (!n) return { exacta: null, parecidas: [], fuerte: null }
  const exacta = lista.find(p => normalizarNombrePlanta(p.name) === n) || null
  if (exacta) return { exacta, parecidas: [], fuerte: null }
  const tokens = new Set(n.split(' ').filter(t => t.length > 1 || /\d/.test(t)))
  const puntuadas = lista
    .map(p => {
      const pn = normalizarNombrePlanta(p.name)
      const pt = new Set(pn.split(' ').filter(t => t.length > 1 || /\d/.test(t)))
      const comunes = [...tokens].filter(t => pt.has(t)).length
      let score = comunes / Math.max(tokens.size, pt.size, 1)
      if (pn.length >= 5 && n.length >= 5 && (pn.includes(n) || n.includes(pn))) score = Math.max(score, 0.8)
      return { p, score }
    })
    .filter(x => x.score >= 0.6)
    .sort((a, b) => b.score - a.score)
  const parecidas = puntuadas.slice(0, 3).map(x => x.p)
  // "fuerte": una sola planta con parecido de 80% o más (ej. "Lillum The Statuesque..." vs "The Statuesque...")
  const fuerte = (puntuadas[0] && puntuadas[0].score >= 0.8 && !(puntuadas[1] && puntuadas[1].score >= 0.8)) ? puntuadas[0].p : null
  return { exacta: null, parecidas, fuerte }
}

// Plantas del catálogo que probablemente son la misma que "planta" (nombres casi iguales, 80% o más)
function plantasPosiblementeRepetidas(planta, plantas) {
  const n = normalizarNombrePlanta(planta.name)
  if (!n) return []
  const tokens = new Set(n.split(' ').filter(t => t.length > 1 || /\d/.test(t)))
  return (plantas || [])
    .filter(x => x.id !== planta.id && !x.deleted_at)
    .map(x => {
      const pn = normalizarNombrePlanta(x.name)
      const pt = new Set(pn.split(' ').filter(t => t.length > 1 || /\d/.test(t)))
      const comunes = [...tokens].filter(t => pt.has(t)).length
      let score = comunes / Math.max(tokens.size, pt.size, 1)
      if (pn.length >= 5 && n.length >= 5 && (pn.includes(n) || n.includes(pn))) score = Math.max(score, 0.8)
      return { x, score }
    })
    .filter(r => r.score >= 0.8)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(r => r.x)
}

// Qué le falta a una planta para estar completa. La 🚩 se calcula sola: al completar el dato, desaparece.
function faltaInfo(p) {
  if (!p || p.isSeed) return []
  const falta = []
  if (!p.category_id) falta.push('categoría')
  if (!p.image_url) falta.push('foto')
  if (!(Number(p.price) > 0)) falta.push('precio')
  if (!p.color) falta.push('color')
  return falta
}

export { esNombreCodigo, siguienteNumeroPlanta, naturalCollator, compararPlantasNumeradas, normalizarNombrePlanta, buscarPlantaParecida, plantasPosiblementeRepetidas, faltaInfo }
