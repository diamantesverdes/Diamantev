// ---------- Videos por enlace (Google Drive, YouTube…): no ocupan el almacenamiento de Supabase ----------
function bloqueVideo(file) {
  const at = new Date().toISOString()
  return typeof file === 'string' ? { type: 'video', url: file, link: true, at } : { type: 'video', file, at }
}

function agregarEnlaceVideo(guardar) {
  const url = (window.prompt('Pega el enlace del video (Google Drive, YouTube, etc.).\nEn Google Drive: Compartir → "Cualquier persona con el enlace".', '') || '').trim()
  if (!url) return
  if (!/^https?:\/\//i.test(url)) { alert('El enlace debe empezar con https://'); return }
  guardar(url)
}

// Un video guardado en Supabase se reproduce aquí; un enlace externo se muestra como botón que lo abre.
function NoteVideo({ src, className, style }) {
  const esEnlace = src && !/\/storage\/v1\/object\//.test(String(src)) && /^https?:/i.test(String(src)) && !/\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(src))
  if (esEnlace) {
    return (
      <a href={src} target="_blank" rel="noopener noreferrer"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#eef5e6', border: '1px solid #b9d3a3', borderRadius: 10, color: '#3b3b32', textDecoration: 'none', fontWeight: 600, maxWidth: '100%', boxSizing: 'border-box' }}>
        ▶️ Ver video <span style={{ fontWeight: 400, fontSize: 12, color: '#7a7060', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(src).replace(/^https?:\/\//, '').slice(0, 40)}</span>
      </a>
    )
  }
  return <video src={src} className={className} style={style} controls playsInline preload="metadata" />
}

export { bloqueVideo, agregarEnlaceVideo, NoteVideo }
