export default function CategoriasView(props) {
  const {
    addCategory, categories, categoriesSearch, deleteCategory, newCatEmoji, newCatName,
    newCatParentId, optFotos, optFotosCancel, optimizarFotosAntiguas, setCategoriesSearch,
    setNewCatEmoji, setNewCatName, setNewCatParentId, updateCategoryEmoji,
    updateCategoryName, updateCategoryParent, uploadCategoryImage,
  } = props

  return (
    <>
      <div className="admin-form" style={{ marginBottom: 14 }}>
        <h3>🗜️ Optimizar fotos antiguas</h3>
        <p style={{ fontSize: 13, margin: '0 0 8px', color: '#5a5040' }}>
          Reduce el peso de las fotos que ya subiste (las nuevas ya se optimizan solas) para ahorrar almacenamiento. Se sobrescriben en el mismo archivo, así que las fotos se siguen viendo igual en toda la app. No se pueden recuperar las originales: haz primero la prueba.
        </p>
        <div className="admin-item-actions">
          <button type="button" disabled={optFotos.corriendo} onClick={() => optimizarFotosAntiguas(5)}>🧪 Probar con 5 fotos</button>
          <button type="button" disabled={optFotos.corriendo} onClick={() => optimizarFotosAntiguas(0)}>🗜️ Optimizar todas</button>
          {optFotos.corriendo && <button type="button" className="danger" onClick={() => { optFotosCancel.current = true }}>⏹️ Detener</button>}
        </div>
        {optFotos.texto && <p style={{ fontSize: 12.5, margin: '8px 0 0', wordBreak: 'break-word' }}>{optFotos.texto}</p>}
      </div>
      <form className="admin-form" onSubmit={addCategory}>
        <h3>Agregar categoría nueva</h3>
        <input placeholder="Nombre de la categoría" value={newCatName} onChange={e => setNewCatName(e.target.value)} />
        <input placeholder="Emoji (ej: 🌷)" value={newCatEmoji} onChange={e => setNewCatEmoji(e.target.value)} />
        <select value={newCatParentId} onChange={e => setNewCatParentId(e.target.value)}>
          <option value="">Sin agrupar (categoría normal)</option>
          {categories.filter(c => !c.parent_id).map(c => (
            <option key={c.id} value={c.id}>Agrupar dentro de: {c.emoji} {c.name}</option>
          ))}
        </select>
        <button type="submit">Agregar categoría</button>
      </form>
      <input
        className="order-search"
        placeholder="Buscar categoría por nombre..."
        value={categoriesSearch}
        onChange={e => setCategoriesSearch(e.target.value)}
      />
      <div className="admin-list">
        {categories
          .filter(c => !c.parent_id)
          .filter(parentCat =>
            parentCat.name.toLowerCase().includes(categoriesSearch.trim().toLowerCase()) ||
            categories.some(child => child.parent_id === parentCat.id && child.name.toLowerCase().includes(categoriesSearch.trim().toLowerCase()))
          )
          .map(c => {
            const children = categories.filter(child => child.parent_id === c.id)
            return (
              <div key={c.id}>
                <div className="admin-item">
                  {c.image_url ? <img src={c.image_url} alt={c.name} /> : <div className="no-img-sm">{c.emoji}</div>}
                  <div className="admin-item-info">
                    <input defaultValue={c.name} onBlur={e => updateCategoryName(c.id, e.target.value)} style={{ fontWeight: 'bold', fontSize: '1rem', width: '100%', boxSizing: 'border-box' }} />
                    <label>Emoji: <input defaultValue={c.emoji} onBlur={e => updateCategoryEmoji(c.id, e.target.value)} style={{ width: 50 }} /></label>
                    <label className="file-label" title="Subir imagen de categoría" style={{ background: 'transparent', color: 'inherit', border: '1px solid #ccc', display: 'inline-block' }}>
                      📷 Imagen
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={e => { uploadCategoryImage(c.id, e.target.files[0]); e.target.value = '' }}
                      />
                    </label>
                    <button type="button" className="danger" onClick={() => deleteCategory(c.id)} style={{ marginLeft: 6 }}>🗑️ Borrar</button>
                    {children.length > 0 ? (
                      <p style={{ fontSize: 12, color: '#7a7060', margin: '4px 0 0' }}>
                        📁 Agrupa: {children.map(ch => ch.name).join(', ')} — no se puede asignar directo a una planta
                      </p>
                    ) : (
                      <label>Grupo:
                        <select value="" onChange={e => updateCategoryParent(c.id, e.target.value)}>
                          <option value="">Sin agrupar</option>
                          {categories.filter(x => !x.parent_id && x.id !== c.id).map(x => (
                            <option key={x.id} value={x.id}>{x.emoji} {x.name}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </div>
                {children
                  .filter(child => categoriesSearch.trim() === '' || child.name.toLowerCase().includes(categoriesSearch.trim().toLowerCase()))
                  .map(child => (
                    <div key={child.id} className="admin-item" style={{ marginLeft: 24, borderLeft: '2px solid #E8DFC8' }}>
                      {child.image_url ? <img src={child.image_url} alt={child.name} /> : <div className="no-img-sm">{child.emoji}</div>}
                      <div className="admin-item-info">
                        <input defaultValue={child.name} onBlur={e => updateCategoryName(child.id, e.target.value)} style={{ fontWeight: 'bold', fontSize: '1rem', width: '100%', boxSizing: 'border-box' }} />
                        <label>Emoji: <input defaultValue={child.emoji} onBlur={e => updateCategoryEmoji(child.id, e.target.value)} style={{ width: 50 }} /></label>
                        <label className="file-label" title="Subir imagen de categoría" style={{ background: 'transparent', color: 'inherit', border: '1px solid #ccc', display: 'inline-block' }}>
                          📷 Imagen
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={e => { uploadCategoryImage(child.id, e.target.files[0]); e.target.value = '' }}
                          />
                        </label>
                        <label>Grupo:
                          <select value={child.parent_id || ''} onChange={e => updateCategoryParent(child.id, e.target.value)}>
                            <option value="">Sin agrupar</option>
                            {categories.filter(x => !x.parent_id && x.id !== child.id).map(x => (
                              <option key={x.id} value={x.id}>{x.emoji} {x.name}</option>
                            ))}
                          </select>
                        </label>
                        <button type="button" className="danger" onClick={() => deleteCategory(child.id)} style={{ marginLeft: 6 }}>🗑️ Borrar</button>
                      </div>
                    </div>
                  ))}
              </div>
            )
          })}
      </div>
    </>
  )
}
