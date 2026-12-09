// Fecha de HOY (o de una fecha dada) en la zona horaria local, no UTC.
// new Date().toISOString() siempre convierte a UTC primero, lo que en Ecuador
// (UTC-5) puede adelantar la fecha un día si es de noche. Esto la corrige.
function localDateISO(d = new Date()) {
  const date = new Date(d)
  const offsetMs = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10)
}

function dateToInputValue(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (isNaN(d)) return ''
  return localDateISO(d)
}

// ---------- Intercambios (trueque) ----------
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export { localDateISO, dateToInputValue, hoyISO }
