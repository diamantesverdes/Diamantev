// Última selección de las pestañas Tienda, Fotos y Carrusel (la de Etiquetas se guarda aparte, junto a sus cantidades)
const SELECCIONES_KEY = 'diamantev_selecciones'

function readSelecciones() {
  try {
    const v = JSON.parse(localStorage.getItem(SELECCIONES_KEY) || 'null') || {}
    return { tienda: v.tienda || [], fotos: v.fotos || [], carrusel: v.carrusel || [] }
  } catch (e) { return { tienda: [], fotos: [], carrusel: [] } }
}

export { SELECCIONES_KEY, readSelecciones }
