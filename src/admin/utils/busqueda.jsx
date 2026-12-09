// Además del nombre, un lote de semillas también "contiene" la palabra semilla/semillas,
// aunque su nombre (ej. "Mix Tigridias") no la tenga escrita.
function textoBuscableItem(item) {
  return item.name + (item.codigo ? ' ' + item.codigo : '') + (item.isSeed ? ' semilla semillas' : '')
}

function normalizarBusqueda(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

// Coincide si TODAS las palabras buscadas aparecen en el texto, en cualquier orden:
// "clown oncidium" encuentra "Oncidium Clown". Sin palabras (búsqueda vacía) coincide con todo.
function coincideBusqueda(texto, consulta) {
  const t = normalizarBusqueda(texto)
  return normalizarBusqueda(consulta).split(/\s+/).filter(Boolean).every(w => t.includes(w))
}

// Muestra solo el trozo de la nota donde aparece lo buscado (con la palabra resaltada), no la nota completa.
function recorteResaltado(texto, term) {
  const t = String(texto || '')
  const q = String(term || '').toLowerCase()
  const i = q ? t.toLowerCase().indexOf(q) : -1
  if (i < 0) return t.length > 200 ? t.slice(0, 200) + '…' : t
  const ini = Math.max(0, i - 70)
  const fin = Math.min(t.length, i + q.length + 110)
  return (
    <>
      {ini > 0 ? '…' : ''}{t.slice(ini, i)}
      <mark style={{ background: '#f6e27a', color: 'inherit', borderRadius: 3, padding: '0 2px' }}>{t.slice(i, i + q.length)}</mark>
      {t.slice(i + q.length, fin)}{fin < t.length ? '…' : ''}
    </>
  )
}

export { textoBuscableItem, normalizarBusqueda, coincideBusqueda, recorteResaltado }
