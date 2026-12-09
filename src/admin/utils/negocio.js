// Datos para el pago que salen al pie de las facturas de VENTA (foto, PDF y texto de WhatsApp).
// Si quieres cambiarlos, edita solo estas líneas. Si 'numero' queda vacío, el recuadro no se muestra.
// WhatsApp del negocio (con código de país, sin + ni espacios). Se usa en los mensajes para clientes.
const WHATSAPP_NEGOCIO = '593992734743'

const DATOS_PAGO = {
  banco: 'Banco Pichincha',
  tipo: 'Cuenta corriente',
  numero: '3478228004',
  titular: 'Elizabeth Mora',
  cedula: '1712468329',
}

export { WHATSAPP_NEGOCIO, DATOS_PAGO }
