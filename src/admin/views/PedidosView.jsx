import { FechasPrevistas, StatusChecklist } from '../components/StatusChecklist'
import { PILL_ACTIVE_BG } from '../components/FilterButtons'
import { PlantPicker } from '../components/PlantPicker'
import { downloadOrderInvoicePDF, downloadVentaInvoicePDF, sendOrderInvoiceWhatsApp, sendVentaInvoiceWhatsApp } from '../utils/facturas'
import { entregadoDe, pagadoDe } from '../utils/estados'
import { seedBatchDisplayName } from '../utils/semillas'
import { ventaLoteProration, ventaPastelBg } from '../utils/ventas'

export default function PedidosView(props) {
  const {
    addLineToVentaLote, addPlantToVentaLote, addToVentaLoteId, approvingIds, cancelVentaLote,
    categories, decPlantCategory, decPlantSearch, decrementos, deleteVentaLote,
    editingVentaLoteId, marcarVentaLote, movMenuOpen, movSearch, movStatusFilter,
    movTypeFilter, movimientosFiltrados, openCards, orderProration, plants, porCobrarCount,
    porEntregarCount, precioSugerido, quitarLineaVenta, removeVentaLoteLine,
    resolveVentaTarget, saveVentaLote, savingVentaLote, seedBatches, setAddToVentaLoteId,
    setDecPlantCategory, setDecPlantSearch, setEditingVentaLoteId, setMovMenuOpen,
    setMovSearch, setMovStatusFilter, setMovTypeFilter, setShareMenuLado,
    setShareOrderMenuId, setShareVentaMenuId, setVentaLineForm, setVentaLoteBuilderOpen,
    setVentaLoteCliente, setVentaLoteLines, shareMenuLado, shareOrderInvoiceImage,
    shareOrderMenuId, shareVentaInvoiceImage, shareVentaMenuId, sinCobrar, toggleCard,
    toggleDecrementoFlag, toggleOrderFlag, updateDecrementoAnticipo, updateDecrementoField,
    updateFechaPrevista, updateOrderAnticipo, updateOrderExtra, updateVentaLoteCliente,
    updateVentaLoteExtra, ventaLineForm, ventaLoteBuilderOpen, ventaLoteCliente,
    ventaLoteLines, ventaLotes, ventaLotesFiltrados,
  } = props

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <button type="button" onClick={() => setVentaLoteBuilderOpen(true)}>
          🧾 Nueva venta (factura)
        </button>
        <button
          type="button"
          onClick={() => setMovStatusFilter(prev => (prev === 'por_entregar' ? 'all' : 'por_entregar'))}
          style={movStatusFilter === 'por_entregar' ? { background: PILL_ACTIVE_BG, borderColor: '#6E8161', fontWeight: 700 } : undefined}
        >
          📦 Por entregar ({porEntregarCount})
        </button>
        <button
          type="button"
          onClick={() => setMovStatusFilter(prev => (prev === 'por_cobrar' ? 'all' : 'por_cobrar'))}
          style={movStatusFilter === 'por_cobrar' ? { background: PILL_ACTIVE_BG, borderColor: '#6E8161', fontWeight: 700 } : undefined}
        >
          💰 Por cobrar ({porCobrarCount})
        </button>
      </div>

      {ventaLoteBuilderOpen && (
        <div className="admin-form" style={{ marginBottom: 12 }}>
          <h3>Nueva venta</h3>
          <input placeholder="Cliente (opcional)" list="clientes-list" value={ventaLoteCliente} onChange={e => setVentaLoteCliente(e.target.value)} />
          <datalist id="clientes-list">
            {[...new Set(ventaLotes.map(l => l.cliente).filter(Boolean))].map(cli => (
              <option key={cli} value={cli} />
            ))}
          </datalist>

          <select className="gallery-select" value={decPlantCategory} onChange={e => setDecPlantCategory(e.target.value)}>
            <option value="all">Todas las categorías</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
          </select>
          <input
            className="order-search"
            placeholder="Buscar planta por nombre..."
            value={decPlantSearch}
            onChange={e => setDecPlantSearch(e.target.value)}
          />
          {(decPlantSearch.trim() || decPlantCategory !== 'all') ? (
            <PlantPicker
              list={[
                ...plants
                  .filter(p => decPlantCategory === 'all' || p.category_id === decPlantCategory)
                  .filter(p => p.name.toLowerCase().includes(decPlantSearch.trim().toLowerCase()))
                  .map(p => ({ id: p.id, name: p.name })),
                ...seedBatches
                  .filter(sb => (sb.stock || 0) > 0)
                  .filter(sb => decPlantCategory === 'all' || sb.category_id === decPlantCategory)
                  .filter(sb => seedBatchDisplayName(sb).toLowerCase().includes(decPlantSearch.trim().toLowerCase()))
                  .map(sb => ({ id: `seed:${sb.id}`, name: `${seedBatchDisplayName(sb)} — ${sb.stock || 0} disponibles` })),
              ]}
              selectedId={ventaLineForm.plant_id}
              onSelect={id => setVentaLineForm({ ...ventaLineForm, plant_id: id, unit_price: ventaLineForm.motivo === 'Venta manual (con precio)' ? precioSugerido(id) : ventaLineForm.unit_price })}
            />
          ) : ventaLineForm.plant_id ? (
            <p className="status-msg" style={{ margin: '4px 0' }}>
              {`✓ ${resolveVentaTarget(ventaLineForm.plant_id).isSeed ? seedBatchDisplayName(resolveVentaTarget(ventaLineForm.plant_id).seedBatch) : (resolveVentaTarget(ventaLineForm.plant_id).plant?.name || '')}`}
            </p>
          ) : null}
          <input placeholder="Cantidad" type="number" value={ventaLineForm.quantity} onChange={e => setVentaLineForm({ ...ventaLineForm, quantity: e.target.value })} />
          <select
            value={ventaLineForm.motivo}
            onChange={e => {
              const motivo = e.target.value
              const autoZero = motivo === 'Planta muerta / Pérdida' || motivo === 'Regalo / Obsequio'
              setVentaLineForm({ ...ventaLineForm, motivo, unit_price: autoZero ? '0' : (ventaLineForm.unit_price === '0' || ventaLineForm.unit_price === '' ? precioSugerido(ventaLineForm.plant_id) : ventaLineForm.unit_price) })
            }}
          >
            <option value="Venta manual (con precio)">Venta manual (con precio)</option>
            <option value="Planta muerta / Pérdida">Planta muerta / Pérdida</option>
            <option value="Regalo / Obsequio">Regalo / Obsequio</option>
          </select>
          <input
            placeholder="Precio unitario"
            type="number"
            step="0.01"
            value={ventaLineForm.unit_price}
            onChange={e => setVentaLineForm({ ...ventaLineForm, unit_price: e.target.value })}
            disabled={ventaLineForm.motivo === 'Planta muerta / Pérdida' || ventaLineForm.motivo === 'Regalo / Obsequio'}
          />
          <button type="button" onClick={addLineToVentaLote}>➕ Agregar planta a la factura</button>

          {ventaLoteLines.length > 0 && (
            <div className="admin-list" style={{ marginTop: 8 }}>
              {ventaLoteLines.map((l, i) => (
                <div key={i} className="admin-item">
                  <div className="admin-item-info">
                    <strong>{l.plant_name}</strong>
                    <span>{l.motivo} — Cant: {l.quantity} — $ {Number(l.unit_price).toFixed(2)} c/u</span>
                    <button type="button" onClick={() => removeVentaLoteLine(i)} className="danger">Quitar</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="admin-item-actions" style={{ marginTop: 8 }}>
            <button
              type="button"
              onClick={saveVentaLote}
              disabled={savingVentaLote}
              style={{ background: '#4a5d3a', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: 8, fontWeight: 600 }}
            >
              {savingVentaLote ? 'Guardando...' : 'Guardar venta'}
            </button>
            <button
              type="button"
              onClick={() => { setVentaLoteBuilderOpen(false); setVentaLoteLines([]); setVentaLoteCliente('') }}
              style={{ background: '#fff', color: '#4a5d3a', border: '1px solid #4a5d3a', padding: '10px 16px', borderRadius: 8, fontWeight: 600 }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <button type="button" onClick={() => setMovMenuOpen(!movMenuOpen)} style={{ marginBottom: 10 }}>
        ☰ Buscar / filtrar
      </button>
      {movMenuOpen && (
        <div className="admin-form" style={{ marginBottom: 10 }}>
          <input
            className="order-search"
            placeholder="Buscar por cliente, planta o motivo..."
            value={movSearch}
            onChange={e => setMovSearch(e.target.value)}
          />
          <div className="mov-filters">
            <select className="gallery-select" value={movTypeFilter} onChange={e => setMovTypeFilter(e.target.value)}>
              <option value="all">Ventas y decrementos</option>
              <option value="venta">Solo ventas</option>
              <option value="decremento">Solo decrementos</option>
            </select>
            <select className="gallery-select" value={movStatusFilter} onChange={e => setMovStatusFilter(e.target.value)}>
              <option value="all">Todos los estados</option>
              <option value="pedido">Pedido</option>
              <option value="pagado">Pagado</option>
              <option value="entregado">Entregado</option>
              <option value="por_entregar">📦 Por entregar (falta entregar)</option>
              <option value="por_cobrar">💰 Por cobrar (falta pagar)</option>
            </select>
          </div>
        </div>
      )}

      <div className="admin-list">
        {ventaLotesFiltrados.map(lote => {
          const lineas = decrementos.filter(d => d.lote_id === lote.id)
          if (lineas.length === 0) return null
          const { subtotal, lineas: lineasConProrrateo, total: totalLote } = ventaLoteProration(lote, lineas)
          const editingV = editingVentaLoteId === lote.id
          return (
            <div key={`vl-${lote.id}`} className="admin-item lote-group collapsible-card" data-open={(openCards.has(`vl-${lote.id}`) || editingV) ? 'true' : 'false'} style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box', opacity: lote.status === 'cancelada' ? 0.6 : 1, background: ventaPastelBg(lineas) }}>
              <div className="admin-item-info" style={{ width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                <div className="card-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong onClick={() => toggleCard(`vl-${lote.id}`)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', ...(lote.status === 'cancelada' ? { textDecoration: 'line-through' } : {}) }}>
                    {(openCards.has(`vl-${lote.id}`) || editingV) ? '▾' : '▸'} 🧾 Venta #{lote.numero}{lote.cliente ? ` — ${lote.cliente}` : ''}
                  </strong>
                  <button type="button" onClick={() => setEditingVentaLoteId(editingV ? null : lote.id)}>
                    {editingV ? '✅ Listo' : '✏️ Editar'}
                  </button>
                </div>
                {lote.status === 'cancelada' && (
                  <p style={{ color: '#b03434', fontSize: '0.8rem', fontWeight: 600, margin: '2px 0' }}>
                    ❌ Cancelada — {lote.motivo_cancelacion || 'Sin motivo especificado'}
                  </p>
                )}
                <span>Fecha: {new Date(lote.created_at).toLocaleDateString()}</span>

                {lote.status !== 'cancelada' && (
                  <FechasPrevistas
                    entrega={lote.entrega_para} cobro={lote.cobro_para}
                    entregado={lineas.every(l => entregadoDe(l))} pagado={!lineas.some(l => sinCobrar(l))}
                    onChange={(campo, valor) => updateFechaPrevista('venta_lotes', lote, campo, valor)}
                  />
                )}

                {editingV && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '8px 0', fontSize: '0.85rem', color: '#5a5040' }}>
                    Nombre del cliente / compradora
                    <input
                      key={`cli-${lote.id}-${lote.cliente || ''}`}
                      defaultValue={lote.cliente || ''}
                      placeholder="Cliente"
                      onBlur={e => { if ((e.target.value || '').trim() !== (lote.cliente || '')) updateVentaLoteCliente(lote, e.target.value) }}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '10px', fontSize: '1rem', borderRadius: 6, border: '1px solid #ccc' }}
                    />
                  </label>
                )}

                <p style={{ fontSize: '0.7rem', color: '#8a8a7a', margin: '8px 0 2px', textAlign: 'center' }}>◀ Deslizá la tabla para ver más columnas ▶</p>
                <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', marginTop: 2, borderRadius: 8, border: '1px solid #ddd', boxShadow: '0 1px 2px rgba(0,0,0,0.06)', boxSizing: 'border-box' }}>
                  <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 460, fontSize: 11 }}>
                    <thead>
                      <tr style={{ background: '#f3ecdd' }}>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Foto</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'normal', maxWidth: 120, wordBreak: 'break-word' }}>Nombre</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }} title="Motivo">🏷️</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Cant</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Unit</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Tot</th>
                        <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineasConProrrateo.map(d => {
                        const plant = plants.find(p => p.id === d.plant_id)
                        return (
                        <tr key={d.id}>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {plant && plant.image_url ? <img src={plant.image_url} alt={d.plant_name} style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 3 }} /> : '—'}
                            {editingV && (
                              <button
                                type="button"
                                onClick={() => quitarLineaVenta(d, lote)}
                                aria-label={`Quitar ${d.plant_name} de la venta`}
                                style={{ display: 'block', margin: '4px auto 0', padding: '2px 5px', fontSize: 10, minHeight: 0, lineHeight: 1.2, borderRadius: 6, border: '1px solid #b03434', background: '#fff', color: '#b03434', boxShadow: 'none', whiteSpace: 'nowrap' }}
                              >
                                🗑️ Quitar
                              </button>
                            )}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', whiteSpace: 'normal', maxWidth: 120, wordBreak: 'break-word' }}>
                            {editingV ? <input defaultValue={d.plant_name} onBlur={e => updateDecrementoField(d, 'plant_name', e.target.value)} style={{ width: 90, fontSize: 11 }} /> : d.plant_name}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }} title={d.motivo}>
                            {editingV ? (
                              <select defaultValue={d.motivo} onChange={e => updateDecrementoField(d, 'motivo', e.target.value)} style={{ fontSize: 11 }}>
                                <option value="Venta manual (con precio)">Venta manual (con precio)</option>
                                <option value="Planta muerta / Pérdida">Planta muerta / Pérdida</option>
                                <option value="Regalo / Obsequio">Regalo / Obsequio</option>
                              </select>
                            ) : (
                              d.motivo === 'Planta muerta / Pérdida' ? '💀' : d.motivo === 'Regalo / Obsequio' ? '🎁' : '🛒'
                            )}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {editingV ? <input type="number" defaultValue={d.quantity} onBlur={e => updateDecrementoField(d, 'quantity', e.target.value)} style={{ width: 34, fontSize: 11 }} /> : d.quantity}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {editingV ? <input type="number" step="0.01" defaultValue={d.unit_price || 0} onBlur={e => updateDecrementoField(d, 'unit_price', e.target.value)} style={{ width: 48, fontSize: 11 }} /> : `$${Number(d.unit_price || 0).toFixed(2)}`}
                          </td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${d._value.toFixed(2)}</td>
                          <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <StatusChecklist
                              steps={[{ key: 'pedido', label: 'Pedido' }, { key: 'pagado', label: 'Pagado' }, { key: 'entregado', label: 'Entregado' }]}
                              values={{ pedido: true, pagado: pagadoDe(d), entregado: entregadoDe(d) }}
                              onToggle={(flag, val) => toggleDecrementoFlag(d, flag, val)}
                              disabled={approvingIds.includes(d.id)}
                              anticipo={Number(d.anticipo) || 0}
                              onAnticipoSave={val => updateDecrementoAnticipo(d, val)}
                            />
                          </td>
                        </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr><td colSpan={5} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Subtotal</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${subtotal.toFixed(2)}</td></tr>
                      <tr><td colSpan={5} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 1</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>{editingV ? <input type="number" step="0.01" defaultValue={lote.envio1 || 0} onBlur={e => updateVentaLoteExtra(lote, 'envio1', e.target.value)} style={{ width: 70, fontSize: 11 }} /> : `$${Number(lote.envio1 || 0).toFixed(2)}`}</td></tr>
                      <tr><td colSpan={5} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 2</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>{editingV ? <input type="number" step="0.01" defaultValue={lote.envio2 || 0} onBlur={e => updateVentaLoteExtra(lote, 'envio2', e.target.value)} style={{ width: 70, fontSize: 11 }} /> : `$${Number(lote.envio2 || 0).toFixed(2)}`}</td></tr>
                      <tr><td colSpan={5} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Varios</td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>{editingV ? <input type="number" step="0.01" defaultValue={lote.varios || 0} onBlur={e => updateVentaLoteExtra(lote, 'varios', e.target.value)} style={{ width: 70, fontSize: 11 }} /> : `$${Number(lote.varios || 0).toFixed(2)}`}</td></tr>
                      <tr style={{ background: '#f3ecdd' }}><td colSpan={5} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}><strong>Total</strong></td><td colSpan={2} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><strong>${totalLote.toFixed(2)}</strong></td></tr>
                    </tfoot>
                  </table>
                </div>

                {addToVentaLoteId === lote.id ? (
                  <div className="admin-form" style={{ marginTop: 8, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
                    <select className="gallery-select" value={decPlantCategory} onChange={e => setDecPlantCategory(e.target.value)} style={{ width: '100%', boxSizing: 'border-box' }}>
                      <option value="all">Todas las categorías</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
                    </select>
                    <input
                      className="order-search"
                      placeholder="Buscar planta por nombre..."
                      value={decPlantSearch}
                      onChange={e => setDecPlantSearch(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box' }}
                    />
                    {(decPlantSearch.trim() || decPlantCategory !== 'all') ? (
                      <PlantPicker
                        list={[
                          ...plants
                            .filter(p => decPlantCategory === 'all' || p.category_id === decPlantCategory)
                            .filter(p => p.name.toLowerCase().includes(decPlantSearch.trim().toLowerCase()))
                            .map(p => ({ id: p.id, name: p.name })),
                          ...seedBatches
                            .filter(sb => (sb.stock || 0) > 0)
                            .filter(sb => decPlantCategory === 'all' || sb.category_id === decPlantCategory)
                            .filter(sb => seedBatchDisplayName(sb).toLowerCase().includes(decPlantSearch.trim().toLowerCase()))
                            .map(sb => ({ id: `seed:${sb.id}`, name: `${seedBatchDisplayName(sb)} — ${sb.stock || 0} disponibles` })),
                        ]}
                        selectedId={ventaLineForm.plant_id}
                        onSelect={id => setVentaLineForm({ ...ventaLineForm, plant_id: id, unit_price: ventaLineForm.motivo === 'Venta manual (con precio)' ? precioSugerido(id) : ventaLineForm.unit_price })}
                      />
                    ) : ventaLineForm.plant_id ? (
                      <p className="status-msg" style={{ margin: '4px 0' }}>
                        {`✓ ${resolveVentaTarget(ventaLineForm.plant_id).isSeed ? seedBatchDisplayName(resolveVentaTarget(ventaLineForm.plant_id).seedBatch) : (resolveVentaTarget(ventaLineForm.plant_id).plant?.name || '')}`}
                      </p>
                    ) : null}
                    <input placeholder="Cantidad" type="number" value={ventaLineForm.quantity} onChange={e => setVentaLineForm({ ...ventaLineForm, quantity: e.target.value })} style={{ width: '100%', boxSizing: 'border-box' }} />
                    <select
                      value={ventaLineForm.motivo}
                      onChange={e => {
                        const motivo = e.target.value
                        const autoZero = motivo === 'Planta muerta / Pérdida' || motivo === 'Regalo / Obsequio'
                        setVentaLineForm({ ...ventaLineForm, motivo, unit_price: autoZero ? '0' : (ventaLineForm.unit_price === '0' || ventaLineForm.unit_price === '' ? precioSugerido(ventaLineForm.plant_id) : ventaLineForm.unit_price) })
                      }}
                      style={{ width: '100%', boxSizing: 'border-box' }}
                    >
                      <option value="Venta manual (con precio)">Venta manual (con precio)</option>
                      <option value="Planta muerta / Pérdida">Planta muerta / Pérdida</option>
                      <option value="Regalo / Obsequio">Regalo / Obsequio</option>
                    </select>
                    <input
                      placeholder="Precio unitario"
                      type="number"
                      step="0.01"
                      value={ventaLineForm.unit_price}
                      onChange={e => setVentaLineForm({ ...ventaLineForm, unit_price: e.target.value })}
                      disabled={ventaLineForm.motivo === 'Planta muerta / Pérdida' || ventaLineForm.motivo === 'Regalo / Obsequio'}
                      style={{ width: '100%', boxSizing: 'border-box' }}
                    />
                    <div className="admin-item-actions" style={{ flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => addPlantToVentaLote(lote.id)}>Guardar</button>
                      <button type="button" onClick={() => { setAddToVentaLoteId(null); setVentaLineForm({ plant_id: '', quantity: '', unit_price: '', motivo: 'Venta manual (con precio)' }) }}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, position: 'relative', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setAddToVentaLoteId(lote.id)}
                      style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' }}
                    >
                      ➕ Agregar planta
                    </button>
                    {lineas.some(d => !pagadoDe(d)) && (
                      <button
                        type="button"
                        onClick={() => marcarVentaLote(lote.id, 'pagado', true)}
                        style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' }}
                      >
                        💵 Toda pagada
                      </button>
                    )}
                    {lineas.some(d => !entregadoDe(d)) && (
                      <button
                        type="button"
                        onClick={() => marcarVentaLote(lote.id, 'entregado', true)}
                        style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' }}
                      >
                        📦 Toda entregada
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteVentaLote(lote.id)}
                      className="danger"
                      aria-label="Eliminar venta"
                      style={{ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' }}
                    >
                      🗑️ Eliminar
                    </button>
                    {lote.status !== 'cancelada' && (
                      <button
                        type="button"
                        onClick={() => cancelVentaLote(lote.id)}
                        aria-label="Cancelar venta"
                        style={{ ...({ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' }), background: '#fff', color: '#b03434', border: '1px solid #b03434' }}
                      >
                        ❌ Cancelar
                      </button>
                    )}
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={e => { setShareMenuLado(e.currentTarget.getBoundingClientRect().left > window.innerWidth / 2 ? 'right' : 'left'); setShareVentaMenuId(shareVentaMenuId === lote.id ? null : lote.id) }}
                        aria-label="Compartir factura"
                        style={{ ...({ padding: '6px 10px', fontSize: '0.8rem', minHeight: 0, lineHeight: 1.2, borderRadius: 8, boxShadow: 'none', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' }), background: '#fff', color: '#4a5d3a', border: '1px solid #4a5d3a', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="18" cy="5" r="3" />
                          <circle cx="6" cy="12" r="3" />
                          <circle cx="18" cy="19" r="3" />
                          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                        </svg>
                        Factura
                      </button>
                      {shareVentaMenuId === lote.id && (
                        <div style={{ position: 'absolute', ...(shareMenuLado === 'right' ? { right: 0 } : { left: 0 }), bottom: '110%', background: '#fff', border: '1px solid #ddd', borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.18)', overflow: 'hidden', zIndex: 5, minWidth: 170, maxWidth: 'calc(100vw - 48px)' }}>
                          <button
                            type="button"
                            onClick={() => { shareVentaInvoiceImage(lote, lineasConProrrateo, subtotal, totalLote); setShareVentaMenuId(null) }}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: '#fff', border: 'none', borderBottom: '1px solid #eee', fontSize: '0.85rem', color: '#4a5d3a', fontWeight: 600, boxSizing: 'border-box' }}
                          >
                            📷 Enviar como foto
                          </button>
                          <button
                            type="button"
                            onClick={() => { sendVentaInvoiceWhatsApp(lote, lineasConProrrateo, subtotal, totalLote); setShareVentaMenuId(null) }}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: '#fff', border: 'none', borderBottom: '1px solid #eee', fontSize: '0.85rem', color: '#25D366', fontWeight: 600, boxSizing: 'border-box' }}
                          >
                            💬 WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() => { downloadVentaInvoicePDF(lote, lineasConProrrateo, subtotal, totalLote); setShareVentaMenuId(null) }}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: '#fff', border: 'none', fontSize: '0.85rem', color: '#4a5d3a', fontWeight: 600, boxSizing: 'border-box' }}
                          >
                            ⬇️ Descargar PDF
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {movimientosFiltrados.filter(m => !(m._type === 'decremento' && m.lote_id)).length === 0 && ventaLotesFiltrados.length === 0 && <p className="status-msg">No se encontraron movimientos.</p>}
        {movimientosFiltrados.filter(m => !(m._type === 'decremento' && m.lote_id)).map(m => (
          m._type === 'venta' ? (
            <div key={`o-${m.id}`} className="admin-item collapsible-card" data-open={openCards.has(`o-${m.id}`) ? 'true' : 'false'} style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box' }}>
              <div className="admin-item-info" style={{ width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                <strong className="card-title-row" onClick={() => toggleCard(`o-${m.id}`)} style={{ display: 'block', cursor: 'pointer' }}>{openCards.has(`o-${m.id}`) ? '▾' : '▸'} 🛒 Pedido #{m.id}{m.customer_name ? ` — ${m.customer_name}` : ''}</strong>
                <span>{m.customer_phone}</span>
                <span className={`order-badge order-${m.status}`}>{m.status}</span>
                <span>Pedido: {new Date(m.created_at).toLocaleDateString()}</span>
                {m.fecha_pago && <span>Pagado: {new Date(m.fecha_pago).toLocaleDateString()}</span>}
                {m.fecha_entrega && <span>Entregado: {new Date(m.fecha_entrega).toLocaleDateString()}</span>}
                <FechasPrevistas
                  entrega={m.entrega_para} cobro={m.cobro_para}
                  entregado={entregadoDe(m)} pagado={pagadoDe(m)}
                  onChange={(campo, valor) => updateFechaPrevista('orders', m, campo, valor)}
                />

                {(() => {
                  const { subtotal, items, total } = orderProration(m)
                  return (
                    <>
                      <p style={{ fontSize: '0.7rem', color: '#8a8a7a', margin: '8px 0 2px', textAlign: 'center' }}>◀ Deslizá la tabla para ver más columnas ▶</p>
                      <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', marginTop: 2, borderRadius: 8, border: '1px solid #ddd', boxShadow: '0 1px 2px rgba(0,0,0,0.06)', boxSizing: 'border-box' }}>
                        <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 420, fontSize: 11 }}>
                          <thead>
                            <tr style={{ background: '#f3ecdd' }}>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Foto</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'normal', maxWidth: 100, wordBreak: 'break-word' }}>Nombre</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Cant</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Unit</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Tot</th>
                              <th title="Precio por unidad con el envío y los varios ya repartidos" style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>P.Pror.</th>
                              <th style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {items.map(it => (
                              <tr key={it.id}>
                                <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>{it._plant?.image_url ? <img src={it._plant.image_url} alt={it._plant.name} style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 3 }} /> : '—'}</td>
                                <td style={{ padding: 2, border: '1px solid #ddd', whiteSpace: 'normal', maxWidth: 100, wordBreak: 'break-word' }}>{it._plant ? it._plant.name : 'Planta'}</td>
                                <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'center', whiteSpace: 'nowrap' }}>{it.quantity}</td>
                                <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${it._unitPrice.toFixed(2)}</td>
                                <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${it._value.toFixed(2)}</td>
                                <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${(Number(it.quantity) > 0 ? it._lineTotal / Number(it.quantity) : 0).toFixed(2)}</td>
                                <td style={{ padding: 2, border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${it._lineTotal.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Subtotal</td><td colSpan={3} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}>${subtotal.toFixed(2)}</td></tr>
                            <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 1</td><td colSpan={3} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" step="0.01" defaultValue={m.envio1 || 0} onBlur={e => updateOrderExtra(m, 'envio1', e.target.value)} style={{ width: 70, fontSize: 11 }} /></td></tr>
                            <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Envío 2</td><td colSpan={3} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" step="0.01" defaultValue={m.envio2 || 0} onBlur={e => updateOrderExtra(m, 'envio2', e.target.value)} style={{ width: 70, fontSize: 11 }} /></td></tr>
                            <tr><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}>Varios</td><td colSpan={3} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" step="0.01" defaultValue={m.varios || 0} onBlur={e => updateOrderExtra(m, 'varios', e.target.value)} style={{ width: 70, fontSize: 11 }} /></td></tr>
                            <tr style={{ background: '#f3ecdd' }}><td colSpan={4} style={{ padding: '3px 2px', border: '1px solid #ddd', whiteSpace: 'nowrap' }}><strong>Total</strong></td><td colSpan={3} style={{ padding: '3px 2px', border: '1px solid #ddd', textAlign: 'right', whiteSpace: 'nowrap' }}><strong>${total.toFixed(2)}</strong></td></tr>
                          </tfoot>
                        </table>
                      </div>

                      <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                        <div className="admin-item-actions" style={{ flex: '1 1 auto', margin: 0 }}>
                          <StatusChecklist
                            steps={[{ key: 'pedido', label: 'Pedido' }, { key: 'pagado', label: 'Pagado' }, { key: 'entregado', label: 'Entregado' }]}
                            values={{ pedido: true, pagado: pagadoDe(m), entregado: entregadoDe(m) }}
                            onToggle={(flag, val) => toggleOrderFlag(m, flag, val)}
                            disabled={approvingIds.includes(m.id)}
                            anticipo={Number(m.anticipo) || 0}
                            onAnticipoSave={val => updateOrderAnticipo(m, val)}
                          />
                        </div>
                        <div style={{ position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => setShareOrderMenuId(shareOrderMenuId === m.id ? null : m.id)}
                            aria-label="Compartir factura"
                            style={{ background: '#fff', color: '#4a5d3a', border: '1px solid #4a5d3a', padding: '10px 14px', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="18" cy="5" r="3" />
                              <circle cx="6" cy="12" r="3" />
                              <circle cx="18" cy="19" r="3" />
                              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                            </svg>
                          </button>
                          {shareOrderMenuId === m.id && (
                            <div style={{ position: 'absolute', right: 0, bottom: '110%', background: '#fff', border: '1px solid #ddd', borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.18)', overflow: 'hidden', zIndex: 5, minWidth: 170 }}>
                              <button
                                type="button"
                                onClick={() => { shareOrderInvoiceImage(m, items, subtotal, total); setShareOrderMenuId(null) }}
                                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: '#fff', border: 'none', borderBottom: '1px solid #eee', fontSize: '0.85rem', color: '#4a5d3a', fontWeight: 600, boxSizing: 'border-box' }}
                              >
                                📷 Enviar como foto
                              </button>
                              <button
                                type="button"
                                onClick={() => { sendOrderInvoiceWhatsApp(m, items, subtotal, total); setShareOrderMenuId(null) }}
                                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: '#fff', border: 'none', borderBottom: '1px solid #eee', fontSize: '0.85rem', color: '#25D366', fontWeight: 600, boxSizing: 'border-box' }}
                              >
                                💬 WhatsApp
                              </button>
                              <button
                                type="button"
                                onClick={() => { downloadOrderInvoicePDF(m, items, subtotal, total); setShareOrderMenuId(null) }}
                                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: '#fff', border: 'none', fontSize: '0.85rem', color: '#4a5d3a', fontWeight: 600, boxSizing: 'border-box' }}
                              >
                                ⬇️ Descargar PDF
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )
                })()}
              </div>
            </div>
          ) : (
            <div key={`d-${m.id}`} className="admin-item">
              <div className="admin-item-info">
                <strong>{m.motivo === 'Venta manual (con precio)' ? '🛒' : m.motivo === 'Regalo / Obsequio' ? '🎁' : '🥀'} {m.plant_name}</strong>
                <span>{m.motivo}</span>
                <span>Registrado: {new Date(m.created_at).toLocaleDateString()}</span>
                <span>Cantidad: -{m.quantity}</span>
                {m.motivo === 'Venta manual (con precio)' && (
                  <>
                    <span>Precio unit.: ${Number(m.unit_price || 0).toFixed(2)}</span>
                    <span><strong>Total: ${(Number(m.unit_price || 0) * Number(m.quantity)).toFixed(2)}</strong></span>
                  </>
                )}
              </div>
            </div>
          )
        ))}
      </div>
    </>
  )
}
