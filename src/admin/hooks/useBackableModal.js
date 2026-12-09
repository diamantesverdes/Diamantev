import { useEffect, useRef } from 'react'

// ---------- Botón "Atrás" del celular: cerrar pantallas/modales en vez de salir de la app ----------
// Cada vez que se abre una pantalla o modal "cerrable con Atrás", se agrega una entrada
// al historial del navegador. Cuando el usuario toca Atrás, en vez de salir de la app
// (porque React no usa páginas reales), cerramos lo último que se abrió. Si hay varias
// cosas abiertas a la vez (ej. Filtros y, dentro, el selector de categoría), Atrás cierra
// primero la de más arriba, como en una app nativa.
let backStack = []

let backPopstateAttached = false

function attachBackPopstateOnce() {
  if (backPopstateAttached) return
  backPopstateAttached = true
  window.addEventListener('popstate', () => {
    const top = backStack.pop()
    if (top) top.onClose()
  })
}

function useBackableModal(isOpen, onClose) {
  const idRef = useRef(null)
  if (idRef.current === null) idRef.current = Math.random().toString(36).slice(2)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const wasOpenRef = useRef(false)

  useEffect(() => { attachBackPopstateOnce() }, [])

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      window.history.pushState({ __backModal: idRef.current }, '')
      backStack.push({ id: idRef.current, onClose: () => onCloseRef.current() })
      wasOpenRef.current = true
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false
      const idx = backStack.findIndex(e => e.id === idRef.current)
      if (idx !== -1) {
        // Seguía en la pila: se cerró desde la propia UI (✕, "Cancelar", tocar afuera),
        // no por el botón Atrás.
        const isTop = idx === backStack.length - 1
        if (isTop) {
          // Dejamos que el propio evento popstate (disparado por history.back()) sea el
          // único que la saca de la pila — si la sacábamos nosotros de una y ADEMÁS
          // esperábamos el popstate, el popstate terminaba sacando la SIGUIENTE entrada
          // (la de otro modal todavía abierto) por error.
          window.history.back()
        } else {
          // Se cerró fuera de orden (no es la de más arriba): la sacamos directo,
          // sin tocar el historial, para no arrastrar a la que sigue abierta.
          backStack.splice(idx, 1)
        }
      }
    }
  }, [isOpen])
}

export { backStack, backPopstateAttached, attachBackPopstateOnce, useBackableModal }
