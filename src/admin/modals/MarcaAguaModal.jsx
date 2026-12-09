import { createPortal } from 'react-dom'
import { MW_MAX } from '../utils/marcaAgua'

export default function MarcaAguaModal(props) {
  const {
    agregarFotosMarcaAgua, borrarFotosMarcaAgua, compartirFotosMarcaAgua, marcaAguaBusy,
    marcaAguaItems, marcaAguaOpen, marcaAguaSel, setMarcaAguaOpen, setMarcaAguaSel,
  } = props

  return (
    marcaAguaOpen && createPortal(
      <div onClick={() => setMarcaAguaOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
        <div onClick={e => e.stopPropagation()} style={{ background: '#FBF6EC', width: '100%', maxWidth: 560, maxHeight: '92vh', overflowY: 'auto', borderRadius: '16px 16px 0 0', padding: 16, boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ fontSize: 18 }}>💧 Marca de agua</strong>
            <button type="button" aria-label="Cerrar" onClick={() => setMarcaAguaOpen(false)} style={{ border: 'none', background: 'none', boxShadow: 'none', fontSize: 22, cursor: 'pointer' }}>✕</button>
          </div>
          <p style={{ margin: '0 0 10px', fontSize: 13, color: '#6b5a45' }}>
            Sube hasta {MW_MAX} fotos, compártelas con la marca DIAMANTEV y bórralas cuando ya no las necesites. Se guardan solo en este celular, no usan espacio de la app.
          </p>
          <label className="file-label" style={{ display: 'inline-block', background: 'transparent', color: 'inherit', border: '1px solid #ccc', cursor: marcaAguaBusy ? 'default' : 'pointer', opacity: marcaAguaBusy ? 0.6 : 1 }}>
            {marcaAguaBusy ? 'Procesando...' : `➕ Agregar fotos (${marcaAguaItems.length}/${MW_MAX})`}
            <input type="file" accept="image/*" multiple disabled={marcaAguaBusy} onChange={agregarFotosMarcaAgua} style={{ display: 'none' }} />
          </label>
          {marcaAguaItems.length === 0 ? (
            <p style={{ marginTop: 14, fontSize: 13, color: '#8a7d68' }}>Todavía no hay fotos. Toca “Agregar fotos” y elige de tu galería.</p>
          ) : (
            <>
              <p style={{ margin: '12px 0 6px', fontSize: 12, color: '#7a7060' }}>Toca una foto para seleccionarla.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {marcaAguaItems.map(it => {
                  const sel = marcaAguaSel.has(it.id)
                  return (
                    <div key={it.id} style={{ position: 'relative', aspectRatio: '1 / 1', borderRadius: 10, overflow: 'hidden', border: sel ? '3px solid #6E8161' : '1px solid #ddd', boxSizing: 'border-box' }}>
                      <img src={it.url} alt="" onClick={() => setMarcaAguaSel(prev => { const n = new Set(prev); if (n.has(it.id)) n.delete(it.id); else n.add(it.id); return n })} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'pointer' }} />
                      {sel && <span style={{ position: 'absolute', top: 4, left: 4, background: '#6E8161', color: '#fff', borderRadius: 10, padding: '0 6px', fontSize: 12 }}>✓</span>}
                      <button type="button" aria-label="Borrar foto" onClick={() => borrarFotosMarcaAgua([it.id])} style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, minHeight: 0, padding: 0, borderRadius: 13, border: 'none', background: 'rgba(0,0,0,0.55)', color: '#fff', fontSize: 13, cursor: 'pointer', boxShadow: 'none' }}>🗑</button>
                    </div>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <button type="button" className="save-note-btn-inline" disabled={marcaAguaBusy || marcaAguaSel.size === 0} onClick={() => compartirFotosMarcaAgua(marcaAguaItems.filter(x => marcaAguaSel.has(x.id)))}>
                  {marcaAguaBusy ? 'Preparando...' : `📲 Compartir con marca (${marcaAguaSel.size})`}
                </button>
                <button type="button" onClick={() => setMarcaAguaSel(marcaAguaSel.size === marcaAguaItems.length ? new Set() : new Set(marcaAguaItems.map(x => x.id)))} style={{ border: '1px solid #ccc', background: 'transparent', boxShadow: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}>
                  {marcaAguaSel.size === marcaAguaItems.length ? 'Quitar selección' : 'Seleccionar todas'}
                </button>
                <button type="button" onClick={() => { if (confirm(`¿Borrar ${marcaAguaItems.length} foto(s) de esta lista?`)) borrarFotosMarcaAgua(marcaAguaItems.map(x => x.id)) }} style={{ border: '1px solid #c99', background: 'transparent', color: '#a33', boxShadow: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}>
                  🗑 Borrar todas
                </button>
              </div>
            </>
          )}
        </div>
      </div>,
      document.body
    )
  ) || null
}
