// Estados con color (ventas y compras) y formato de dinero
const ESTADOS_VENTA = {
  pedido: { label: 'Pedido', icon: '🕒', bg: '#FFF1CC', border: '#E6C76A' },
  pagado: { label: 'Pagado', icon: '💵', bg: '#DCEBF9', border: '#9CC2E6' },
  entregado: { label: 'Entregado', icon: '✅', bg: '#DCEFD9', border: '#9CCB92' },
}

const ESTADOS_COMPRA = {
  pedido: { label: 'Pedido', icon: '🕒', bg: '#FFF1CC', border: '#E6C76A' },
  pagado: { label: 'Pagado', icon: '💵', bg: '#DCEBF9', border: '#9CC2E6' },
  recibido: { label: 'Recibido', icon: '📦', bg: '#DCEFD9', border: '#9CCB92' },
}

// "Pagada" incluye las que ya se entregaron/recibieron: para llegar a ese estado primero se pagó.
const esPagada = st => st === 'pagado' || st === 'entregado' || st === 'recibido'

// Antes de correr la migración (columnas pagado/entregado/recibido), se deduce del texto de "status".
function pagadoDe(row) { return row.pagado != null ? !!row.pagado : esPagada(row.status) }

function entregadoDe(row) { return row.entregado != null ? !!row.entregado : row.status === 'entregado' }

function recibidoDe(row) { return row.recibido != null ? !!row.recibido : row.status === 'recibido' }

// Estado (Pedido/Pagado/Entregado) de cualquier venta/decremento, a partir de sus casillas
// independientes -- sirve tanto para pedidos web (orders) como para decrementos manuales.
function estadoDeMovimiento(m) {
  if (entregadoDe(m)) return 'entregado'
  if (pagadoDe(m)) return 'pagado'
  return 'pedido'
}

export { ESTADOS_VENTA, ESTADOS_COMPRA, esPagada, pagadoDe, entregadoDe, recibidoDe, estadoDeMovimiento }
