import { useState, useEffect, Component } from 'react'
import { supabase } from './supabaseClient'
import { addToQueue, isOnline, queueLength, processQueue } from './offlineQueue'

const WHATSAPP_NUMBER = '593992734743'

// Presentación de lo que se vende (se elige en Admin > Tienda). Las semillas siempre son 'semilla'.
const PRESENTACIONES = { planta: '🪴 Planta', bulbo: '🧅 Bulbo', esqueje: '✂️ Esqueje', semilla: '🌰 Semilla' }
function presentacionLabel(p) { return PRESENTACIONES[p && p.isSeed ? 'semilla' : p && p.presentacion] || '' }
// Venta mínima: cantidad mínima que se puede pedir de una planta (por ejemplo, bulbos de 5 en 5 o más). Por defecto 1.
function minimo(p) { return Math.max(1, Math.floor(Number(p && p.venta_minima) || 1)) }
function stockLabelItem(p) { return p.stock > 0 && p.stock < minimo(p) ? `Quedan ${p.stock}: menos de la venta mínima` : stockLabel(p.stock) }
function precioLabel(p) { const n = Number(p && p.price); return n > 0 ? `$${n.toFixed(2)}` : 'Consultar precio' }

function normalizarBusqueda(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

// Colores de las flores (mismo orden que en el admin). Solo se muestran los que tengan plantas.
const PLANT_COLORS = [
  { name: 'Blanca', hex: '#F5F3EE' }, { name: 'Crema', hex: '#F0E8BE' }, { name: 'Amarilla', hex: '#F5CD28' },
  { name: 'Durazno', hex: '#F8C696' }, { name: 'Naranja', hex: '#F26E28' }, { name: 'Coral', hex: '#F06464' },
  { name: 'Rosada', hex: '#F3A5B9' }, { name: 'Magenta', hex: '#D2288C' }, { name: 'Roja', hex: '#D21E23' },
  { name: 'Vino', hex: '#96103F' }, { name: 'Lavanda', hex: '#C896D7' }, { name: 'Morada', hex: '#822896' },
  { name: 'Bicolor', hex: null },
]
function colorDotStyle(name, size = 14) {
  const c = PLANT_COLORS.find(x => x.name === name)
  return {
    display: 'inline-block', width: size, height: size, borderRadius: '50%', flexShrink: 0,
    border: '1px solid rgba(0,0,0,0.25)',
    background: !c ? '#ddd' : c.hex ? c.hex : 'linear-gradient(90deg, #fff 50%, #D2288C 50%)',
  }
}

// Reseñas de ejemplo — reemplázalas por las reales cuando las tengas
const TESTIMONIALS = [
  { name: 'Clarita C.', text: 'Las plantas llegaron hermosas y bien empacadas. ¡Superó mis expectativas!', stars: 5 },
  { name: 'Marco V.', text: 'Excelente atención por WhatsApp y variedad increíble de iris.', stars: 5 },
  { name: 'Sofía R.', text: 'Mi jardín cambió por completo desde que compro en Diamantev.', stars: 5 },
]

// De cara al cliente no se muestra el número exacto de stock, solo si hay o no.
function stockLabel(n) {
  return n > 3 ? 'Disponible' : n > 0 ? 'Últimas unidades' : 'Agotado'
}

function AppInner() {
  // view: 'home' | 'all' | 'categories' | 'plants'
  const [view, setView] = useState('all') // la página abre directo en el catálogo (el inicio queda en "Volver al inicio")
  const [plants, setPlants] = useState([])
  const [proximas, setProximas] = useState([]) // plantas del carrusel "Próximamente": solo se ven en el carrusel, no en el catálogo
  const [categories, setCategories] = useState([])
  const [selectedCategory, setSelectedCategory] = useState(null)       // usado en la vista 'plants'
  const [selectedCategoryIds, setSelectedCategoryIds] = useState([])   // usado en la vista 'all' (multi-selección)
  const [stockFilter, setStockFilter] = useState('available') // 'all' | 'available' | 'sale'
  const [colorFilter, setColorFilter] = useState('all') // 'all' | nombre de color
  const [cart, setCart] = useState([])
  const [showCart, setShowCart] = useState(false)
  const [favorites, setFavorites] = useState([])
  const [showFavorites, setShowFavorites] = useState(false)
  const [loading, setLoading] = useState(true)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [detailPlant, setDetailPlant] = useState(null)
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false)
  const [carouselIndex, setCarouselIndex] = useState(0)
  const [heroIndex, setHeroIndex] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [sharedMode, setSharedMode] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('shared') === '1') setSharedMode(true)
  }, [])

  useEffect(() => { loadData() }, [sharedMode])

  useEffect(() => {
    queueLength().then(setPendingCount)
    function handleOnline() { syncOfflineQueue() }
    window.addEventListener('online', handleOnline)
    if (isOnline()) syncOfflineQueue()
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  async function syncOfflineQueue() {
    if (!isOnline()) return
    const len = await queueLength()
    if (len === 0) return
    setSyncing(true)
    await processQueue({
      order: async (payload) => {
        // La venta se crea con una función segura de Supabase: el cliente puede crear su pedido pero no leer los de otros
        const { data: loteData, error } = await supabase.rpc('crear_pedido_tienda', { p_cliente: `${payload.customer_name} (${payload.customer_phone})` })
        const lote = Array.isArray(loteData) ? loteData[0] : loteData
        if (error || !lote) throw error || new Error('No se creó la venta')
        const items = payload.items.map(i => ({
          plant_id: i.isSeed ? null : i.id, seed_batch_id: i.isSeed ? i.seedBatchId : null, plant_name: i.name, quantity: i.quantity,
          motivo: 'Venta manual (con precio)', unit_price: i.price, lote_id: lote.id, status: 'pedido',
        }))
        await supabase.from('decrementos').insert(items)
        for (const item of payload.items) {
          if (item.isSeed) {
            await supabase.rpc('descontar_stock_semillas', { p_id: item.seedBatchId, p_qty: item.quantity })
            continue
          }
          // El stock se descuenta con una función segura en Supabase (la tienda no tiene permiso para editar plantas)
          await supabase.rpc('descontar_stock_planta', { p_id: String(item.id), p_qty: item.quantity })
        }
      },
    })
    setPendingCount(await queueLength())
    setSyncing(false)
    loadData()
  }

  async function loadData() {
    setLoading(true)
    // La tienda y el link compartido (?shared=1) son lo mismo: solo las plantas que el administrador
    // puso en la tienda (Galería > Tienda Cliente).
    // Siempre se piden los datos frescos a Supabase. Solo si NO hay conexión (o falla) se usa la
    // última copia guardada en el celular, para que la tienda siga abriendo sin internet.
    let cats = null, pls0 = null, sds = null
    try {
      const [catsRes, plsRes, sdsRes] = await Promise.all([
        supabase.from('categories').select('*').order('name'),
        supabase.from('plants').select('*').order('name').eq('marcado_cliente', true),
        supabase.from('seed_batches_public').select('*'),
      ])
      if (!catsRes.error && !plsRes.error) {
        cats = catsRes.data
        pls0 = plsRes.data
        sds = sdsRes.error ? [] : sdsRes.data
        try { localStorage.setItem('diamantev_catalogo_v1', JSON.stringify({ cats, pls0, sds })) } catch {}
      }
    } catch {}
    if (!pls0) {
      try {
        const saved = JSON.parse(localStorage.getItem('diamantev_catalogo_v1'))
        if (saved) { cats = saved.cats; pls0 = saved.pls0; sds = saved.sds }
      } catch {}
    }
    // De cara al cliente, "stock" siempre es lo Disponible (stock_disponible); el total real del jardín
    // se guarda en stock_total, solo para poder descontarlo correctamente al vender.
    const pls = (pls0 || []).map(p => ({ ...p, stock_total: p.stock, stock: Number(p.stock_disponible ?? p.stock) || 0 }))
    // Semillas marcadas para cliente (vista pública seed_batches_public). Si la vista aún no existe, simplemente no se muestran.
    let seedItems = []
    {
      seedItems = (sds || []).map(sd => ({
        id: `seed:${sd.id}`,
        isSeed: true,
        seedBatchId: sd.id,
        name: `🌰 ${sd.nombre}`,
        category_id: sd.category_id || null,
        price: Number(sd.price) || 0,
        stock: Number(sd.stock) || 0,
        image_url: sd.image_url || null,
      }))
    }
    // Orden natural (Epidendrum 2 antes que 10); las semillas se ordenan por su nombre sin el 🌰.
    const sortName = p => (p.isSeed ? p.name.replace(/^🌰\s*/, '') : (p.name || ''))
    const allItems = [...pls, ...seedItems].sort((x, y) => sortName(x).localeCompare(sortName(y), 'es', { numeric: true, sensitivity: 'base' }))
    // Las del carrusel (coming_soon) no entran al catálogo, buscador ni categorías: solo al carrusel del inicio.
    const enCatalogo = allItems.filter(p => !p.coming_soon)
    setProximas(allItems.filter(p => p.coming_soon))
    const visibleCatIds = new Set(enCatalogo.map(p => p.category_id))
    setCategories(sharedMode ? (cats || []).filter(c => visibleCatIds.has(c.id)) : (cats || []))
    setPlants(enCatalogo)
    setLoading(false)
  }

  // ---------- Navegación ----------

  function openAllVarieties(initialStockFilter = 'all') {
    setSelectedCategoryIds([])
    setColorFilter('all')
    setStockFilter(initialStockFilter)
    setSearchQuery('')
    setSearchOpen(false)
    setMenuOpen(false)
    setView('all')
  }

  function openCategoriesGrid() {
    setSearchQuery('')
    setSearchOpen(false)
    setMenuOpen(false)
    setView('categories')
  }

  function openCategory(cat) {
    setSelectedCategory(cat)
    setColorFilter('all')
    setStockFilter('available') // el cliente ve primero lo que puede comprar; con "Todas" ve también lo agotado
    setSearchQuery('')
    setSearchOpen(false)
    setMenuOpen(false)
    setView('plants')
  }

  // Vuelve al inicio desde cualquier pantalla (botón flotante 🏠)
  function irAlInicio() {
    setSearchOpen(false)
    setSearchQuery('')
    backToHome()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function backToHome() {
    setView('home')
    setSelectedCategory(null)
    setSelectedCategoryIds([])
    setColorFilter('all')
    setStockFilter('all')
    setSearchQuery('')
  }

  function backToCategories() {
    setView('categories')
    setSelectedCategory(null)
    setColorFilter('all')
    setStockFilter('all')
    setSearchQuery('')
  }

  function openDetail(plant) {
    setDetailPlant(plant)
    setCarouselIndex(0)
  }

  function closeDetail() {
    setDetailPlant(null)
  }

  useEffect(() => {
    if (!detailPlant) return
    const images = [detailPlant.image_url, detailPlant.extra_image_1, detailPlant.extra_image_2, detailPlant.extra_image_3].filter(Boolean)
    if (images.length <= 1) return
    const timer = setInterval(() => {
      setCarouselIndex(i => (i + 1) % images.length)
    }, 3000)
    return () => clearInterval(timer)
  }, [detailPlant])

  function toggleCategoryFilter(id) {
    setSelectedCategoryIds(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    )
  }

  const isSearching = searchQuery.trim().length > 0

  // Categorías que tienen algo para vender ahora (al menos una planta que el cliente pueda comprar). Las vacías o agotadas no se muestran.
  const categoriasConVenta = categories.filter(cat => plants.some(p => p.category_id === cat.id && p.stock > 0 && p.stock >= minimo(p)))

  // Plantas para la vista "Comprar todas las variedades"
  const baseAllPlants = plants
    .filter(p => selectedCategoryIds.length === 0 || selectedCategoryIds.includes(p.category_id))
    .filter(p => stockFilter === 'available' ? p.stock > 0 : stockFilter === 'sale' ? p.on_sale : true)
  const filteredAllPlants = baseAllPlants.filter(p => colorFilter === 'all' || p.color === colorFilter)

  // Plantas para la vista de una categoría específica ("Comprar por categoría")
  const baseCategoryPlants = plants
    .filter(p => !selectedCategory || p.category_id === selectedCategory.id)
    .filter(p => stockFilter === 'available' ? p.stock > 0 : stockFilter === 'sale' ? p.on_sale : true)
  const filteredCategoryPlants = baseCategoryPlants.filter(p => colorFilter === 'all' || p.color === colorFilter)

  // Fila de chips de color: solo los colores que existen en la lista actual (con su cantidad).
  function renderColorFilter(baseList) {
    const counts = {}
    baseList.forEach(p => { if (p.color) counts[p.color] = (counts[p.color] || 0) + 1 })
    const chips = PLANT_COLORS.filter(c => counts[c.name] || colorFilter === c.name)
    if (chips.length === 0) return null
    const chipStyle = active => ({
      display: 'inline-flex', alignItems: 'center', gap: 6, flex: '0 0 auto', width: 'auto', margin: 0,
      padding: '6px 12px', borderRadius: 18, whiteSpace: 'nowrap', cursor: 'pointer', fontSize: 13.5,
      fontWeight: active ? 700 : 500, color: '#5B4636',
      border: `2px solid ${active ? '#6B8E5A' : '#E8DFC8'}`, background: active ? '#E8F1E0' : '#fff', boxShadow: 'none',
    })
    return (
      <div role="group" aria-label="Filtrar por color"
        style={{ display: 'flex', gap: 8, overflowX: 'auto', WebkitOverflowScrolling: 'touch', padding: '4px 2px 8px', margin: '4px 0' }}>
        <button type="button" onClick={() => setColorFilter('all')} style={chipStyle(colorFilter === 'all')}>🎨 Todos los colores</button>
        {chips.map(c => (
          <button key={c.name} type="button" onClick={() => setColorFilter(colorFilter === c.name ? 'all' : c.name)} style={chipStyle(colorFilter === c.name)}>
            <span style={colorDotStyle(c.name)} />{c.name} ({counts[c.name] || 0})
          </button>
        ))}
      </div>
    )
  }

  const searchResults = isSearching
    ? plants.filter(p => normalizarBusqueda(p.name).includes(normalizarBusqueda(searchQuery.trim())))
    : []

  const newPlants = plants.filter(p => p.is_new)
  const salePlants = plants.filter(p => p.on_sale)
  // El carrusel muestra una foto por planta: la que se eligió en el panel (carousel_image_url) o, si no, la portada
  const heroPlants = proximas.filter(p => p.carousel_image_url || p.image_url).slice(0, 8)

  useEffect(() => {
    if (heroPlants.length <= 1) return
    const timer = setInterval(() => {
      setHeroIndex(i => (i + 1) % heroPlants.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [heroPlants.length])

  // Si una planta tiene venta mínima N (por ejemplo 5 bulbos), se vende de N en N: cada toque agrega N unidades.
  function addToCart(plant) {
    const min = minimo(plant)
    if (plant.stock < min) {
      setToast(`Solo quedan ${plant.stock}; la venta mínima es ${min}`)
      setTimeout(() => setToast(''), 2500)
      return
    }
    const enCarrito = cart.find(i => i.id === plant.id)
    if (enCarrito && enCarrito.quantity + min > plant.stock) {
      setToast(`No hay más stock disponible de ${plant.name}`)
      setTimeout(() => setToast(''), 2500)
      return
    }
    setCart(prev => {
      const existing = prev.find(i => i.id === plant.id)
      if (existing) return prev.map(i => i.id === plant.id ? { ...i, quantity: i.quantity + min } : i)
      return [...prev, { ...plant, quantity: min }]
    })
    setToast(min > 1 ? `✅ ${plant.name}: +${min} unidades` : `✅ ${plant.name} añadida al carrito`)
    setTimeout(() => setToast(''), 1800)
  }
  function changeQty(id, delta) {
    setCart(prev => prev
      .map(i => i.id === id ? { ...i, quantity: i.quantity + delta * minimo(i) } : i)
      .filter(i => i.quantity >= minimo(i)) // bajar de la venta mínima quita la planta del carrito
    )
  }

  function toggleFavorite(plant) {
    setFavorites(prev => {
      const exists = prev.some(f => f.id === plant.id)
      if (exists) return prev.filter(f => f.id !== plant.id)
      return [...prev, plant]
    })
  }

  function isFavorite(id) {
    return favorites.some(f => f.id === id)
  }

  function sendFavorites() {
    if (favorites.length === 0) return
    const lines = favorites.map(f => `- ${f.name}`).join('\n')
    const message = `Hola, me interesan estas plantas de Diamantev:\n\n${lines}`
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank')
  }

  const total = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)

  async function sendOrder() {
    if (!customerName.trim() || !customerPhone.trim()) {
      alert('Por favor ingresa tu nombre y teléfono')
      return
    }
    if (cart.length === 0) return
    const bajoMinimo = cart.find(i => i.quantity < minimo(i) || i.quantity % minimo(i) !== 0)
    if (bajoMinimo) {
      alert(`${bajoMinimo.name}: se vende de ${minimo(bajoMinimo)} en ${minimo(bajoMinimo)} unidades.`)
      return
    }
    setSending(true)

    if (!isOnline()) {
      await addToQueue('order', {
        customer_name: customerName,
        customer_phone: customerPhone,
        total,
        items: cart.map(i => ({ id: i.id, name: i.name, quantity: i.quantity, price: i.price, isSeed: !!i.isSeed, seedBatchId: i.seedBatchId || null })),
      })
      setCart([])
      setCustomerName('')
      setCustomerPhone('')
      setShowCart(false)
      setSending(false)
      setPendingCount(await queueLength())
      alert('Sin conexión: tu pedido se guardó en el celular y se subirá solo cuando vuelva la señal. Cuando tengas señal, avísanos también por WhatsApp para confirmarlo más rápido.')
      return
    }

    // La venta se crea con una función segura de Supabase (crear_pedido_tienda): el cliente puede crear su pedido, pero no leer los de otros
    const { data: loteData, error: errorLote } = await supabase.rpc('crear_pedido_tienda', { p_cliente: `${customerName} (${customerPhone})` })
    const lote = Array.isArray(loteData) ? loteData[0] : loteData
    const error = errorLote || (lote ? null : { message: 'No se creó la venta' })
    if (error) {
      console.error('No se pudo registrar la venta (venta_lotes):', error)
      // Para que el pedido no se pierda: se ofrece enviarlo directo por WhatsApp aunque no quedó registrado en el sistema.
      const detalle = error.message || error.code || 'sin detalle'
      const lineasWa = cart.map(i => `- ${i.name} x${i.quantity} ($${(i.price * i.quantity).toFixed(2)})`).join('\n')
      const mensajeWa = encodeURIComponent(`Hola, quise hacer un pedido en Diamantev pero la tienda dio error:\n\n${lineasWa}\n\nTotal: $${total.toFixed(2)}\nNombre: ${customerName}\nTeléfono: ${customerPhone}`)
      if (confirm(`No se pudo registrar el pedido en el sistema.\n(${detalle})\n\n¿Quieres enviarlo directo por WhatsApp para que lo atendamos?`)) {
        window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${mensajeWa}`, '_blank')
      }
      setSending(false)
      return
    }
    const items = cart.map(i => ({
      plant_id: i.isSeed ? null : i.id,
      seed_batch_id: i.isSeed ? i.seedBatchId : null,
      plant_name: i.name,
      quantity: i.quantity,
      motivo: 'Venta manual (con precio)',
      unit_price: i.price,
      lote_id: lote.id,
      status: 'pedido',
    }))
    await supabase.from('decrementos').insert(items)
    for (const item of cart) {
      if (item.isSeed) {
        // Las semillas se descuentan con una función segura en Supabase (no se abre permiso de edición público)
        await supabase.rpc('descontar_stock_semillas', { p_id: item.seedBatchId, p_qty: item.quantity })
        continue
      }
      await supabase.rpc('descontar_stock_planta', { p_id: String(item.id), p_qty: item.quantity })
    }
    const lines = cart.map(i => `- ${i.name}${presentacionLabel(i) ? ' [' + presentacionLabel(i).replace(/^\S+\s/, '') + ']' : ''} x${i.quantity} ($${(i.price * i.quantity).toFixed(2)})`).join('\n')
    // Todo el mensaje se codifica: el "#" de "Venta #5" cortaba el texto en WhatsApp (todo lo que iba después se perdía)
    const message = `Hola, quiero confirmar mi compra en Diamantev (Venta #${lote.numero}):\n\n${lines}\n\nTotal: $${total.toFixed(2)}\nNombre: ${customerName}\nTeléfono: ${customerPhone}`
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank')
    setCart([])
    setCustomerName('')
    setCustomerPhone('')
    setShowCart(false)
    setSending(false)
    loadData()
  }

  function renderPlantCard(plant) {
    return (
      <div key={plant.id} className="card">
       <div className="card-img">
          {plant.image_url ? <img src={plant.image_url} alt={plant.name} /> : <div className="no-img">Sin foto</div>}
          {plant.image_url && <div className="watermark-overlay" aria-hidden="true" />}
          {plant.is_new && <span className="new-badge">Nueva</span>}
          {plant.on_sale && <span className="sale-badge">Descuento</span>}
          <button
            className="detail-trigger-btn"
            onClick={() => openDetail(plant)}
            aria-label="Ver más detalles"
          >
            ⋯
          </button>
        </div>
        <div className="card-body">
          <h3>{plant.name}</h3>
          {presentacionLabel(plant) && <span className="presentacion-tag">{presentacionLabel(plant)}{minimo(plant) > 1 ? ` (grupo de ${minimo(plant)})` : ''}</span>}
          <p className="price">{precioLabel(plant)}</p>
          <p className={plant.stock > 0 ? 'stock' : 'stock out'}>
            {stockLabelItem(plant)}
          </p>
          <div className="card-actions">
           <button className="cart-icon-btn" disabled={plant.stock < minimo(plant)} onClick={() => addToCart(plant)} aria-label="Agregar al carrito">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="9" cy="21" r="1"/>
                <circle cx="20" cy="21" r="1"/>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
              </svg>
            </button>
            <button
              className={`heart-icon-btn ${isFavorite(plant.id) ? 'active' : ''}`}
              onClick={() => toggleFavorite(plant)}
              aria-label="Agregar a mi lista"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill={isFavorite(plant.id) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="app">

      {/* ---------- FRANJA SUPERIOR ---------- */}
     <div className="site-header">
        <button className="header-icon-btn" onClick={() => setMenuOpen(true)} aria-label="Menú">☰</button>
        <div className="header-icons">
          <button className="header-icon-btn" onClick={() => setShowFavorites(true)} aria-label="Mi lista">
            ❤️ {favorites.length > 0 && <span className="cart-badge">{favorites.length}</span>}
          </button>
          <button className="header-icon-btn" onClick={() => { if (view === 'home') setSearchOpen(v => !v); else { const el = document.getElementById('buscador-catalogo'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus() } } }} aria-label="Buscar">🔍</button>
          <button className="header-icon-btn" onClick={() => setShowCart(true)} aria-label="Carrito">
            🛒 {cart.length > 0 && <span className="cart-badge">{cart.reduce((s, i) => s + i.quantity, 0)}</span>}
          </button>
        </div>
      </div>

      {pendingCount > 0 && (
        <p style={{
          textAlign: 'center',
          background: syncing ? '#C9E4D0' : '#F5D9A8',
          color: syncing ? '#2F5C3A' : '#5A4A22',
          fontSize: '0.8rem',
          fontWeight: 600,
          padding: '6px 10px',
          margin: '6px 12px 0',
          borderRadius: '6px',
        }}>
          {syncing ? `Sincronizando ${pendingCount} cambio(s)...` : `${pendingCount} pedido(s) guardados sin conexión, pendientes de subir`}
        </p>
      )}

      {sharedMode && (
        <p style={{
          textAlign: 'center',
          background: '#E4DFCB',
          color: '#4B5A46',
          fontSize: '0.8rem',
          fontWeight: 600,
          padding: '6px 10px',
          margin: '6px 12px 0',
          borderRadius: '6px',
        }}>
          🌿 Estás viendo una selección de plantas disponibles
        </p>
      )}

      <div className="brand-banner" />

      {searchOpen && view === 'home' && (
        <div className="search-bar">
          <input
            autoFocus
            placeholder="Buscar planta por nombre..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
      )}

      <div className="site-summary">
        <p>🌿 Vivero de plantas ornamentales en Ecuador - Quito </p>
        <p>🚚 Hacemos envíos a todo el país</p>
        <p>💎 Cada planta es una joya viva</p>
      </div>

      {heroPlants.length > 0 && (
        <div className="hero-carousel">
          <img src={heroPlants[heroIndex].carousel_image_url || heroPlants[heroIndex].image_url} alt={heroPlants[heroIndex].name} />
          <span className="hero-carousel-badge">🔜 Próximamente</span>
          <div className="hero-carousel-caption">{heroPlants[heroIndex].name}</div>
          {heroPlants.length > 1 && (
            <div className="hero-carousel-dots">
              {heroPlants.map((_, i) => (
                <button
                  key={i}
                  className={`hero-carousel-dot ${i === heroIndex ? 'active' : ''}`}
                  onClick={() => setHeroIndex(i)}
                  aria-label={`Ver planta ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {salePlants.length > 0 && (
        <div className="promo-banner sale-banner">
          <span>🏷️ ¡{salePlants.length === 1 ? 'Planta en descuento' : `${salePlants.length} plantas en descuento`}! Escríbenos para conocer los precios</span>
          <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer" className="promo-btn">Ver ofertas</a>
        </div>
      )}

      {menuOpen && (
        <div className="cart-overlay menu-overlay-left" onClick={() => setMenuOpen(false)}>
          <div className="cart-panel" onClick={e => e.stopPropagation()}>
            <div className="cart-header">
              <h2>Menú</h2>
              <button onClick={() => setMenuOpen(false)}>✕</button>
            </div>
            <div className="cart-body-scroll">
              <div className="menu-list">
                <button className="menu-item" onClick={() => openAllVarieties('all')}>🌿 Comprar todas las variedades</button>
                <button className="menu-item" onClick={() => openAllVarieties('available')}>✅ Solo disponibles</button>
                <button className="menu-item" onClick={openCategoriesGrid}>📂 Comprar por categoría</button>
                {categoriasConVenta.map(cat => (
                  <button key={cat.id} className="menu-item" onClick={() => openCategory(cat)} style={{ paddingLeft: 40 }}>
                    {cat.emoji || '🌿'} {cat.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}

      {/* Botones flotantes: volver al inicio y carrito (se ocultan si hay un panel abierto) */}
      {!showCart && !showFavorites && !detailPlant && !menuOpen && (
        <>
          {(view !== 'home' || isSearching) && (
            <button type="button" className="float-home-btn" onClick={irAlInicio} aria-label="Volver al inicio">🏠</button>
          )}
          {cart.length > 0 && (
            <button type="button" className="float-cart-btn" onClick={() => setShowCart(true)} aria-label="Abrir carrito">
              🛒<span className="cart-badge">{cart.reduce((sum, i) => sum + i.quantity, 0)}</span>
            </button>
          )}
        </>
      )}
<a
      className="whatsapp-fab"
  href={`https://wa.me/${WHATSAPP_NUMBER}`}
  target="_blank"
  rel="noreferrer"
  aria-label="Escríbenos por WhatsApp"
>
  <svg viewBox="0 0 32 32" width="28" height="28" fill="#fff">
    <path d="M16.004 3C9.377 3 4 8.377 4 15.004c0 2.65.87 5.1 2.35 7.09L4.5 28l6.09-1.8a11.94 11.94 0 0 0 5.414 1.3h.005c6.627 0 12.004-5.377 12.004-12.004C28.013 8.377 22.636 3 16.004 3zm0 21.6a9.55 9.55 0 0 1-4.87-1.34l-.35-.207-3.61 1.07 1.08-3.52-.227-.36a9.56 9.56 0 0 1-1.47-5.12c0-5.293 4.31-9.6 9.6-9.6 5.293 0 9.6 4.31 9.6 9.6s-4.307 9.6-9.6 9.6zm5.29-7.19c-.29-.145-1.71-.845-1.976-.94-.266-.097-.46-.145-.653.145s-.75.94-.92 1.135c-.17.195-.34.218-.63.073-.29-.145-1.224-.451-2.332-1.437-.862-.769-1.444-1.72-1.614-2.01-.17-.29-.018-.447.127-.592.13-.13.29-.34.435-.51.145-.17.193-.29.29-.485.096-.194.048-.364-.024-.51-.073-.145-.653-1.575-.895-2.158-.236-.567-.477-.49-.653-.5-.169-.008-.363-.01-.557-.01-.194 0-.51.073-.777.363-.266.29-1.017.994-1.017 2.424 0 1.43 1.041 2.812 1.186 3.006.145.194 2.05 3.13 4.966 4.39.694.3 1.235.48 1.657.615.696.222 1.33.19 1.83.115.558-.083 1.71-.7 1.95-1.376.24-.677.24-1.257.169-1.376-.07-.12-.264-.194-.554-.34z"/>
  </svg>
</a>

      {/* Buscador siempre a la vista en el catálogo y las categorías (en el inicio sigue el icono 🔍) */}
      {view !== 'home' && (
        <div className="search-bar search-bar-catalogo">
          <input
            id="buscador-catalogo"
            placeholder="🔍 Buscar planta por nombre..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => setSearchQuery('')}
              style={{ position: 'absolute', right: 26, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', fontSize: '1.1rem', cursor: 'pointer', color: '#7a7060' }}>✕</button>
          )}
        </div>
      )}

      {isSearching ? (
        <>
          <h2 className="plants-title">Resultados para "{searchQuery}"</h2>
          {searchResults.length === 0 ? (
            <p className="status-msg">No encontramos plantas con ese nombre.</p>
          ) : (
            <div className="grid">{searchResults.map(renderPlantCard)}</div>
          )}
        </>

      ) : view === 'home' ? (
        <>
          {loading ? (
            <p className="status-msg">Cargando...</p>
          ) : (
            <>
              <button type="button" className="ver-catalogo-link" onClick={() => openAllVarieties('available')}>🌿 Ver el catálogo</button>

              {newPlants.length > 0 && (
                <>
                  <div className="section-title">
                    <span className="section-script">Lo nuevo</span>
                  </div>
                  <div className="carousel-row">
                    {newPlants.map(plant => (
                      <div key={plant.id} className="carousel-card">
                        <div className="carousel-card-img">
                          {plant.image_url ? <img src={plant.image_url} alt={plant.name} /> : <div className="no-img">Sin foto</div>}
                          {plant.image_url && <div className="watermark-overlay" aria-hidden="true" />}
                        </div>
                        <p className="carousel-name">{plant.name}</p>
                        {presentacionLabel(plant) && <span className="presentacion-tag">{presentacionLabel(plant)}</span>}
                        <p className="price">{precioLabel(plant)}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="section-title">
                <span className="section-script">Lo que dicen nuestros clientes</span>
              </div>
              <div className="carousel-row testimonial-row">
                {TESTIMONIALS.map((t, i) => (
                  <div key={i} className="testimonial-card">
                    <p className="testimonial-stars">{'⭐'.repeat(t.stars)}</p>
                    <p className="testimonial-text">"{t.text}"</p>
                    <p className="testimonial-name">— {t.name}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </>

      ) : view === 'all' ? (
        <>
          <div className="catalog-header-row">
            <h2 className="plants-title">🌿 Catálogo</h2>
            <button className="back-btn" onClick={backToHome}>← Volver al inicio</button>
          </div>

          <div className="category-dropdown-wrap">
            <button
              type="button"
              className="category-dropdown-toggle"
              onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
            >
              {selectedCategoryIds.length === 0
                ? 'Todas las categorías'
                : selectedCategoryIds.length === 1
                  ? `${categories.find(c => c.id === selectedCategoryIds[0])?.emoji || '🌿'} ${categories.find(c => c.id === selectedCategoryIds[0])?.name || ''}`
                  : `${selectedCategoryIds.length} categorías seleccionadas`}
              {' '}▾
            </button>
            {categoryDropdownOpen && (
              <div className="category-dropdown-list">
                <button
                  type="button"
                  className={selectedCategoryIds.length === 0 ? 'active' : ''}
                  onClick={() => { setSelectedCategoryIds([]); setCategoryDropdownOpen(false) }}
                >
                  Todas las categorías
                </button>
                {categories.filter(cat => categoriasConVenta.includes(cat) || selectedCategoryIds.includes(cat.id)).map(cat => (
                  <button
                    type="button"
                    key={cat.id}
                    className={selectedCategoryIds.includes(cat.id) ? 'active' : ''}
                    onClick={() => { setSelectedCategoryIds([cat.id]); setCategoryDropdownOpen(false) }}
                  >
                    {cat.emoji || '🌿'} {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="stock-filter-row">
            <button className={stockFilter === 'all' ? 'active' : ''} onClick={() => setStockFilter('all')}>Todas</button>
            <button className={stockFilter === 'available' ? 'active' : ''} onClick={() => setStockFilter('available')}>✅ Disponibles</button>
            <button className={stockFilter === 'sale' ? 'active' : ''} onClick={() => setStockFilter('sale')}>🏷️ En oferta</button>
          </div>

          {renderColorFilter(baseAllPlants)}

          {filteredAllPlants.length === 0 ? (
            <>
              <p className="status-msg">No hay plantas con esos filtros.</p>
              <p style={{ textAlign: 'center' }}>
                <button type="button" className="back-btn" onClick={() => { setSelectedCategoryIds([]); setStockFilter('all'); setColorFilter('all') }}>Ver todas las plantas</button>
              </p>
            </>
          ) : (
            <div className="grid">{filteredAllPlants.map(renderPlantCard)}</div>
          )}
        </>

      ) : view === 'categories' ? (
        <>
          <button className="back-btn" onClick={backToHome}>← Volver al inicio</button>
          <div className="section-title">
            <span className="section-script">Comprar por categoría</span>
          </div>
          <div className="shop-category-grid">
            {categoriasConVenta.map(cat => (
              <div key={cat.id} className="shop-cat-card" onClick={() => openCategory(cat)}>
                <div className="shop-cat-circle">
                  {cat.image_url ? <img src={cat.image_url} alt={cat.name} /> : <span>{cat.emoji || '🌿'}</span>}
                </div>
                <span>{cat.name}</span>
              </div>
            ))}
          </div>
        </>

      ) : (
        <>
        <button className="back-btn" onClick={backToCategories}>← Volver a categorías</button>
          <h2 className="plants-title">
            {selectedCategory.emoji || ''} {selectedCategory.name}
          </h2>
          <div className="stock-filter-row">
            <button className={stockFilter === 'all' ? 'active' : ''} onClick={() => setStockFilter('all')}>Todas</button>
            <button className={stockFilter === 'available' ? 'active' : ''} onClick={() => setStockFilter('available')}>✅ Disponibles</button>
            <button className={stockFilter === 'sale' ? 'active' : ''} onClick={() => setStockFilter('sale')}>🏷️ En oferta</button>
          </div>
          {renderColorFilter(baseCategoryPlants)}

          {filteredCategoryPlants.length === 0 ? (
            <p className="status-msg">Todavía no hay plantas en esta categoría.</p>
          ) : (
            <div className="grid">{filteredCategoryPlants.map(renderPlantCard)}</div>
          )}
        </>
      )}

      {showFavorites && (
        <div className="cart-overlay" onClick={() => setShowFavorites(false)}>
          <div className="cart-panel" onClick={e => e.stopPropagation()}>
            <div className="cart-header">
              <h2>Mi lista</h2>
              <button onClick={() => setShowFavorites(false)}>✕</button>
            </div>
            <div className="cart-body-scroll">
              {favorites.length === 0 ? (
                <p className="status-msg">Todavía no has agregado plantas a tu lista</p>
              ) : (
                <>
                  {favorites.map(item => (
                    <div key={item.id} className="cart-item favorite-item">
                      <div className="favorite-thumb">
                        {item.image_url ? <img src={item.image_url} alt={item.name} /> : <div className="no-img">Sin foto</div>}
                      </div>
                      <span className="favorite-name">{item.name}</span>
                      <div className="favorite-actions">
                        <button
                          className="cart-icon-btn"
                          disabled={item.stock <= 0}
                          onClick={() => addToCart(item)}
                          aria-label="Agregar al carrito"
                        >
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="9" cy="21" r="1"/>
                            <circle cx="20" cy="21" r="1"/>
                            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                          </svg>
                        </button>
                        <button onClick={() => toggleFavorite(item)} aria-label="Quitar de mi lista">✕</button>
                      </div>
                    </div>
                  ))}
                  <button className="checkout-btn" onClick={sendFavorites}>
                    💬 Enviar lista por WhatsApp
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showCart && (
        <div className="cart-overlay" onClick={() => setShowCart(false)}>
          <div className="cart-panel" onClick={e => e.stopPropagation()}>
            <div className="cart-header">
              <h2>Tu carrito</h2>
              <button onClick={() => setShowCart(false)}>✕</button>
            </div>
            <div className="cart-body-scroll">
            {cart.length === 0 ? (
              <p className="status-msg">Tu carrito está vacío</p>
            ) : (
              <>
                {cart.map(item => (
                  <div key={item.id} className="cart-item" style={{ display: 'grid', gridTemplateColumns: '52px minmax(0, 1fr) 96px 54px', alignItems: 'center', gap: 8 }}>
                    {item.image_url
                      ? <img src={item.image_url} alt="" loading="lazy" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8 }} />
                      : <div style={{ width: 52, height: 52, borderRadius: 8, border: '1px dashed #c9bfa5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>🌱</div>}
                    <span style={{ overflowWrap: 'anywhere', lineHeight: 1.2 }}>{item.name}{minimo(item) > 1 && <small className="venta-minima" style={{ display: 'block' }}>Se vende de {minimo(item)} en {minimo(item)} (si bajas de {minimo(item)} se quita)</small>}</span>
                    <div className="qty-controls" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                      <button onClick={() => changeQty(item.id, -1)}>-</button>
                      <span style={{ minWidth: 18, textAlign: 'center' }}>{item.quantity}</span>
                      <button onClick={() => changeQty(item.id, 1)} disabled={item.quantity + minimo(item) > item.stock}>+</button>
                    </div>
                    <span style={{ textAlign: 'right' }}>${(item.price * item.quantity).toFixed(2)}</span>
                  </div>
                ))}
                <p className="cart-total">Total: ${total.toFixed(2)}</p>
                <input placeholder="Tu nombre" value={customerName} onChange={e => setCustomerName(e.target.value)} />
                <input placeholder="Tu teléfono" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} />
                <button className="checkout-btn" onClick={sendOrder} disabled={sending}>
                  {sending ? 'Enviando...' : 'Confirmar pedido por WhatsApp'}
                </button>
              </>
            )}
            </div>
          </div>
        </div>
      )}

      {detailPlant && (
        <div className="cart-overlay menu-overlay-left" onClick={closeDetail}>
          <div className="cart-panel detail-panel" onClick={e => e.stopPropagation()}>
            <div className="cart-header">
              <h2>{detailPlant.name}</h2>
              <button onClick={closeDetail}>✕</button>
            </div>

            <div className="cart-body-scroll">
            {(() => {
              const images = [detailPlant.image_url, detailPlant.extra_image_1, detailPlant.extra_image_2, detailPlant.extra_image_3].filter(Boolean)
              if (images.length === 0) return null
              return (
                <div className="detail-carousel">
                  <img src={images[carouselIndex]} alt={detailPlant.name} />
                  <div className="watermark-overlay" aria-hidden="true" />
                  {images.length > 1 && (
                    <div className="detail-carousel-dots">
                      {images.map((_, i) => (
                        <button
                          key={i}
                          className={`detail-carousel-dot ${i === carouselIndex ? 'active' : ''}`}
                          onClick={() => setCarouselIndex(i)}
                          aria-label={`Ver foto ${i + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}

            {detailPlant.video_url && (
              <video className="detail-video" src={detailPlant.video_url} controls playsInline />
            )}

            {detailPlant.description && (
              <p className="detail-description">{detailPlant.description}</p>
            )}

            {presentacionLabel(detailPlant) && <span className="presentacion-tag">{presentacionLabel(detailPlant)}</span>}
            <p className="price">{precioLabel(detailPlant)}</p>
            {minimo(detailPlant) > 1 && <p className="venta-minima">Se vende de {minimo(detailPlant)} en {minimo(detailPlant)} unidades</p>}
            <p className={detailPlant.stock > 0 ? 'stock' : 'stock out'}>
              {stockLabelItem(detailPlant)}
            </p>

            <button
              className="checkout-btn"
              disabled={detailPlant.stock < minimo(detailPlant)}
              onClick={() => { addToCart(detailPlant); closeDetail() }}
            >
              🛒 Agregar al carrito
            </button>
            </div>
          </div>
        </div>
      )}

      <footer className="site-footer">
        <span className="footer-script">_______________________</span>
        <p className="footer-tagline">Vivero de plantas ornamentales </p>
        <p className="footer-whatsapp">
          WhatsApp: <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer">0992734743</a>
        </p>
        <p className="footer-copy">© 2026 Diamantev</p>
      </footer>
    </div>
  )
}

// Si algo falla al dibujar el catálogo, se muestra el error en pantalla en vez de dejarla en blanco.
class AppErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error) { console.error('Error en el catálogo:', error) }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 20, fontFamily: 'sans-serif', maxWidth: 600, margin: '0 auto' }}>
          <h2 style={{ color: '#b03434' }}>⚠️ No se pudo cargar el catálogo</h2>
          <p style={{ fontSize: 14 }}>Envía una captura de este mensaje para solucionarlo:</p>
          <pre style={{ background: '#f3ecdd', padding: 12, borderRadius: 8, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word', border: '1px solid #d8cdb0' }}>
            {String(this.state.error && (this.state.error.stack || this.state.error.message || this.state.error))}
          </pre>
          <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 12, background: '#4a5d3a', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: 6, fontWeight: 600 }}>Recargar</button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppInner />
    </AppErrorBoundary>
  )
}
