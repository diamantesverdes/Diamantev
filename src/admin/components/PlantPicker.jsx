import { compararPlantasNumeradas } from '../utils/plantas'

function PlantPicker({ list, selectedId, onSelect }) {
  return (
    <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid #ccc', borderRadius: 8, marginBottom: 8, background: '#fff' }}>
      {list.length === 0 && <p className="status-msg" style={{ padding: 8, margin: 0 }}>Sin resultados</p>}
      {[...list].sort(compararPlantasNumeradas).map(p => (
        <div
          key={p.id}
          onClick={() => onSelect(p.id)}
          style={{
            padding: '10px 10px',
            cursor: 'pointer',
            background: selectedId === p.id ? '#e8dfc8' : 'transparent',
            borderBottom: '1px solid #eee',
            fontWeight: selectedId === p.id ? 'bold' : 'normal',
          }}
        >
          {selectedId === p.id ? '✓ ' : ''}{p.name}
        </div>
      ))}
    </div>
  )
}

export { PlantPicker }
