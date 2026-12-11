import { loteProration } from './ventas'

const norm = s => String(s || '').trim().toLowerCase()

export const dinero = n => {
  const v = Number(n) || 0
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`
}

// Reparte las ventas, siembras y pérdidas de cada planta entre sus compras,
// empezando siempre por la compra más vieja que aún tenga plantas (es un estimado).
// Devuelve un objeto { [compra.id]: datos } solo para compras cuya planta existe.
export function repartoPorCompra({ compras, lotes, plants, orders, decrementos, ventaLotes, stockLog }) {
  const fechaLote = id => (lotes.find(l => l.id === id) || {}).created_at

  // Total real de cada línea (con el envío y los varios ya repartidos)
  const totalLinea = {}
  lotes.forEach(l => {
    const lineas = compras.filter(c => c.lote_id === l.id)
    if (lineas.length === 0) return
    loteProration(l, lineas).lineas.forEach(x => { totalLinea[x.id] = x._lineTotal })
  })

  const plantDe = c =>
    plants.find(p => p.id === c.plant_id) ||
    plants.find(p => norm(p.name) === norm(c.plant_name)) ||
    null

  const porPlanta = new Map()
  compras.forEach(c => {
    const pl = plantDe(c)
    if (!pl) return
    if (!porPlanta.has(pl.id)) porPlanta.set(pl.id, { plant: pl, lineas: [] })
    porPlanta.get(pl.id).lineas.push(c)
  })

  const resultado = {}
  porPlanta.forEach(({ plant, lineas }) => {
    const orden = [...lineas].sort(
      (a, b) => new Date(fechaLote(a.lote_id) || a.created_at) - new Date(fechaLote(b.lote_id) || b.created_at)
    )
    const slots = orden.map(c => {
      const cant = Number(c.quantity) || 0
      return { c, cant, restante: cant, vendidas: 0, ingresos: 0, sembradas: 0, perdidas: 0 }
    })

    // Todas las salidas de esta planta, en orden de fecha
    const eventos = [
      ...orders
        .filter(o => o.status !== 'cancelada')
        .flatMap(o =>
          (o.order_items || [])
            .filter(it => it.plant_id === plant.id)
            .map(it => ({ campo: 'vendidas', cant: Number(it.quantity) || 0, precio: Number(it.price ?? plant.price) || 0, fecha: o.created_at }))
        ),
      ...decrementos
        .filter(d => d.plant_id === plant.id && (ventaLotes.find(vl => vl.id === d.lote_id) || {}).status !== 'cancelada')
        .map(d => ({ campo: 'vendidas', cant: Number(d.quantity) || 0, precio: Number(d.unit_price) || 0, fecha: d.created_at })),
      ...stockLog
        .filter(x => x.plant_id === plant.id && (x.tipo === 'sembrado' || x.tipo === 'perdido'))
        .map(x => ({ campo: x.tipo === 'sembrado' ? 'sembradas' : 'perdidas', cant: Number(x.cantidad) || 0, precio: 0, fecha: x.created_at })),
    ].sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

    eventos.forEach(ev => {
      let falta = ev.cant
      for (const s of slots) {
        if (falta <= 0) break
        const t = Math.min(s.restante, falta)
        if (t <= 0) continue
        s.restante -= t
        falta -= t
        s[ev.campo] += t
        if (ev.campo === 'vendidas') s.ingresos += t * ev.precio
      }
    })

    const precioStock = Number(plant.price) || 0
    slots.forEach(s => {
      const costo = totalLinea[s.c.id] != null ? totalLinea[s.c.id] : (Number(s.c.unit_cost) || 0) * s.cant
      const costoUnit = s.cant > 0 ? costo / s.cant : 0
      const quedan = s.restante
      const valorStock = quedan * precioStock
      const valorSembradas = s.sembradas * costoUnit
      resultado[s.c.id] = {
        cantidad: s.cant,
        costo,
        costoUnit,
        vendidas: s.vendidas,
        ingresos: s.ingresos,
        sembradas: s.sembradas,
        perdidas: s.perdidas,
        quedan,
        precioStock,
        valorStock,
        valorSembradas,
        // ganancia = vendido + lo que queda a precio de venta − costo + sembradas a costo
        ganancia: s.ingresos + valorStock - costo + valorSembradas,
      }
    })
  })
  return resultado
}
