import { createPortal } from 'react-dom'
import { NoteVideo, agregarEnlaceVideo } from '../components/NoteVideo'
import { formatBlockDate } from '../utils/formato'

export default function PlantNoteModal(props) {
  const {
    cancelEditPlantNoteBlock, commitPlantNoteText, currentNotePlantId, deletePlantNoteBlock,
    editingPlantNoteId, insertPhotoBlockToPlantNote, insertVideoBlockToPlantNote,
    isDictatingPlantNote, plantNoteBlocks, plantNoteCurrentText, plantNoteEditIndex,
    plantNoteEditText, plantNoteModalOpen, plantNotes, plants, removeLastPlantNoteBlock,
    saveEditPlantNoteBlock, savePlantNote, savingPlantNote, setEditingPlantNoteId,
    setPlantNoteCurrentText, setPlantNoteEditText, setPlantNoteModalOpen, sharePlantNote,
    sharingNotes, startEditPlantNoteBlock, togglePlantNoteDictation,
  } = props

  return (
    plantNoteModalOpen && createPortal(
      <div className="admin-sheet-overlay" style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="free-note-modal" onClick={e => e.stopPropagation()}>
          <div className="free-note-modal-header">
            <h4>{editingPlantNoteId ? 'Editar nota' : 'Nota'} — {plants.find(p => p.id === currentNotePlantId)?.name || ''}</h4>
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => {
                const hasUnsaved = plantNoteCurrentText.trim().length > 0
                if (hasUnsaved && !confirm('¿Cerrar sin guardar? Perderás lo que escribiste.')) return
                setPlantNoteModalOpen(false)
                setEditingPlantNoteId(null)
              }}
            >✕</button>
          </div>
          <div className="free-note-sheet">
            {plantNoteBlocks.map((b, i) => (
              <div key={i} className="note-sheet-block">
                {(b.at || b.type === 'text') && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#8a8a7a', marginBottom: 2 }}>
                    <span>{formatBlockDate(b.at)}{b.editedAt ? ' · editado' : ''}</span>
                    <span style={{ display: 'flex', gap: 8 }}>
                      {b.type === 'text' && plantNoteEditIndex !== i && (
                        <button type="button" onClick={() => startEditPlantNoteBlock(i)} style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, color: '#4a5d3a', cursor: 'pointer' }}>✏️ Editar</button>
                      )}
                      <button type="button" onClick={() => deletePlantNoteBlock(i)} style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, color: '#b03434', cursor: 'pointer' }}>🗑</button>
                    </span>
                  </div>
                )}
                {b.type === 'text' && plantNoteEditIndex === i ? (
                  <div>
                    <textarea className="note-sheet-textarea" value={plantNoteEditText} onChange={e => setPlantNoteEditText(e.target.value)} rows={3} autoFocus />
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button type="button" onClick={saveEditPlantNoteBlock}>💾 Guardar</button>
                      <button type="button" onClick={cancelEditPlantNoteBlock}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <>
                    {b.type === 'text' && <p>{b.content}</p>}
                    {b.type === 'photo' && <img src={b.url || URL.createObjectURL(b.file)} alt="" className="note-sheet-photo" />}
                    {b.type === 'video' && (
                      <NoteVideo src={b.url || URL.createObjectURL(b.file)} className="note-video" />
                    )}
                  </>
                )}
              </div>
            ))}
            <textarea
              className="note-sheet-textarea"
              placeholder={plantNoteBlocks.length > 0 ? 'Sigue escribiendo...' : 'Escribe una nota para esta planta...'}
              rows={plantNoteBlocks.length > 0 ? 2 : 4}
              value={plantNoteCurrentText}
              onChange={e => setPlantNoteCurrentText(e.target.value)}
              autoFocus
            />
            {plantNoteCurrentText.trim() && (
              <button type="button" className="icon-btn-text" onClick={commitPlantNoteText} style={{ alignSelf: 'flex-start', marginBottom: 6 }}>
                ➕ Agregar como entrada de hoy
              </button>
            )}
            <div className="note-sheet-toolbar">
              <label className="icon-btn" title="Elegir foto de galería">
                🖼️
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={e => { insertPhotoBlockToPlantNote(e.target.files); e.target.value = '' }}
                />
              </label>
              <label className="icon-btn" title="Tomar foto">
                📷
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={e => { insertPhotoBlockToPlantNote(e.target.files[0]); e.target.value = '' }}
                />
              </label>
              <button type="button" className="icon-btn" title="Pegar enlace de video (Google Drive, YouTube)" onClick={() => agregarEnlaceVideo(insertVideoBlockToPlantNote)}>🔗🎥</button>
              <button
                type="button"
                className="icon-btn"
                title={isDictatingPlantNote ? 'Detener dictado' : 'Dictar por voz'}
                onClick={togglePlantNoteDictation}
                style={isDictatingPlantNote ? { background: '#D32F2F', color: '#fff', borderRadius: '50%' } : undefined}
              >
                {isDictatingPlantNote ? '⏹️' : '🎤'}
              </button>
              {plantNoteBlocks.length > 0 && (
                <button type="button" className="icon-btn-text" onClick={removeLastPlantNoteBlock}>Deshacer</button>
              )}
              {editingPlantNoteId && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Compartir por WhatsApp"
                  disabled={sharingNotes}
                  onClick={() => sharePlantNote(plantNotes.find(n => n.id === editingPlantNoteId))}
                >
                  📲
                </button>
              )}
              <button type="button" className="save-note-btn-inline" onClick={savePlantNote} disabled={savingPlantNote}>
                {savingPlantNote ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    )
  ) || null
}
