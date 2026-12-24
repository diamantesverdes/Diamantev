// Copia local (IndexedDB) de los datos de Diamantev, para abrir la app al instante.
// La copia queda solo en este celular y se borra al cerrar sesión.
const DB = 'diamantev-cache'
const STORE = 'kv'

function abrir() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export async function guardarCache(clave, valor) {
  try {
    const db = await abrir()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(valor, clave)
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (e) { /* si falla, la app funciona igual sin copia */ }
}

export async function leerCache(clave) {
  try {
    const db = await abrir()
    const v = await new Promise((resolve, reject) => {
      const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(clave)
      rq.onsuccess = () => resolve(rq.result)
      rq.onerror = () => reject(rq.error)
    })
    db.close()
    return v || null
  } catch (e) { return null }
}

export async function borrarCache(clave) {
  try {
    const db = await abrir()
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(clave)
      tx.oncomplete = resolve
      tx.onerror = resolve
    })
    db.close()
  } catch (e) { /* nada que borrar */ }
}

// ¿El teléfono ya tiene una sesión de Supabase guardada? (así no hay que esperar a revisarla)
export function haySesionGuardada() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token') && localStorage.getItem(k)) return true
    }
  } catch (e) { /* sin acceso al almacenamiento */ }
  return false
}
