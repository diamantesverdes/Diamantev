import * as XLSX from 'xlsx'

function exportTableToExcel(rows) {
  const headers = [
    'Código', 'Nombre', 'Código + Nombre', 'Categoría', 'Proveedor', 'Costo', 'Costo + envío', 'Precio', 'Precio con descuento', 'Stock', 'Disponible', 'Altura',
    'Nueva', 'Descuento', 'Próximamente', 'Para revisar', 'Floreció', 'Vendió',
    'N° de compra', 'Fecha de compra', 'N° de venta', 'Fecha de venta', 'Álbum de fotos',
  ]
  const data = rows.map(r => [
    r.codigo || '',
    r.name,
    `${r.codigo ? r.codigo + ' ' : ''}${r.name || ''}`.trim(),
    r.categoria,
    r.proveedor,
    r.costoSinEnvio != null ? Number(r.costoSinEnvio.toFixed(2)) : '',
    r.precioSugerido != null ? Number(r.precioSugerido.toFixed(2)) : '',
    Number(r.price.toFixed(2)),
    r.discountPercent > 0 ? Number(r.priceWithDiscount.toFixed(2)) : '',
    r.stock,
    r.isSeed ? '' : r.stockDisponible,
    r.height,
    r.is_new ? 'Sí' : 'No',
    r.on_sale ? 'Sí' : 'No',
    r.coming_soon ? 'Sí' : 'No',
    r.flagged ? 'Sí' : 'No',
    r.florecio ? 'Sí' : 'No',
    r.vendido ? 'Sí' : 'No',
    r.loteNumero ?? '',
    r.fechaCompra ? new Date(r.fechaCompra).toLocaleDateString() : '',
    r.ventaNumero ?? '',
    r.fechaVenta ? new Date(r.fechaVenta).toLocaleDateString() : '',
    r.albumUrl || '',
  ])
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...data])
  worksheet['!cols'] = headers.map((h, i) => ({
    wch: Math.max(h.length, ...data.map(row => String(row[i] ?? '').length)) + 2,
  }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Galería')
  XLSX.writeFile(workbook, `diamantev-galeria-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export { exportTableToExcel }
