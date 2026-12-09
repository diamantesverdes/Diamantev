// Quita tildes para que buscar "tulipan" encuentre "Tulipán" y viceversa.
function formatBlockDate(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('es-EC', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  } catch { return '' }
}

const money = n => `$${(Number(n) || 0).toFixed(2)}`

export { formatBlockDate, money }
