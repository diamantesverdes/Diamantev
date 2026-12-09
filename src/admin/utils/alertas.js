// ---------- Semillas en la tienda del cliente (Modo Tienda Cliente) ----------
function alertSeedClienteError(error) {
  alert('No se pudo guardar para la tienda. Falta preparar Supabase: ejecuta el archivo semillas_tienda.sql en el SQL Editor.\n\nDetalle: ' + error.message)
}

// ---------- Marca "para cliente" (Modo Tienda Cliente en la Galería) ----------
// En ese modo la casilla de cada foto cambia este campo; es independiente de "shared_visible" (link público compartido).
// Requiere la columna plants.marcado_cliente (boolean, default false).
function alertMarcadoClienteError(error) {
  const msg = String(error?.message || '')
  if (msg.includes('marcado_cliente') || error?.code === 'PGRST204' || error?.code === '42703') {
    alert('Falta crear la columna "marcado_cliente" en la tabla plants. Ejecuta en Supabase (SQL Editor):\n\nalter table plants add column if not exists marcado_cliente boolean not null default false;')
  } else {
    alert('No se pudo guardar la marca de cliente: ' + msg)
  }
}

function alertColorError(error) {
  const msg = String(error?.message || '')
  if (msg.includes('color') || error?.code === 'PGRST204' || error?.code === '42703') {
    alert('Falta crear las columnas de color en la tabla plants. Ejecuta en Supabase (SQL Editor):\n\nalter table plants add column if not exists color text;\nalter table plants add column if not exists color_manual boolean not null default false;')
  } else {
    alert('No se pudo guardar el color: ' + msg)
  }
}

const errorPapelera = (error, accion) =>
  /deleted_at/.test(error.message || '')
    ? 'Falta preparar Supabase: ejecuta el archivo papelera_plantas.sql en el SQL Editor.\n\nDetalle: ' + error.message
    : `Error al ${accion}: ` + error.message

export { alertSeedClienteError, alertMarcadoClienteError, alertColorError, errorPapelera }
