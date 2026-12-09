import { entregadoDe, pagadoDe } from './estados'
import { money } from './formato'

// Color pastel de fondo para la tarjeta de una compra/venta según su estado:
// si todas las líneas llegaron al último paso (recibido/entregado) -> verde,
// si alguna ya está pagada (pero no todas recibidas) -> celeste, si no -> amarillo.
function statusPastelBg(lineas, finalStatus) {
  if (lineas.length === 0) return undefined
  if (lineas.every(l => l.status === finalStatus)) return '#E3F4E1' // verde pastel
  if (lineas.some(l => l.status === 'pagado' || l.status === finalStatus)) return '#DCEBF9' // celeste pastel
  return '#FFF6D8' // amarillo pastel
}

// Color de la tarjeta de una VENTA: verde solo si todo está entregado Y cobrado;
// naranja suave si ya se entregó todo pero falta cobrar (ej. pagos mensuales);
// celeste si hay algo pagado o entregado; amarillo si todo sigue como pedido.
function ventaPastelBg(lineas) {
  if (lineas.length === 0) return undefined
  const todoEntregado = lineas.every(l => entregadoDe(l))
  const todoCobrado = lineas.every(l => pagadoDe(l) || !(Number(l.unit_price) > 0))
  if (todoEntregado && todoCobrado) return '#E3F4E1' // verde pastel
  if (todoEntregado) return '#FDE8D4' // naranja pastel: entregado, falta cobrar
  if (lineas.some(l => pagadoDe(l) || entregadoDe(l))) return '#DCEBF9' // celeste pastel
  return '#FFF6D8' // amarillo pastel
}

function loteProration(lote, lineas) {
  const subtotal = lineas.reduce((sum, c) => sum + Number(c.unit_cost) * Number(c.quantity), 0)
  const extras = Number(lote.envio1 || 0) + Number(lote.envio2 || 0) + Number(lote.varios || 0)
  const withExtra = lineas.map(c => {
    const value = Number(c.unit_cost) * Number(c.quantity)
    const proportion = subtotal > 0 ? value / subtotal : 0
    const prorated = proportion * extras
    return { ...c, _value: value, _prorated: prorated, _lineTotal: value + prorated }
  })
  return { subtotal, extras, total: subtotal + extras, lineas: withExtra }
}

// Tarjeta de dinero: vendido, cobrado, por cobrar, comprado y ganancia/pérdida.
function renderMoneyCard({ vendido, cobrado, comprado, extra }) {
  const porCobrar = vendido - cobrado
  const ganancia = vendido - comprado
  const gananciaReal = cobrado - comprado
  const color = n => (n >= 0 ? '#2f6b2f' : '#b03434')
  return (
    <div style={{ background: '#FBF6EA', border: '1px solid #D8C7A3', borderRadius: 10, padding: '8px 12px', margin: '8px 0', fontSize: 14, lineHeight: 1.6 }}>
      <div>💰 Vendido: <strong>{money(vendido)}</strong> · Cobrado: <strong>{money(cobrado)}</strong> · Por cobrar: <strong>{money(porCobrar)}</strong></div>
      <div>🧾 Comprado: <strong>{money(comprado)}</strong></div>
      <div style={{ color: color(ganancia), fontWeight: 700 }}>{ganancia >= 0 ? '📈 Ganancia' : '📉 Pérdida'}: {money(Math.abs(ganancia))} <span style={{ fontWeight: 400, fontSize: 12 }}>(vendido − comprado)</span></div>
      <div style={{ color: color(gananciaReal), fontWeight: 600 }}>{gananciaReal >= 0 ? 'Ganancia' : 'Pérdida'} sobre lo ya cobrado: {money(Math.abs(gananciaReal))}</div>
      {comprado === 0 && <div style={{ fontSize: 12, color: '#8a6d3b' }}>⚠️ Todavía no hay costo de compra registrado, por eso la ganancia es igual a lo vendido.</div>}
      {extra}
    </div>
  )
}

// Cómo se ve cada combinación real de pagado/entregado (independientes entre sí).
function estadoVentaInfo(v) {
  if (v.entregado && v.pagado) return { icon: '✅', label: 'Entregado y pagado', bg: '#DCEFD9', border: '#9CCB92' }
  if (v.entregado && !v.pagado) return { icon: '⚠️', label: 'Entregado, falta cobrar', bg: '#FBEEEF', border: '#EFC7CB' }
  if (v.pagado && !v.entregado) return { icon: '💵', label: 'Pagado, falta entregar', bg: '#DCEBF9', border: '#9CC2E6' }
  return { icon: '🕒', label: 'Pedido', bg: '#FFF1CC', border: '#E6C76A' }
}

function ventaLoteProration(lote, lineas) {
  const subtotal = lineas.reduce((sum, d) => sum + Number(d.unit_price || 0) * Number(d.quantity), 0)
  const extras = Number(lote.envio1 || 0) + Number(lote.envio2 || 0) + Number(lote.varios || 0)
  const withExtra = lineas.map(d => {
    const value = Number(d.unit_price || 0) * Number(d.quantity)
    const proportion = subtotal > 0 ? value / subtotal : 0
    const prorated = proportion * extras
    return { ...d, _value: value, _prorated: prorated, _lineTotal: value + prorated }
  })
  return { subtotal, extras, total: subtotal + extras, lineas: withExtra }
}

// Las ventas manuales (venta_lotes) también deben respetar Buscar / Tipo / Estado.
// El estado de una venta se deduce de sus líneas (igual que el color de la tarjeta):
// todas entregadas -> 'entregado'; alguna pagada/entregada -> 'pagado'; si no -> 'pedido'.
function estadoDeVentaLote(lineas) {
  if (lineas.length > 0 && lineas.every(l => l.status === 'entregado')) return 'entregado'
  if (lineas.some(l => l.status === 'pagado' || l.status === 'entregado')) return 'pagado'
  return 'pedido'
}

export { statusPastelBg, ventaPastelBg, loteProration, renderMoneyCard, estadoVentaInfo, ventaLoteProration, estadoDeVentaLote }
