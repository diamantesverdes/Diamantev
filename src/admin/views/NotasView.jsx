import { NoteVideo } from '../components/NoteVideo'
import { daysDisponible, fechaDays } from '../../buscarEnDays'
import { recorteResaltado } from '../utils/busqueda'

export default function NotasView(props) {
  const {
    categories, categoryNotes, daysError, daysResults, daysState, deleteCategoryNote,
    globalNoteSearch, lotes, noteFilterCategory, openCards, openEditCategoryNote,
    openLoteNote, openNewCategoryNote, openSbNote, plantNotes, plants, seedBatches,
    setGlobalNoteSearch, setIngresosSubTab, setNoteFilterCategory, setPhotoModalPlantId,
    setPhotoModalSection, setView, toggleCard,
  } = props

  const termRaw = globalNoteSearch.trim().toLowerCase()
  const term = termRaw.length >= 3 ? termRaw : '' // con 1 o 2 letras casi todo coincide: se espera a que haya al menos 3
  const globalResults = []
  if (term) {
    plantNotes.forEach(note => {
      ;(note.content_blocks || []).forEach(b => {
        if (b.type === 'text' && b.content.toLowerCase().includes(term)) {
          const plant = plants.find(p => p.id === note.plant_id)
          globalResults.push({
            key: `pn-${note.id}`, icon: '🪴',
            title: plant ? plant.name : 'Planta',
            snippet: recorteResaltado(b.content, term),
            onOpen: () => { setView('galeria'); setPhotoModalPlantId(note.plant_id); setPhotoModalSection('notas') },
          })
        }
      })
    })
    lotes.forEach(lote => {
      ;(lote.content_blocks || []).forEach(b => {
        if (b.type === 'text' && b.content.toLowerCase().includes(term)) {
          globalResults.push({
            key: `lt-${lote.id}`, icon: '📦',
            title: `Compra #${lote.numero}${lote.proveedor ? ` — ${lote.proveedor}` : ''}`,
            snippet: recorteResaltado(b.content, term),
            onOpen: () => { setView('ingresos'); setIngresosSubTab('compras'); openLoteNote(lote) },
          })
        }
      })
    })
    seedBatches.forEach(batch => {
      ;(batch.content_blocks || []).forEach(b => {
        if (b.type === 'text' && b.content.toLowerCase().includes(term)) {
          globalResults.push({
            key: `sb-${batch.id}`, icon: '🌰',
            title: batch.es_noid ? 'NOID' : (batch.nombre || 'Lote de semillas'),
            snippet: recorteResaltado(b.content, term),
            onOpen: () => { setView('ingresos'); setIngresosSubTab('semillas'); openSbNote(batch) },
          })
        }
      })
    })
    categoryNotes.forEach(note => {
      ;(note.content_blocks || []).forEach(b => {
        if (b.type === 'text' && b.content.toLowerCase().includes(term)) {
          const cat = categories.find(c => c.id === note.category_id)
          globalResults.push({
            key: `cn-${note.id}`, icon: '📝',
            title: cat ? `${cat.emoji} ${cat.name}` : 'General (sin categoría)',
            snippet: recorteResaltado(b.content, term),
            onOpen: () => openEditCategoryNote(note),
          })
        }
      })
    })
  }

  const filteredNotes = categoryNotes.filter(n => noteFilterCategory === 'all' || (noteFilterCategory === '__none__' ? !n.category_id : n.category_id === noteFilterCategory))
  return (
    <>
      <input
        className="order-search"
        placeholder="🔍 Buscar en todas las notas (plantas, compras, semillas, categorías y Days)..."
        value={globalNoteSearch}
        onChange={e => setGlobalNoteSearch(e.target.value)}
        style={{ marginBottom: 10 }}
      />
      {termRaw.length > 0 && termRaw.length < 3 && <p style={{ margin: '0 0 8px', color: '#7a7060', fontSize: 13 }}>Escribe al menos 3 letras para buscar.</p>}

      {term ? (
        <>
          <p style={{ margin: '0 0 8px', color: '#7a7060', fontSize: 13 }}>{globalResults.length} resultado(s)</p>
          {globalResults.length === 0 && daysResults.length === 0 && daysState !== 'buscando' && <p className="status-msg">No se encontró nada con "{globalNoteSearch}".</p>}
          <div className="admin-list">
            {globalResults.map(r => (
              <div key={r.key} className="admin-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{r.icon} {r.title}</strong>
                  <button type="button" onClick={r.onOpen}>Abrir</button>
                </div>
                <p className="task-note" style={{ margin: '4px 0 0' }}>{r.snippet}</p>
              </div>
            ))}
          </div>

          {daysDisponible && (
            <div style={{ marginTop: 14 }}>
              <p style={{ margin: '0 0 8px', color: '#7a7060', fontSize: 13, fontWeight: 700 }}>
                📓 Days {daysState === 'buscando' ? '· buscando…' : daysState === 'ok' ? `· ${daysResults.length} resultado(s)` : ''}
              </p>
              {daysState === 'error' && <p className="status-msg" style={{ fontSize: 13 }}>No se pudo consultar Days: {daysError}</p>}
              <div className="admin-list">
                {daysResults.map((r, i) => (
                  <div key={`dy-${i}`} className="admin-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <strong>{r.origen === 'nota rápida' ? '🗒️' : '📓'} {fechaDays(r.fecha)}{r.titulo ? ` — ${r.titulo}` : ''}</strong>
                    <p className="task-note" style={{ margin: '4px 0 0' }}>{recorteResaltado(r.fragmento, globalNoteSearch.trim())}</p>
                  </div>
                ))}
              </div>
              {daysState === 'ok' && daysResults.length > 0 && <p style={{ fontSize: 12, color: '#8a8a7a', margin: '6px 0 0' }}>Solo lectura. Para ver la nota completa, abre Days.</p>}
            </div>
          )}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <select value={noteFilterCategory} onChange={e => setNoteFilterCategory(e.target.value)} style={{ flex: '1 1 200px' }}>
              <option value="all">Todas las categorías</option>
              <option value="__none__">Sin categoría (generales)</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
            </select>
            <button type="button" onClick={openNewCategoryNote} style={{ background: '#4a5d3a', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: 8, fontWeight: 600 }}>
              + Nueva nota
            </button>
          </div>

          {filteredNotes.length === 0 && <p className="status-msg">No hay notas todavía.</p>}

          <div className="admin-list">
            {filteredNotes.map(note => {
              const cat = categories.find(c => c.id === note.category_id)
              return (
                <div key={note.id} className="admin-item collapsible-card" data-open={openCards.has(`n-${note.id}`) ? 'true' : 'false'} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div className="card-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong onClick={() => toggleCard(`n-${note.id}`)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: openCards.has(`n-${note.id}`) ? 'normal' : 'nowrap' }}>{openCards.has(`n-${note.id}`) ? '▾ ' : '▸ '}{cat ? `${cat.emoji} ${cat.name}` : '📝 General (sin categoría)'}{!openCards.has(`n-${note.id}`) && (() => { const t = ((note.content_blocks || []).find(b => b.type === 'text') || {}).content; return t ? ` — ${String(t).replace(/\s+/g, ' ').slice(0, 40)}${String(t).length > 40 ? '…' : ''}` : '' })()}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" onClick={() => openEditCategoryNote(note)}>✏️ Editar</button>
                      <button type="button" className="danger" onClick={() => deleteCategoryNote(note.id)}>🗑️</button>
                    </div>
                  </div>
                  <p style={{ fontSize: 12, color: '#7a7060', margin: '4px 0' }}>
                    {new Date(note.updated_at || note.created_at).toLocaleString()}
                  </p>
                  <div className="note-blocks-view">
                    {(note.content_blocks || []).map((b, i) => (
                      <div key={i}>
                        {b.type === 'text' && <p className="task-note">{b.content}</p>}
                        {b.type === 'photo' && <img src={b.url} alt="" className="note-block-photo" />}
                        {b.type === 'video' && <NoteVideo src={b.url} className="note-video" />}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
