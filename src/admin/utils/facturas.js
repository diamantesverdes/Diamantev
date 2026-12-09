import { jsPDF } from 'jspdf'
import { DATOS_PAGO } from './negocio'

function buildInvoiceText({ numeroLabel, cliente, dateStr, lineas, subtotal, envio1, envio2, varios, total }) {
  const items = lineas.map(l => `- ${l.plant_name} x${l.quantity} — $${l._lineTotal.toFixed(2)}`).join('\n')
  let text = `🧾 ${numeroLabel}\n`
  if (cliente) text += `Cliente: ${cliente}\n`
  text += `Fecha: ${dateStr}\n\n`
  text += `Detalle:\n${items}\n\n`
  text += `Subtotal: $${subtotal.toFixed(2)}\n`
  if (envio1) text += `Envío 1: $${Number(envio1).toFixed(2)}\n`
  if (envio2) text += `Envío 2: $${Number(envio2).toFixed(2)}\n`
  if (varios) text += `Varios: $${Number(varios).toFixed(2)}\n`
  text += `Total: $${total.toFixed(2)}\n\n`
  if (DATOS_PAGO.numero) {
    text += `Datos para tu pago:\n${DATOS_PAGO.banco} — ${DATOS_PAGO.tipo}\nN.° ${DATOS_PAGO.numero}\n${DATOS_PAGO.titular} — C.C. ${DATOS_PAGO.cedula}\n\n`
  }
  text += `¡Gracias por tu compra! Espero que estas joyas den alegría a tu corazón 💎 - Diamantev 🌿`
  return text
}

function sendInvoiceWhatsApp(params) {
  window.open(`https://wa.me/?text=${encodeURIComponent(buildInvoiceText(params))}`, '_blank')
}

async function downloadInvoicePDF(params) {
  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' })
    let y = 20
    doc.setFontSize(16)
    doc.text(params.numeroLabel, 15, y)
    y += 8
    doc.setFontSize(11)
    if (params.cliente) { doc.text(`Cliente: ${params.cliente}`, 15, y); y += 6 }
    doc.text(`Fecha: ${params.dateStr}`, 15, y)
    y += 10

    doc.setFont(undefined, 'bold')
    doc.text('Producto', 15, y)
    doc.text('Cant.', 110, y)
    doc.text('P.Unit', 135, y)
    doc.text('Total', 170, y)
    doc.setFont(undefined, 'normal')
    y += 3
    doc.line(15, y, 195, y)
    y += 6

    params.lineas.forEach(l => {
      if (y > 270) { doc.addPage(); y = 20 }
      doc.text(String(l.plant_name).slice(0, 45), 15, y)
      doc.text(String(l.quantity), 110, y)
      doc.text(`$${Number(l.unit_price || 0).toFixed(2)}`, 135, y)
      doc.text(`$${l._lineTotal.toFixed(2)}`, 170, y)
      y += 6
    })

    y += 2
    doc.line(15, y, 195, y)
    y += 6
    doc.text(`Subtotal: $${params.subtotal.toFixed(2)}`, 135, y); y += 6
    if (params.envio1) { doc.text(`Envío 1: $${Number(params.envio1).toFixed(2)}`, 135, y); y += 6 }
    if (params.envio2) { doc.text(`Envío 2: $${Number(params.envio2).toFixed(2)}`, 135, y); y += 6 }
    if (params.varios) { doc.text(`Varios: $${Number(params.varios).toFixed(2)}`, 135, y); y += 6 }
    doc.setFont(undefined, 'bold')
    doc.text(`Total: $${params.total.toFixed(2)}`, 135, y)

    // Datos para el pago y agradecimiento
    y += 16
    if (y > 235) { doc.addPage(); y = 20 }
    if (DATOS_PAGO.numero) {
      doc.setFont(undefined, 'bold')
      doc.text('Datos para tu pago', 15, y); y += 6
      doc.setFont(undefined, 'normal')
      doc.text(`${DATOS_PAGO.banco} - ${DATOS_PAGO.tipo}`, 15, y); y += 6
      doc.setFont(undefined, 'bold')
      doc.text(`N.° ${DATOS_PAGO.numero}`, 15, y); y += 6
      doc.setFont(undefined, 'normal')
      doc.text(`${DATOS_PAGO.titular} - C.C. ${DATOS_PAGO.cedula}`, 15, y); y += 12
    }
    doc.setFont(undefined, 'italic')
    doc.text('¡Gracias por tu compra!', 15, y); y += 6
    doc.text('Espero que estas joyas den alegría a tu corazón.', 15, y)

    doc.save(`${params.filenameSlug}.pdf`)
  } catch (err) {
    alert('No se pudo generar el PDF. Intenta de nuevo.')
  }
}

// ---- Wrappers para ventas manuales (venta_lotes / decrementos) ----
function sendVentaInvoiceWhatsApp(lote, lineasConProrrateo, subtotal, totalLote) {
  sendInvoiceWhatsApp({
    numeroLabel: `Factura de venta #${lote.numero}`,
    cliente: lote.cliente,
    dateStr: new Date(lote.created_at).toLocaleDateString(),
    lineas: lineasConProrrateo,
    subtotal, envio1: lote.envio1, envio2: lote.envio2, varios: lote.varios, total: totalLote,
  })
}

function downloadVentaInvoicePDF(lote, lineasConProrrateo, subtotal, totalLote) {
  return downloadInvoicePDF({
    numeroLabel: `Factura de venta #${lote.numero}`,
    cliente: lote.cliente,
    dateStr: new Date(lote.created_at).toLocaleDateString(),
    lineas: lineasConProrrateo,
    subtotal, envio1: lote.envio1, envio2: lote.envio2, varios: lote.varios, total: totalLote,
    filenameSlug: `factura-venta-${lote.numero}`,
  })
}

// ---- Wrappers para pedidos web (orders) ----
function sendOrderInvoiceWhatsApp(order, items, subtotal, total) {
  sendInvoiceWhatsApp({
    numeroLabel: `Pedido #${order.id}`,
    cliente: order.customer_name,
    dateStr: new Date(order.created_at).toLocaleDateString(),
    lineas: items.map(it => ({ plant_name: it._plant ? it._plant.name : 'Planta', plant_id: it.plant_id, quantity: it.quantity, unit_price: it._unitPrice, _lineTotal: it._lineTotal })),
    subtotal, envio1: order.envio1, envio2: order.envio2, varios: order.varios, total,
  })
}

function downloadOrderInvoicePDF(order, items, subtotal, total) {
  return downloadInvoicePDF({
    numeroLabel: `Pedido #${order.id}`,
    cliente: order.customer_name,
    dateStr: new Date(order.created_at).toLocaleDateString(),
    lineas: items.map(it => ({ plant_name: it._plant ? it._plant.name : 'Planta', plant_id: it.plant_id, quantity: it.quantity, unit_price: it._unitPrice, _lineTotal: it._lineTotal })),
    subtotal, envio1: order.envio1, envio2: order.envio2, varios: order.varios, total,
    filenameSlug: `factura-pedido-${order.id}`,
  })
}

export { buildInvoiceText, sendInvoiceWhatsApp, downloadInvoicePDF, sendVentaInvoiceWhatsApp, downloadVentaInvoicePDF, sendOrderInvoiceWhatsApp, downloadOrderInvoicePDF }
