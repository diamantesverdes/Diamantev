import { createPortal } from 'react-dom'
import { NoteVideo, agregarEnlaceVideo } from '../components/NoteVideo'
import { formatBlockDate } from '../utils/formato'

export default function CategoryNoteModal(props) {
  const {
    cancelEditCategoryNoteBlock, categories, categoryNoteBlocks, categoryNoteCategoryId,
    categoryNoteCurrentText, categoryNoteEditIndex, categoryNoteEditText,
    categoryNoteModalOpen, commitCategoryNoteText, deleteCategoryNoteBlock,
    editingCategoryNoteId, insertPhotoBlockToCategoryNote, insertVideoBlockToCategoryNote,
    isDictatingCategoryNote, removeLastCategoryNoteBlock, saveCategoryNote,
    saveEditCategoryNoteBlock, savingCategoryNote, setCategoryNoteCategoryId,
    setCategoryNoteCurrentText, setCategoryNoteEditText, setCategoryNoteModalOpen,
    startEditCategoryNoteBlock, toggleCategoryNoteDictation,
  } = props

  return (
    categoryNoteModalOpen && createPortal(
      <div className="admin-sheet-overlay" style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="free-note-modal" onClick={e => e.stopPropagation()}>
          <div className="free-note-modal-header">
            <h4>{editingCategoryNoteId ? 'Editar nota' : 'Nueva nota'}</h4>
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => {
                const hasUnsaved = categoryNoteCurrentText.trim().length > 0
                if (hasUnsaved && !confirm('¿Salir sin guardar el texto que estabas escribiendo?')) return
                setCategoryNoteModalOpen(false)
              }}
            >✕</button>
          </div>
          <div className="free-note-sheet">
            <select value={categoryNoteCategoryId} onChange={e => setCategoryNoteCategoryId(e.target.value)} style={{ marginBottom: 8 }}>
              <option value="">📝 General (sin categoría)</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
            </select>
            {categoryNoteBlocks.map((b, i) => (
              <div key={i} className="note-sheet-block">
                {(b.at || b.type === 'text') && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#8a8a7a', marginBottom: 2 }}>
                    <span>{formatBlockDate(b.at)}{b.editedAt ? ' · editado' : ''}</span>
                    <span style={{ display: 'flex', gap: 8 }}>
                      {b.type === 'text' && categoryNoteEditIndex !== i && (
                        <button type="button" onClick={() => startEditCategoryNoteBlock(i)} style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, color: '#4a5d3a', cursor: 'pointer' }}>✏️ Editar</button>
                      )}
                      <button type="button" onClick={() => deleteCategoryNoteBlock(i)} style={{ border: 'none', background: 'none', boxShadow: 'none', padding: 0, color: '#b03434', cursor: 'pointer' }}>🗑</button>
                    </span>
                  </div>
                )}
                {b.type === 'text' && categoryNoteEditIndex === i ? (
                  <div>
                    <textarea className="note-sheet-textarea" value={categoryNoteEditText} onChange={e => setCategoryNoteEditText(e.target.value)} rows={3} autoFocus />
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button type="button" onClick={saveEditCategoryNoteBlock}>💾 Guardar</button>
                      <button type="button" onClick={cancelEditCategoryNoteBlock}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <>
                    {b.type === 'text' && <p>{b.content}</p>}
                    {b.type === 'photo' && <img src={b.file ? URL.createObjectURL(b.file) : b.url} alt="" className="note-sheet-photo" />}
                    {b.type === 'video' && <NoteVideo src={b.file ? URL.createObjectURL(b.file) : b.url} className="note-video" />}
                  </>
                )}
              </div>
            ))}
            <textarea
              className="note-sheet-textarea"
              placeholder={categoryNoteBlocks.length > 0 ? 'Sigue escribiendo...' : 'Escribe la nota...'}
              rows={categoryNoteBlocks.length > 0 ? 3 : 5}
              value={categoryNoteCurrentText}
              onChange={e => setCategoryNoteCurrentText(e.target.value)}
              autoFocus
            />
            {categoryNoteCurrentText.trim() && (
              <button type="button" className="icon-btn-text" onClick={commitCategoryNoteText} style={{ alignSelf: 'flex-start', marginBottom: 6 }}>
                ➕ Agregar como entrada de hoy
              </button>
            )}
            <div className="note-sheet-toolbar">
              <label className="icon-btn" title="Elegir fotos de galería (puedes elegir varias)">
                🖼️
                <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => { insertPhotoBlockToCategoryNote(e.target.files); e.target.value = '' }} />
              </label>
              <label className="icon-btn" title="Tomar foto">
                📷
                <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => { insertPhotoBlockToCategoryNote(e.target.files); e.target.value = '' }} />
              </label>
              <button type="button" className="icon-btn" title="Pegar enlace de video (Google Drive, YouTube)" onClick={() => agregarEnlaceVideo(insertVideoBlockToCategoryNote)}>🔗🎥</button>
              <button
                type="button"
                className="icon-btn"
                title={isDictatingCategoryNote ? 'Detener dictado' : 'Dictar por voz'}
                onClick={toggleCategoryNoteDictation}
                style={isDictatingCategoryNote ? { background: '#D32F2F', color: '#fff', borderRadius: '50%' } : undefined}
              >
                {isDictatingCategoryNote ? '⏹️' : '🎤'}
              </button>
              {categoryNoteBlocks.length > 0 && (
                <button type="button" className="icon-btn-text" onClick={removeLastCategoryNoteBlock}>Deshacer</button>
              )}
            </div>
            <button type="button" className="save-note-btn-inline" onClick={saveCategoryNote} disabled={savingCategoryNote}>
              {savingCategoryNote ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )
  ) || null
}
