// Panel de administrador de Diamantev.
// Este archivo concentra el estado y la lógica; el resto vive en ./admin:
//   views/       cada pantalla del panel (Galería, Categorías, Ventas, Ingresos...)
//   modals/      ventanas grandes (cantidades de etiquetas, notas de categoría)
//   components/  piezas reutilizables (editor de fotos, botones de filtro, error boundary...)
//   utils/       funciones sueltas (facturas, imágenes, marca de agua, colores, búsqueda...)
//   hooks/       hooks propios
// Los componentes estables viven fuera de Admin(): si se definieran adentro, React los
// recrearía en cada render y causaría parpadeos y pérdida de foco o scroll.

import JSZip from 'jszip'
import { createPortal } from 'react-dom'
import { jsPDF } from 'jspdf'
import pptxgen from 'pptxgenjs'
import { useEffect, useRef, useState } from 'react'
import { AdminErrorBoundary } from './admin/components/AdminErrorBoundary'
import App from './App'
import CategoriasView from './admin/views/CategoriasView'
import CategoryNoteModal from './admin/modals/CategoryNoteModal'
import { DATOS_PAGO, WHATSAPP_NEGOCIO } from './admin/utils/negocio'
import GaleriaView from './admin/views/GaleriaView'
import IngresosView from './admin/views/IngresosView'
import IntercambiosView from './admin/views/IntercambiosView'
import { LABELS_DRAFT_KEY, clearLastLabelsPDF, loadLastLabelsPDF, readLabelsDraft, saveLastLabelsPDF } from './admin/utils/etiquetas'
import LabelQtyModal from './admin/modals/LabelQtyModal'
import { MW_MAX, buildCaptionedPhoto, loadImageEl, mwDelete, mwGetAll, mwPut, mwReducir, urlToFile, watermarkBlob } from './admin/utils/marcaAgua'
import MarcaAguaModal from './admin/modals/MarcaAguaModal'
import NotasView from './admin/views/NotasView'
import { PARCHMENT_BG, PILL_ACTIVE_BG, PILL_BG, PILL_BORDER, PILL_SHADOW } from './admin/components/FilterButtons'
import PedidosView from './admin/views/PedidosView'
import { PhotoEditor } from './admin/components/PhotoEditor'
import PlantModal from './admin/modals/PlantModal'
import PlantNoteModal from './admin/modals/PlantNoteModal'
import ReporteView from './admin/views/ReporteView'
import { SELECCIONES_KEY, readSelecciones } from './admin/utils/selecciones'
import SeedSheetModal from './admin/modals/SeedSheetModal'
import { StatusChecklist } from './admin/components/StatusChecklist'
import TablaView from './admin/views/TablaView'
import { borrarCache, guardarCache, haySesionGuardada, leerCache } from './admin/utils/cacheLocal'
import { addToQueue, isOnline, processQueue, queueLength } from './offlineQueue'
import { alertColorError, alertMarcadoClienteError, alertSeedClienteError, errorPapelera } from './admin/utils/alertas'
import { anotarUltimoMovimiento, invCompraFields, patchLocal, plantaTieneHistorial, renumberLotesAfterDelete, syncPlantName } from './admin/utils/datos'
import { bloqueVideo } from './admin/components/NoteVideo'
import { buscarEnDays, daysDisponible } from './buscarEnDays'
import { buscarPlantaParecida, esNombreCodigo, naturalCollator, normalizarNombrePlanta } from './admin/utils/plantas'
import { comprimirImagen, extFromUrl, resizeImageForUpload, safeFileName, uploadImage, urlParaCanvas, urlToDataURL, urlToJpegDataURL } from './admin/utils/imagenes'
import { detectColorFromUrl } from './admin/utils/colores'
import { entregadoDe, estadoDeMovimiento, pagadoDe, recibidoDe } from './admin/utils/estados'
import { estadoDeVentaLote, estadoVentaInfo } from './admin/utils/ventas'
import { folioInt } from './admin/utils/intercambios'
import { hoyISO, localDateISO } from './admin/utils/fechas'
import { isSeedBatchVisibleInAdmin, isSeedId, seedBatchDisplayName, seedBatchRawName, traerSeguimientoSemillas } from './admin/utils/semillas'
import { money } from './admin/utils/formato'
import { normalizarBusqueda } from './admin/utils/busqueda'
import { supabase, supabaseStorage } from './supabaseClient'
import { useBackableModal } from './admin/hooks/useBackableModal'

function Admin() {
  const [authed, setAuthed] = useState(() => haySesionGuardada()) // si el teléfono ya tiene sesión, abre directo
  const [checkingSession, setCheckingSession] = useState(() => !haySesionGuardada())
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [failed, setFailed] = useState(false)
  const [loggingIn, setLoggingIn] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [sendingReset, setSendingReset] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [updatingPassword, setUpdatingPassword] = useState(false)

  // 'galeria' (pantalla de aterrizaje) | 'categorias' | 'pedidos' | 'ingresos'
  const [view, setView] = useState('galeria')

  const [galleryFilter, setGalleryFilter] = useState('all')
  // Modo de la Galería: 'acciones' (la casilla selecciona para PDF/etiquetas/enviar)
  // o 'cliente' (la casilla marca/desmarca plants.marcado_cliente directamente).
  const [galleryMode, setGalleryMode] = useState('acciones')
  const [verMenuOpen, setVerMenuOpen] = useState(false)
  const [galleryLabelStatus, setGalleryLabelStatus] = useState('all')
  const [labelQtyModalOpen, setLabelQtyModalOpen] = useState(false)
  const [pendingLabelAction, setPendingLabelAction] = useState(null) // 'print' | 'pdf' | 'pptx'
  const [labelQuantities, setLabelQuantities] = useState(() => (readLabelsDraft() || {}).idQty || {}) // { plantId: cantidad }
  const [intercambios, setIntercambios] = useState([]) // cabeceras: INT-001, fecha, contacto
  const [intercambioItems, setIntercambioItems] = useState([]) // líneas: lo que se entregó y lo que se recibió
  const [intercambiosOk, setIntercambiosOk] = useState(true) // false mientras las tablas no existan en Supabase
  const [intSemOk, setIntSemOk] = useState(false) // true cuando intercambio_items ya acepta lotes de semillas (columna seed_batch_id)
  const [intTipoOk, setIntTipoOk] = useState(false) // true cuando intercambio_items ya tiene la columna "tipo" (planta, esqueje, bulbo, semilla)
  const [intConfOk, setIntConfOk] = useState(false) // true cuando intercambio_items ya tiene la columna "confirmado" (casilla de visto)
  const [intSearch, setIntSearch] = useState('')
  const [intEstadoFilter, setIntEstadoFilter] = useState('all') // 'all' | 'cuarentena' | 'establecida' | 'baja'
  const [intFormOpen, setIntFormOpen] = useState(false)
  const [intPicker, setIntPicker] = useState(null) // { lado, idx, term }: selector de planta con fotos
  const [intFocus, setIntFocus] = useState(null) // fila del formulario con el cursor (muestra sugerencias con foto)
  const [intSaving, setIntSaving] = useState(false)
  const [intForm, setIntForm] = useState({ contacto: '', fecha: '', nota: '', entregados: [], recibidos: [] })
  const [carouselModalOpen, setCarouselModalOpen] = useState(false) // pantalla Carrusel
  const [marcaAguaOpen, setMarcaAguaOpen] = useState(false) // pantalla Marca de agua
  const [marcaAguaItems, setMarcaAguaItems] = useState([]) // { id, blob, url, creado }
  const [marcaAguaSel, setMarcaAguaSel] = useState(new Set())
  const [marcaAguaBusy, setMarcaAguaBusy] = useState(false)
  const [carouselPickFor, setCarouselPickFor] = useState(null) // planta a la que se le elige la foto del carrusel
  const [storeListSearch, setStoreListSearch] = useState('')
  const [reporteAnio, setReporteAnio] = useState(String(new Date().getFullYear()))
  const [reporteMesAbierto, setReporteMesAbierto] = useState(null)
  const [storeEditId, setStoreEditId] = useState(null) // fila de la pantalla Tienda abierta para editar tipo, precio y venta mínima
  const [storeModalOpen, setStoreModalOpen] = useState(false) // pantalla "Tienda" (poner/quitar, descuento, carrusel)
  const [compartirClienteOpen, setCompartirClienteOpen] = useState(false) // opciones de "Compartir catálogo" desplegadas en el menú lateral
  const [storeDiscount, setStoreDiscount] = useState('') // % de descuento escrito en la pantalla Tienda
  const galleryVisibleRef = useRef([]) // plantas que se ven ahora en la galería (para "Todas" en las pantallas)
  const iconRowRef = useRef(null) // fila deslizable de íconos de filtro
  const [iconRowEdge, setIconRowEdge] = useState({ start: true, end: false }) // ¿está al inicio / al final?
  const [labelBulk, setLabelBulk] = useState({ id: null, name: null }) // valor de la fila "Todas" del modal de cantidades
  const [labelNameQuantities, setLabelNameQuantities] = useState(() => (readLabelsDraft() || {}).nameQty || {}) // { plantId: cantidad de etiquetas con mini foto (por defecto 1) }
  const [galleryProveedor, setGalleryProveedor] = useState('all')
  const [galleryCompraStatus, setGalleryCompraStatus] = useState('all')
  const [galleryLoteNumero, setGalleryLoteNumero] = useState('all')
  const [galleryVentaLoteNumero, setGalleryVentaLoteNumero] = useState('all')
  const [galleryVentaStatus, setGalleryVentaStatus] = useState('all')
  const [galleryActionFilter, setGalleryActionFilter] = useState('all')
  const [gallerySearch, setGallerySearch] = useState('')
  const [highlightPlantId, setHighlightPlantId] = useState(null) // planta que se acaba de buscar: se resalta y se hace scroll hasta ella
  const [galleryMissingFilters, setGalleryMissingFilters] = useState(new Set())
  const [galleryFiltersOpen, setGalleryFiltersOpen] = useState(false)
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false) // buscador único (🔍)
  const [openCards, setOpenCards] = useState(() => new Set()) // tarjetas (ventas, compras, notas…) abiertas; por defecto solo se ve el título
  const toggleCard = key => setOpenCards(prev => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n })
  const [lastLabelsPdf, setLastLabelsPdf] = useState(null) // último PDF de etiquetas guardado (hasta marcarlo como impreso)
  const [globalSearchTerm, setGlobalSearchTerm] = useState('')
  const [filterGroup, setFilterGroup] = useState(null) // 'compra' | 'venta' | 'etiquetas' | null (grupo de filtros desplegado)
  const [galleryColorFilter, setGalleryColorFilter] = useState('all') // 'all' | '__none__' | nombre de color
  const [gallerySortBy, setGallerySortBy] = useState('color') // 'nombre' | 'color'
  const [customColorText, setCustomColorText] = useState('')
  const [optFotos, setOptFotos] = useState({ corriendo: false, texto: '' })
  const optFotosCancel = useRef(false)
  const [colorPickerFor, setColorPickerFor] = useState(null) // { ids: [...], title }
  const [labelSheetFor, setLabelSheetFor] = useState(null) // { id, title, idP, idC, nameP, nameC }: idP/nameP = disponibles (sin colocar), idC/nameC = colocadas (hoja de etiquetas de la tarjeta)
  const [colorScan, setColorScan] = useState(null) // { done, total } mientras detecta
  const colorRunning = useRef(false)
  const colorTried = useRef(new Set())
  const [catFilterSearch, setCatFilterSearch] = useState('')
  const [showInlineNewCategory, setShowInlineNewCategory] = useState(false)
  const [inlineNewCategoryName, setInlineNewCategoryName] = useState('')
  const [inlineNewCategoryEmoji, setInlineNewCategoryEmoji] = useState('🌿')
  const [provFilterSearch, setProvFilterSearch] = useState('')
  const [loteFilterSearch, setLoteFilterSearch] = useState('')
  const [ventaLoteFilterSearch, setVentaLoteFilterSearch] = useState('')
  const [activeSelector, setActiveSelector] = useState(null)
  const [categoriesSearch, setCategoriesSearch] = useState('')
  // Cada botón (Etiquetas, Tienda, Fotos, Carrusel) tiene su propia selección. Solo la de Etiquetas se conserva al cerrar la app.
  const [actionMode, setActionMode] = useState(null) // null | 'etiquetas' | 'tienda' | 'fotos' | 'carrusel'
  const [modeSets, setModeSets] = useState(() => { const o = readSelecciones(); return { etiquetas: new Set((readLabelsDraft() || {}).ids || []), tienda: new Set(o.tienda), fotos: new Set(o.fotos), carrusel: new Set(o.carrusel) } })
  const modeKey = actionMode || 'etiquetas'
  const selectedLabels = modeSets[modeKey]
  const setSelectedLabels = updater => setModeSets(prev => {
    const cur = prev[modeKey]
    const next = typeof updater === 'function' ? updater(cur) : updater
    return next === cur ? prev : { ...prev, [modeKey]: next }
  })
  const [photoModalPlantId, setPhotoModalPlantId] = useState(null)
  const [trashedPlants, setTrashedPlants] = useState([]) // plantas en la Papelera (deleted_at no nulo)
  const [trashOpen, setTrashOpen] = useState(false)
  const [photoEditorJob, setPhotoEditorJob] = useState(null) // { file, cb }: foto recién elegida, abierta en el editor antes de subirla
  const [confirmTrash, setConfirmTrash] = useState(null) // { mode: 'trash' | 'purge', plant, onSuccess }
  const [seedSheetId, setSeedSheetId] = useState(null) // lote de semillas abierto desde Galería/Tabla
  const [seedSheetSection, setSeedSheetSection] = useState('resumen')
  const [seedSheetMenuOpen, setSeedSheetMenuOpen] = useState(false)
  const [seedVentasFilter, setSeedVentasFilter] = useState('all') // 'all' | 'pedido' | 'pagado' | 'entregado'
  const [photoModalIndex, setPhotoModalIndex] = useState(0)
  const [photoModalMenuOpen, setPhotoModalMenuOpen] = useState(false)
  const [photoModalSection, setPhotoModalSection] = useState('fotos')
  const [mixRows, setMixRows] = useState([{ name: '', qty: '' }, { name: '', qty: '' }]) // variedades al separar un mix
  const [splittingMix, setSplittingMix] = useState(false)
  // Panel "Compra e inventario" del modal de planta: datos frescos de la BD + borrador editable
  const [plantInv, setPlantInv] = useState(null) // { plantId, compras, lotes }
  const [plantInvDraft, setPlantInvDraft] = useState(null)
  const [plantInvBase, setPlantInvBase] = useState(null) // copia del borrador al cargar/guardar, para saber si hay cambios
  const [savingPlantInv, setSavingPlantInv] = useState(false)
  const [plantInvMsg, setPlantInvMsg] = useState('')
  const photoModalSheetRef = useRef(null)
  const bulkLoteBuilderPhotoInputRef = useRef(null)
  const [bulkCategoryPickerFor, setBulkCategoryPickerFor] = useState(null) // 'loteBuilder' | null
  const [bulkCategorySearch, setBulkCategorySearch] = useState('')
  const [bulkChosenCategoryId, setBulkChosenCategoryId] = useState(null)
  const [labelSelectMenuOpen, setLabelSelectMenuOpen] = useState(false)
  const [isWideScreen, setIsWideScreen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 900)

  const [tableFilters, setTableFilters] = useState({
    categoria: 'all', proveedor: '', precioMin: '', precioMax: '',
    stockMin: '', stockMax: '', altura: '', nueva: 'all',
    descuento: 'all', proximamente: 'all', revisar: 'all', florecio: 'all', vendido: 'all', foto: 'all',
  })
  const [tableSort, setTableSort] = useState({ field: 'name', dir: 'asc' })

  function setTableFilter(field, value) {
    setTableFilters(prev => ({ ...prev, [field]: value }))
  }

  function toggleTableSort(field) {
    setTableSort(prev => prev.field === field ? { field, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { field, dir: 'asc' })
  }

  useEffect(() => {
    function handleResize() { setIsWideScreen(window.innerWidth >= 900) }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Antes de agregar las fotos a la compra, preguntamos si son todas de una categoría
  // particular (o "sin categoría" para decidir después), y recién ahí abrimos el selector de fotos.
  function chooseBulkCategory(catId) {
    setBulkChosenCategoryId(catId)
    const target = bulkCategoryPickerFor
    setBulkCategoryPickerFor(null)
    setBulkCategorySearch('')
    if (target === 'loteBuilder') {
      bulkLoteBuilderPhotoInputRef.current?.click()
    }
  }
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareOnlyStock, setShareOnlyStock] = useState(false)

  const [sharingNotes, setSharingNotes] = useState(false)
  const [gruposFotos, setGruposFotos] = useState(null) // fotos preparadas, en grupos de 10

  const [orders, setOrders] = useState([])
  const [approvingIds, setApprovingIds] = useState([])

  const [compras, setCompras] = useState([])
  const [lotes, setLotes] = useState([])
  const [ventaLotes, setVentaLotes] = useState([])
  const [ventaLoteBuilderOpen, setVentaLoteBuilderOpen] = useState(false)
  const [ventaLoteCliente, setVentaLoteCliente] = useState('')
  const [ventaLoteLines, setVentaLoteLines] = useState([])
  const [ventaLineForm, setVentaLineForm] = useState({ plant_id: '', quantity: '', unit_price: '', motivo: 'Venta manual (con precio)' })
  const [savingVentaLote, setSavingVentaLote] = useState(false)
  const [addToVentaLoteId, setAddToVentaLoteId] = useState(null)
  const [shareVentaMenuId, setShareVentaMenuId] = useState(null)
  const [shareMenuLado, setShareMenuLado] = useState('left') // de qué lado se abre el menú de compartir factura, para que no se corte en pantalla
  const [shareOrderMenuId, setShareOrderMenuId] = useState(null)
  const [loteBuilderOpen, setLoteBuilderOpen] = useState(false)
  const [loteStep, setLoteStep] = useState('header') // 'method' (elegir cómo ingresar) | 'header' (paso 1) | 'products' (paso 2)
  const [loteMethod, setLoteMethod] = useState('manual') // 'manual' | 'fotos' (el escaneo de factura tiene su propio flujo)
  const [loteAddMode, setLoteAddMode] = useState('choose') // 'choose' | 'search' | 'new'
  const [loteNota, setLoteNota] = useState('')
  const [loteProveedor, setLoteProveedor] = useState('')
  const [loteLines, setLoteLines] = useState([])
  const [lineForm, setLineForm] = useState({ plant_id: '', new_plant_name: '', new_plant_category: '', quantity: '', unit_cost: '', sale_price: '', file: null })
  const [loteLinePlantSearch, setLoteLinePlantSearch] = useState('')
  const [loteLinePlantCategory, setLoteLinePlantCategory] = useState('all')
  const [savingLote, setSavingLote] = useState(false)
  const [addToLoteId, setAddToLoteId] = useState(null)
  const [addToLoteForm, setAddToLoteForm] = useState({ plant_id: '', new_plant_name: '', new_plant_category: '', quantity: '', unit_cost: '', sale_price: '', file: null })
  const [savingAddToLote, setSavingAddToLote] = useState(false)
// --- ESTADO Y FUNCIÓN PARA LECTURA DE COMPRAS CON IA ---
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);

  async function handleAutoFillFromImage(file) {
    if (!file) return;
    
    setIsAnalyzingImage(true);
    try {
      const resizedBlob = await resizeImageForUpload(file);
      const formData = new FormData();
      formData.append('file', resizedBlob, 'foto.jpg');

      // Reemplaza esta URL por tu Endpoint o Supabase Edge Function
      const response = await fetch('https://hrtaqjjrktmuwqcibagx.supabase.co/functions/v1/analyze-purchase', {
        method: 'POST',
        headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydGFxampya3RtdXdxY2liYWd4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2NzY4NDQsImV4cCI6MjEwMDI1Mjg0NH0.Q1wJS8m7EwBG2MaFXqO50cbg2QeMCeo27tggsFPg4aU', apikey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydGFxampya3RtdXdxY2liYWd4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2NzY4NDQsImV4cCI6MjEwMDI1Mjg0NH0.Q1wJS8m7EwBG2MaFXqO50cbg2QeMCeo27tggsFPg4aU' },
        body: formData,
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`HTTP ${response.status}: ${errBody.slice(0, 300)}`);
      }

      const result = await response.json();
      const first = (result.items && result.items[0]) || {};

      // Autocompleta los campos del formulario
      setLineForm(prev => ({
        ...prev,
        new_plant_name: first.nombre || prev.new_plant_name || '',
        quantity: first.cantidad != null ? String(first.cantidad) : (prev.quantity || '1'),
        unit_cost: first.precio_unitario != null ? String(first.precio_unitario) : (prev.unit_cost || '0'),
      }));
    } catch (err) {
      console.error('Error al analizar imagen:', err);
      alert('No se pudieron extraer datos de la imagen. Por favor escríbelos manualmente.');
    } finally {
      setIsAnalyzingImage(false);
    }
  }

  // --- ESCANEAR FACTURA COMPLETA (varios productos a la vez) ---
  const [scanningFactura, setScanningFactura] = useState(false)
  const [facturaScanOpen, setFacturaScanOpen] = useState(false)
  const [facturaData, setFacturaData] = useState({ proveedor: '', fecha: '', items: [], envio: '', subtotal: '', total: '' })
  const [savingFactura, setSavingFactura] = useState(false)

  async function handleScanFacturaFile(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    setScanningFactura(true)
    try {
      const resizedBlob = await resizeImageForUpload(file)
      const formData = new FormData()
      formData.append('file', resizedBlob, 'factura.jpg')
      const response = await fetch('https://hrtaqjjrktmuwqcibagx.supabase.co/functions/v1/analyze-purchase', {
        method: 'POST',
        headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydGFxampya3RtdXdxY2liYWd4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2NzY4NDQsImV4cCI6MjEwMDI1Mjg0NH0.Q1wJS8m7EwBG2MaFXqO50cbg2QeMCeo27tggsFPg4aU', apikey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydGFxampya3RtdXdxY2liYWd4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2NzY4NDQsImV4cCI6MjEwMDI1Mjg0NH0.Q1wJS8m7EwBG2MaFXqO50cbg2QeMCeo27tggsFPg4aU' },
        body: formData,
      })
      if (!response.ok) {
        const errBody = await response.text()
        throw new Error(`HTTP ${response.status}: ${errBody.slice(0, 300)}`)
      }
      const result = await response.json()
      setFacturaData({
        proveedor: result.proveedor || '',
        fecha: result.fecha || '',
        items: (result.items || []).map(it => {
          const nombre = it.nombre || ''
          const m = buscarPlantaParecida(nombre, plants)
          return {
            nombre,
            cantidad: it.cantidad != null ? String(it.cantidad) : '1',
            precio_unitario: it.precio_unitario != null ? String(it.precio_unitario) : '0',
            plant_id: m.exacta ? m.exacta.id : (m.fuerte ? m.fuerte.id : ''), // '' = planta nueva; con id = se vincula a la que ya tienes (también si el nombre es casi igual)
            manual: false,                          // true cuando tú eliges a mano (ya no se recalcula)
            category_id: '',                        // categoría de la planta nueva (opcional; así nace con el código de su categoría)
          }
        }),
        envio: result.envio != null ? String(result.envio) : '',
        subtotal: result.subtotal != null ? String(result.subtotal) : '',
        total: result.total != null ? String(result.total) : '',
      })
      setFacturaScanOpen(true)
      setLoteBuilderOpen(false); setLoteStep('header'); setLoteAddMode('choose')
    } catch (err) {
      console.error('Error al escanear factura:', err)
      alert('No se pudo leer la factura automáticamente. Detalle: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setScanningFactura(false)
    }
  }

  function updateFacturaField(field, value) {
    setFacturaData(prev => ({ ...prev, [field]: value }))
  }

  function updateFacturaItem(index, field, value) {
    setFacturaData(prev => {
      const items = [...prev.items]
      const next = { ...items[index], [field]: value }
      if (field === 'plant_id') next.manual = true
      if (field === 'nombre' && !next.manual) {
        const m = buscarPlantaParecida(value, plants)
        next.plant_id = m.exacta ? m.exacta.id : (m.fuerte ? m.fuerte.id : '')
      }
      items[index] = next
      return { ...prev, items }
    })
  }

  function addFacturaItem() {
    setFacturaData(prev => ({ ...prev, items: [...prev.items, { nombre: '', cantidad: '1', precio_unitario: '0', plant_id: '', manual: false, category_id: '' }] }))
  }

  function removeFacturaItem(index) {
    setFacturaData(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }))
  }

  async function saveFacturaCompra() {
    const itemsValidos = facturaData.items.filter(it => it.nombre.trim())
    if (itemsValidos.length === 0) { alert('Agrega al menos un producto con nombre antes de guardar'); return }
    setSavingFactura(true)

    const loteInsert = { nota: 'Registrado por escaneo de factura', proveedor: facturaData.proveedor || null }
    if (facturaData.fecha) loteInsert.created_at = facturaData.fecha
    if (facturaData.envio) loteInsert.envio1 = Number(facturaData.envio) || 0

    const { data: lote, error: loteError } = await supabase.from('compra_lotes').insert(loteInsert).select().single()
    if (loteError) { alert('Error al crear la compra: ' + loteError.message); setSavingFactura(false); return }

    // Cada producto se vincula a la planta que ya existe (la que elegiste o la de mismo nombre) y solo
    // se crea una planta nueva si de verdad no existe. La compra queda enlazada por compras.plant_id.
    const creadasEnFactura = new Map() // nombre normalizado -> planta creada en esta misma factura
    const vinculadas = []
    for (const item of itemsValidos) {
      const nombre = item.nombre.trim()
      const quantity = Number(item.cantidad) || 1
      const unit_cost = Number(item.precio_unitario) || 0
      const key = normalizarNombrePlanta(nombre)

      let planta = item.plant_id ? plants.find(p => p.id === item.plant_id) : null
      if (!planta && !item.manual) { const mm = buscarPlantaParecida(nombre, plants); planta = mm.exacta || mm.fuerte || null }
      let reutilizada = false
      if (!planta) { planta = creadasEnFactura.get(key) || null; reutilizada = !!planta }
      let creada = false
      if (!planta) {
        const { data: nueva, error: plantError } = await supabase.from('plants').insert({
          name: nombre, category_id: item.category_id || null, price: 0, stock: 0, image_url: null, active: false, flagged: !item.category_id,
        }).select().single()
        if (plantError || !nueva) { alert('No se pudo crear la planta "' + nombre + '": ' + (plantError ? plantError.message : '')); continue }
        planta = nueva
        creada = true
        creadasEnFactura.set(key, nueva)
      } else if (!reutilizada) {
        vinculadas.push(planta.name)
      }

      const row = {
        plant_id: planta.id, plant_name: planta.name, ...(creada ? { new_plant_category: item.category_id || null } : {}),
        quantity, unit_cost, sale_price: null, image_url: null, total: quantity * unit_cost,
        proveedor: facturaData.proveedor || null, status: 'pedido', lote_id: lote.id,
        crea_planta: creada, // true = esta compra creó la planta (solo esas se pueden borrar junto con la compra)
      }
      const { error } = await supabase.from('compras').insert(row)
      if (error) {
        alert('Error al guardar "' + item.nombre + '": ' + error.message)
        if (creada) { await supabase.from('plants').delete().eq('id', planta.id); creadasEnFactura.delete(key) }
        continue
      }
    }

    setFacturaScanOpen(false)
    setFacturaData({ proveedor: '', fecha: '', items: [], envio: '', subtotal: '', total: '' })
    setSavingFactura(false)
    loadData()
    if (vinculadas.length > 0) alert('🔗 ' + vinculadas.length + ' producto(s) ya existían y se vincularon a esta compra sin duplicarlos:\n• ' + vinculadas.join('\n• '))
  }
  
  const [decrementos, setDecrementos] = useState([])
  const [decForm, setDecForm] = useState({ plant_id: '', quantity: '', motivo: '', motivo_otro: '', unit_price: '' })
  const [decPlantSearch, setDecPlantSearch] = useState('')
  const [decPlantCategory, setDecPlantCategory] = useState('all')
  const [movMenuOpen, setMovMenuOpen] = useState(false)
  const [savingDec, setSavingDec] = useState(false)

  const [movSearch, setMovSearch] = useState('')
  const [movStatusFilter, setMovStatusFilter] = useState('all')
  const [movTypeFilter, setMovTypeFilter] = useState('all')

  const [ingresosSearch, setIngresosSearch] = useState('')
  const [ingresosMenuOpen, setIngresosMenuOpen] = useState(false)
  const [editingLoteId, setEditingLoteId] = useState(null)
  const [editingVentaLoteId, setEditingVentaLoteId] = useState(null)
  const [ingresosDate, setIngresosDate] = useState('')
  const [ingresosCategoria, setIngresosCategoria] = useState('all')
  const [ingresosStatus, setIngresosStatus] = useState('all')
  const [ingresosSubTab, setIngresosSubTab] = useState('compras')

  const [seedBatches, setSeedBatches] = useState([])
  const [seedBatchEvents, setSeedBatchEvents] = useState([])
  const [sbFormOpen, setSbFormOpen] = useState(false)
  const [sbForm, setSbForm] = useState({
    origen: 'cosecha', plant_id: '', category_id: '', nombre: '', es_noid: false,
    proveedor: '', cantidad_semillas: '', fecha: '', price: '',
  })
  const [sbFormFile, setSbFormFile] = useState(null)
  const [replanteoForm, setReplanteoForm] = useState(null) // { batchId, fecha, texto, file }
  const [savingReplanteo, setSavingReplanteo] = useState(false)
  const [sbConvertId, setSbConvertId] = useState(null)
  const [editingSeedBatchId, setEditingSeedBatchId] = useState(null)
  const [sbConvertForm, setSbConvertForm] = useState({ nombre: '', category_id: '', price: '', stock: '' })
  const [sbNoteModalOpen, setSbNoteModalOpen] = useState(false)
  const [currentNoteSeedBatchId, setCurrentNoteSeedBatchId] = useState(null)
  const [sbNoteBlocks, setSbNoteBlocks] = useState([])
  const [sbNoteEditIndex, setSbNoteEditIndex] = useState(null)
  const [sbNoteEditText, setSbNoteEditText] = useState('')
  const [sbNoteCurrentText, setSbNoteCurrentText] = useState('')
  const [savingSbNote, setSavingSbNote] = useState(false)

  const [plants, setPlants] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  // Detección automática de color SOLO para plantas nuevas (pocas sin color). Si hay muchas
  // pendientes, se espera a que toques "Detectar colores" en Filtros (así no descarga cientos de fotos sin avisar).
  useEffect(() => {
    if (!authed || loading || colorRunning.current) return
    const pending = plants.filter(p => p.image_url && !p.color && !p.color_manual && !colorTried.current.has(p.id))
    if (pending.length > 0 && pending.length <= 5) runColorDetection(pending, true)
  }, [plants, authed, loading])

  // Botones flotantes (☰ y ⬆): aparecen al bajar en la página.
  const [showFloatNav, setShowFloatNav] = useState(false)
  useEffect(() => {
    function onScroll() { setShowFloatNav((window.scrollY || document.documentElement.scrollTop || 0) > 200) }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // La barra fija de la Galería (position: sticky) deja de funcionar si CUALQUIER contenedor padre tiene
  // overflow hidden/auto (por ejemplo, desde App.css). Aquí buscamos esos padres y les quitamos el overflow
  // mientras la Galería está abierta; al salir se restauran tal como estaban.
  useEffect(() => {
    if (view !== 'galeria' || loading) return
    const bar = document.getElementById('gallery-sticky-bar')
    if (!bar) return
    const changed = []
    let el = bar.parentElement
    while (el && el !== document.documentElement) {
      const cs = window.getComputedStyle(el)
      const clipsX = cs.overflowX === 'hidden' || cs.overflowX === 'auto' || cs.overflowX === 'scroll'
      const clipsY = cs.overflowY === 'hidden' || cs.overflowY === 'auto' || cs.overflowY === 'scroll'
      const realScroller = (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1
      if ((clipsX || clipsY) && !realScroller) {
        changed.push([el, el.style.overflowX, el.style.overflowY])
        el.style.overflowX = 'clip'
        el.style.overflowY = 'visible'
      }
      el = el.parentElement
    }
    return () => { changed.forEach(([node, x, y]) => { node.style.overflowX = x; node.style.overflowY = y }) }
  }, [view, loading])
  // true una vez que ya cargamos datos al menos una vez (para no ocultar las vistas en las recargas siguientes)
  const hasLoadedOnce = useRef(false)

  const [plantNotes, setPlantNotes] = useState([])
  const [floraciones, setFloraciones] = useState([])
  const [pups, setPups] = useState([])
  const [showCustomFloracionDate, setShowCustomFloracionDate] = useState(false)
  const [customFloracionDate, setCustomFloracionDate] = useState('')
  const [showCustomPupDate, setShowCustomPupDate] = useState(false)
  const [customPupDate, setCustomPupDate] = useState('')
  const [newPupCantidad, setNewPupCantidad] = useState('')
  const [showMoverPupsForm, setShowMoverPupsForm] = useState(false)
  const [moverPupsCantidad, setMoverPupsCantidad] = useState('')
  // Registro de siembras y pérdidas por planta (descuentan del stock)
  const [stockLog, setStockLog] = useState([])
  const [stockLogCantidad, setStockLogCantidad] = useState('')
  const [stockLogMotivo, setStockLogMotivo] = useState('')
  const [stockLogShowPerdida, setStockLogShowPerdida] = useState(false)
  const [stockLogShowHistorial, setStockLogShowHistorial] = useState(false)
  const [stockHist, setStockHist] = useState(null) // { plantId, rows, error } del historial automático de stock
  const [dupIgnorados, setDupIgnorados] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dup_ignorados') || '[]') } catch (e) { return [] }
  })
  const [mergeBusy, setMergeBusy] = useState(false)
  const [backupInProgress, setBackupInProgress] = useState(false)
  const [homeMenuOpen, setHomeMenuOpen] = useState(false)
  // Modo oscuro: se guarda en el celular; si nunca lo elegiste, sigue el modo del teléfono.
  const [modoOscuro, setModoOscuro] = useState(() => {
    try {
      const g = localStorage.getItem('diamantev-modo-oscuro')
      if (g === '1') return true
      if (g === '0') return false
    } catch (e) { /* sin almacenamiento */ }
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
  })
  useEffect(() => {
    // Oscurece toda la pantalla invirtiendo los colores; las fotos y videos se vuelven a invertir para verse normales.
    let st = document.getElementById('estilo-modo-oscuro')
    if (!st) {
      st = document.createElement('style')
      st.id = 'estilo-modo-oscuro'
      st.textContent = 'html.modo-oscuro{filter:invert(1) hue-rotate(180deg);background:#fff}'
        + 'html.modo-oscuro img,html.modo-oscuro video,html.modo-oscuro canvas,html.modo-oscuro iframe{filter:invert(1) hue-rotate(180deg)}'
      document.head.appendChild(st)
    }
    document.documentElement.classList.toggle('modo-oscuro', modoOscuro)
    try { localStorage.setItem('diamantev-modo-oscuro', modoOscuro ? '1' : '0') } catch (e) { /* sin almacenamiento */ }
  }, [modoOscuro])
  const [backupProgress, setBackupProgress] = useState('')
  const [showRetroCompraForm, setShowRetroCompraForm] = useState(false)
  const [retroCompraForm, setRetroCompraForm] = useState({ proveedor: '', fecha: '', quantity: '', unit_cost: '' })
  const [loteNoteModalOpen, setLoteNoteModalOpen] = useState(false)
  const [currentNoteLoteId, setCurrentNoteLoteId] = useState(null)
  const [loteNoteBlocks, setLoteNoteBlocks] = useState([])
  const [loteNoteCurrentText, setLoteNoteCurrentText] = useState('')
  const [categoryNotes, setCategoryNotes] = useState([])
  const [noteFilterCategory, setNoteFilterCategory] = useState('all')
  const [globalNoteSearch, setGlobalNoteSearch] = useState('')
  // Resultados del buscador de notas que vienen del diario de Days (solo lectura)
  const [daysResults, setDaysResults] = useState([])
  const [daysState, setDaysState] = useState('idle') // idle | buscando | ok | error
  const [daysError, setDaysError] = useState('')
  useEffect(() => {
    const t = globalNoteSearch.trim()
    if (!daysDisponible || t.length < 3) { setDaysResults([]); setDaysState('idle'); return }
    let cancelado = false
    setDaysState('buscando')
    const id = setTimeout(async () => {
      try {
        const r = await buscarEnDays(t)
        if (!cancelado) { setDaysResults(r); setDaysState('ok'); setDaysError('') }
      } catch (e) {
        if (!cancelado) { setDaysResults([]); setDaysState('error'); setDaysError((e && e.message) || String(e)) }
      }
    }, 450)
    return () => { cancelado = true; clearTimeout(id) }
  }, [globalNoteSearch])
  const [expandedCategoryGroups, setExpandedCategoryGroups] = useState(new Set())

  function toggleCategoryGroupExpanded(id) {
    setExpandedCategoryGroups(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const [categoryNoteModalOpen, setCategoryNoteModalOpen] = useState(false)
  const [categoryNoteEditIndex, setCategoryNoteEditIndex] = useState(null)
  const [categoryNoteEditText, setCategoryNoteEditText] = useState('')
  const [editingCategoryNoteId, setEditingCategoryNoteId] = useState(null)
  const [categoryNoteCategoryId, setCategoryNoteCategoryId] = useState('')
  const [categoryNoteBlocks, setCategoryNoteBlocks] = useState([])
  const [categoryNoteCurrentText, setCategoryNoteCurrentText] = useState('')
  const [savingCategoryNote, setSavingCategoryNote] = useState(false)
  const [savingLoteNote, setSavingLoteNote] = useState(false)
  const [plantNoteModalOpen, setPlantNoteModalOpen] = useState(false)
  const [currentNotePlantId, setCurrentNotePlantId] = useState(null)
  const [editingPlantNoteId, setEditingPlantNoteId] = useState(null)
  const [plantNoteBlocks, setPlantNoteBlocks] = useState([])
  const [plantNoteCurrentText, setPlantNoteCurrentText] = useState('')
  const [plantNoteEditIndex, setPlantNoteEditIndex] = useState(null)
  const [plantNoteEditText, setPlantNoteEditText] = useState('')
  const [savingPlantNote, setSavingPlantNote] = useState(false)
  const [isDictatingPlantNote, setIsDictatingPlantNote] = useState(false)
  const plantNoteRecognitionRef = useRef(null)
  const plantNoteWantDictationRef = useRef(false) // para reiniciar solo si la persona no lo detuvo a propósito
  const [isDictatingCategoryNote, setIsDictatingCategoryNote] = useState(false)
  const categoryNoteRecognitionRef = useRef(null)
  const categoryNoteWantDictationRef = useRef(false)

  const [newCatName, setNewCatName] = useState('')
  const [newCatParentId, setNewCatParentId] = useState('')
  const [newCatEmoji, setNewCatEmoji] = useState('🌿')
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)

  // El botón Atrás del celular cierra la pantalla/modal abierto en vez de salir de la app.
  // Si hay varias cosas abiertas a la vez, cierra primero la de más arriba (la última abierta).
  useBackableModal(view !== 'galeria', () => setView('galeria'))
  useBackableModal(loteBuilderOpen, () => { setLoteBuilderOpen(false); setLoteLines([]); setLoteNota(''); setLoteProveedor(''); setLoteStep('header'); setLoteAddMode('choose') })
  useBackableModal(!!activeSelector, () => setActiveSelector(null))
  useBackableModal(galleryFiltersOpen, () => setGalleryFiltersOpen(false))
  useBackableModal(shareModalOpen, () => setShareModalOpen(false))
  useBackableModal(!!bulkCategoryPickerFor, () => { setBulkCategoryPickerFor(null); setBulkCategorySearch('') })
  useBackableModal(labelQtyModalOpen, () => closeLabelModal())
  useBackableModal(categoryNoteModalOpen, () => setCategoryNoteModalOpen(false))
  useBackableModal(globalSearchOpen, () => setGlobalSearchOpen(false))
  useEffect(() => {
    if (!highlightPlantId || view !== 'galeria' || loading) return
    const t1 = setTimeout(() => {
      const el = document.querySelector(`[data-plant-id="${highlightPlantId}"]`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 250)
    const t2 = setTimeout(() => setHighlightPlantId(null), 5000)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [highlightPlantId, view, loading])
  useBackableModal(storeModalOpen, () => setStoreModalOpen(false))
  useBackableModal(intFormOpen, () => setIntFormOpen(false))
  useBackableModal(!!intPicker, () => setIntPicker(null))
  // Al salir de Ventas, el formulario de "Nueva venta" se cierra (y se limpia): al volver, solo se abre si tocas el botón
  useEffect(() => {
    if (view !== 'pedidos') { setVentaLoteBuilderOpen(false); setVentaLoteLines([]); setVentaLoteCliente('') }
  }, [view])
  useBackableModal(carouselModalOpen, () => { setCarouselModalOpen(false); setCarouselPickFor(null) })
  useEffect(() => { loadLastLabelsPDF().then(v => { if (v) setLastLabelsPdf(v) }).catch(() => {}) }, [])
  // La tienda y el link compartido ahora son lo mismo: una sola vez se ofrece poner en la tienda lo que solo estaba en el link
  useEffect(() => {
    if (!plants.length) return
    try {
      if (localStorage.getItem('diamantev_tienda_unificada')) return
      localStorage.setItem('diamantev_tienda_unificada', '1')
    } catch (e) { return }
    const pendientes = plants.filter(x => x.shared_visible && !x.marcado_cliente)
    if (pendientes.length === 0) return
    if (confirm(`Ahora la tienda y el link compartido son lo mismo.\n\nHay ${pendientes.length} planta(s) que solo estaban en el link. ¿Ponerlas también en la tienda?`)) {
      markSelectedCliente(new Set(pendientes.map(x => x.id)), true)
    }
  }, [plants])
  // Las plantas cargadas en Etiquetas (y sus cantidades) se guardan solas en este navegador
  useEffect(() => {
    try {
      if (modeSets.etiquetas.size === 0) localStorage.removeItem(LABELS_DRAFT_KEY)
      else localStorage.setItem(LABELS_DRAFT_KEY, JSON.stringify({ ids: Array.from(modeSets.etiquetas), idQty: labelQuantities, nameQty: labelNameQuantities, savedAt: new Date().toISOString() }))
    } catch (e) { /* nada */ }
  }, [modeSets.etiquetas, labelQuantities, labelNameQuantities])
  // Tienda, Fotos y Carrusel también recuerdan su última selección (para ir sumando o quitando)
  useEffect(() => {
    try {
      localStorage.setItem(SELECCIONES_KEY, JSON.stringify({ tienda: Array.from(modeSets.tienda), fotos: Array.from(modeSets.fotos), carrusel: Array.from(modeSets.carrusel) }))
    } catch (e) { /* nada */ }
  }, [modeSets.tienda, modeSets.fotos, modeSets.carrusel])
  // Una sola vez: la selección del Carrusel arranca con las plantas que ya están en el carrusel de la tienda
  useEffect(() => {
    if (!plants.length) return
    try {
      if (localStorage.getItem('diamantev_carrusel_precargado')) return
      localStorage.setItem('diamantev_carrusel_precargado', '1')
    } catch (e) { return }
    setModeSets(prev => (prev.carrusel.size ? prev : { ...prev, carrusel: new Set(plants.filter(x => x.coming_soon).map(x => x.id)) }))
  }, [plants])
  // Si una planta guardada ya no existe, sale de la selección
  useEffect(() => {
    if (!plants.length) return
    const validos = new Set(plants.map(x => x.id))
    setModeSets(prev => {
      let changed = false
      const out = {}
      Object.keys(prev).forEach(k => {
        const next = new Set(Array.from(prev[k]).filter(id => isSeedId(id) || validos.has(id)))
        if (next.size !== prev[k].size) { changed = true; out[k] = next } else out[k] = prev[k]
      })
      return changed ? out : prev
    })
  }, [plants])
  useBackableModal(!!photoModalPlantId, () => { setPhotoModalPlantId(null); setPhotoModalMenuOpen(false); setPhotoModalSection('fotos') })
  useBackableModal(plantNoteModalOpen, () => { setPlantNoteModalOpen(false); setEditingPlantNoteId(null) })
  useBackableModal(loteNoteModalOpen, () => setLoteNoteModalOpen(false))
  useBackableModal(sbNoteModalOpen, () => setSbNoteModalOpen(false))
  useBackableModal(facturaScanOpen, () => setFacturaScanOpen(false))
  useBackableModal(homeMenuOpen, () => setHomeMenuOpen(false))

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (!data.session && !error) borrarCache('datos')
      setAuthed(!!data.session)
      setCheckingSession(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') borrarCache('datos')
      setAuthed(!!session)
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // Muestra al instante la copia guardada en el celular mientras llegan los datos nuevos.
  useEffect(() => {
    if (!haySesionGuardada()) return
    let cancelado = false
    leerCache('datos').then(c => {
      if (cancelado || !c || hasLoadedOnce.current) return
      setCategories(c.cats || [])
      setPlants((c.pls || []).filter(p => !p.deleted_at))
      setTrashedPlants((c.pls || []).filter(p => p.deleted_at))
      setOrders(c.ords || [])
      setCompras(c.comps || [])
      setLotes(c.lts || [])
      setVentaLotes(c.vlts || [])
      setDecrementos(c.decs || [])
      setPlantNotes(c.pnts || [])
      setFloraciones(c.flrs || [])
      setPups(c.pps || [])
      setStockLog(c.slg || [])
      setSeedBatches(c.sbs || [])
      setSeedBatchEvents(c.sbevs || [])
      setCategoryNotes(c.catNotes || [])
      setIntercambiosOk(c.intercambiosOk !== false)
      setIntercambios(c.ints || [])
      setIntercambioItems(c.iits || [])
      hasLoadedOnce.current = true
      setLoading(false)
    })
    return () => { cancelado = true }
  }, [])

  useEffect(() => {
    if (authed) loadData()
    else hasLoadedOnce.current = false // al cerrar sesión, la próxima carga vuelve a ser "inicial"
  }, [authed])

  // Al abrir el modal de una planta (desde Galería, Tabla o Notas) se leen de la base de datos
  // sus datos de compra e inventario. Si no hay conexión, se usa lo que ya está cargado en memoria.
  useEffect(() => {
    if (!photoModalPlantId) {
      setPlantInv(null); setPlantInvDraft(null); setPlantInvBase(null); setPlantInvMsg('')
      return
    }
    let cancelled = false
    const plantId = photoModalPlantId
    ;(async () => {
      let plantRow = null, cs = null, ls = null
      try {
        const r1 = await supabase.from('plants').select('id, category_id, stock, stock_disponible, label_printed_count, label_placed_count, label_name_printed_count, label_name_placed_count, album_url').eq('id', plantId).single()
        const r2 = await supabase.from('compras').select('*').eq('plant_id', plantId).order('created_at', { ascending: false })
        if (!r1.error && !r2.error) {
          plantRow = r1.data
          cs = r2.data || []
          const loteIds = [...new Set(cs.map(c => c.lote_id).filter(Boolean))]
          if (loteIds.length === 0) ls = []
          else {
            const r3 = await supabase.from('compra_lotes').select('*').in('id', loteIds)
            if (!r3.error) ls = r3.data || []
          }
        }
      } catch (e) { /* sin conexión: se usan los datos en memoria */ }
      if (cancelled) return
      if (!plantRow || !cs || !ls) {
        plantRow = plants.find(pl => pl.id === plantId) || null
        cs = compras.filter(c => c.plant_id === plantId).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        ls = lotes.filter(l => cs.some(c => c.lote_id === l.id))
      }
      const draft = {
        plantId,
        categoryId: plantRow?.category_id || '',
        stock: String(plantRow?.stock ?? 0),
        stockDisponible: String(plantRow?.stock_disponible ?? plantRow?.stock ?? 0),
        // printed / namePrinted = DISPONIBLES (sin colocar); placed / namePlaced = colocadas. En la base, total = disponibles + colocadas.
        printed: String(Math.max(0, (Number(plantRow?.label_printed_count) || 0) - (Number(plantRow?.label_placed_count) || 0))),
        placed: String(plantRow?.label_placed_count || 0),
        namePrinted: String(Math.max(0, (Number(plantRow?.label_name_printed_count) || 0) - (Number(plantRow?.label_name_placed_count) || 0))),
        namePlaced: String(plantRow?.label_name_placed_count || 0),
        albumUrl: plantRow?.album_url || '',
        ...invCompraFields(cs, ls, cs[0]?.id),
      }
      setPlantInv({ plantId, compras: cs, lotes: ls })
      setPlantInvDraft(draft)
      setPlantInvBase(draft)
      setPlantInvMsg('')
    })()
    return () => { cancelled = true }
  }, [photoModalPlantId, photoModalPlantId ? compras.filter(c => c.plant_id === photoModalPlantId).length : 0]) // se recarga también si cambia el número de compras de esta planta (ej. al unir una repetida)

  useEffect(() => {
    if (!plantNoteModalOpen && plantNoteRecognitionRef.current) {
      plantNoteWantDictationRef.current = false
      plantNoteRecognitionRef.current.stop()
    }
    if (!categoryNoteModalOpen && categoryNoteRecognitionRef.current) {
      categoryNoteWantDictationRef.current = false
      categoryNoteRecognitionRef.current.stop()
    }
  }, [plantNoteModalOpen])

  useEffect(() => {
    queueLength().then(setPendingCount)
    function handleOnline() { syncOfflineQueue() }
    window.addEventListener('online', handleOnline)
    if (isOnline()) syncOfflineQueue()
    return () => window.removeEventListener('online', handleOnline)
  }, [authed])

  async function syncOfflineQueue() {
    if (!isOnline()) return
    const len = await queueLength()
    if (len === 0) return
    setSyncing(true)
    await processQueue({
      decremento: async (payload) => {
        await supabase.from('decrementos').insert(payload.decremento)
        if (payload.plantId) {
          const { data: current } = await supabase.from('plants').select('stock').eq('id', payload.plantId).single()
          if (current) {
            await supabase.from('plants').update({ stock: Math.max(0, current.stock - payload.quantity) }).eq('id', payload.plantId)
          }
        }
      },
      compra_lote_group: async (payload) => {
        const { data: lote, error: loteError } = await supabase
          .from('compra_lotes').insert({ nota: payload.nota, proveedor: payload.proveedor }).select().single()
        if (loteError) throw loteError
        for (const line0 of payload.lines) {
          // Si la línea "nueva" ya existe en el catálogo, se vincula a esa planta en vez de duplicarla
          const yaExiste = (!line0.plant_id && line0.new_plant_name) ? buscarPlantaParecida(line0.new_plant_name, plants).exacta : null
          const line = yaExiste ? { ...line0, plant_id: yaExiste.id, plant_name: yaExiste.name } : line0
          const usingNew = !line.plant_id && line.new_plant_name
          const quantity = Number(line.quantity)
          const unit_cost = Number(line.unit_cost)
          const sale_price = line.sale_price ? Number(line.sale_price) : null
          let image_url = null
          if (line.file) image_url = await uploadImage(line.file)
          const row = usingNew
            ? { plant_id: null, plant_name: line.plant_name, new_plant_category: line.new_plant_category, quantity, unit_cost, sale_price, image_url, total: quantity * unit_cost, proveedor: payload.proveedor, status: 'pedido', lote_id: lote.id }
            : { plant_id: line.plant_id, plant_name: line.plant_name, quantity, unit_cost, sale_price, image_url, total: quantity * unit_cost, proveedor: payload.proveedor, status: 'pedido', lote_id: lote.id }
          const { data: insertedCompra, error } = await supabase.from('compras').insert(row).select().single()
          if (error) throw error
          if (usingNew) {
            const { data: newPlant } = await supabase.from('plants').insert({
              name: line.plant_name,
              category_id: line.new_plant_category || null,
              price: sale_price || 0,
              stock: 0,
              image_url: image_url || null,
              active: false,
              flagged: !line.new_plant_category,
            }).select().single()
            if (newPlant) await supabase.from('compras').update({ plant_id: newPlant.id, crea_planta: true }).eq('id', insertedCompra.id)
          }
        }
      },
      compra_add_line: async (payload) => {
        const usingNew = !payload.plant_id && payload.new_plant_name
        let image_url = null
        if (payload.file) image_url = await uploadImage(payload.file)
        const row = usingNew
          ? { plant_id: null, plant_name: payload.new_plant_name, new_plant_category: payload.new_plant_category, quantity: payload.quantity, unit_cost: payload.unit_cost, sale_price: payload.sale_price, image_url, total: payload.quantity * payload.unit_cost, proveedor: payload.proveedor, status: payload.status, lote_id: payload.loteId }
          : { plant_id: payload.plant_id, plant_name: payload.plant_name, quantity: payload.quantity, unit_cost: payload.unit_cost, sale_price: payload.sale_price, image_url, total: payload.quantity * payload.unit_cost, proveedor: payload.proveedor, status: payload.status, lote_id: payload.loteId }
        if (payload.status === 'pagado' || payload.status === 'recibido') row.fecha_pago = new Date().toISOString()
        if (payload.status === 'recibido') row.fecha_recibido = new Date().toISOString()
        const { data: insertedCompra, error } = await supabase.from('compras').insert(row).select().single()
        if (error) throw error
        if (payload.status === 'recibido' && !usingNew && payload.plant_id) {
          const { data: current } = await supabase.from('plants').select('stock').eq('id', payload.plant_id).single()
          if (current) {
            const updates = { stock: current.stock + payload.quantity }
            if (image_url) updates.image_url = image_url
            await supabase.from('plants').update(updates).eq('id', payload.plant_id)
          }
        } else if (usingNew) {
          const { data: newPlant } = await supabase.from('plants').insert({
            name: payload.new_plant_name,
            category_id: payload.new_plant_category,
            price: payload.sale_price || 0,
            stock: payload.status === 'recibido' ? payload.quantity : 0,
            image_url: image_url || null,
            active: false,
          }).select().single()
          if (newPlant) await supabase.from('compras').update({ plant_id: newPlant.id, crea_planta: true }).eq('id', insertedCompra.id)
        }
      },
      lote_note: async (payload) => {
        const finalBlocks = []
        for (const b of payload.blocks) {
          if (b.type === 'text') finalBlocks.push(b)
          else if (b.url) finalBlocks.push(b)
          else {
            const url = await uploadImage(b.file, 'category-notes')
            if (url) finalBlocks.push({ type: b.type, url })
          }
        }
        const { error } = await supabase.from('compra_lotes').update({ content_blocks: finalBlocks }).eq('id', payload.loteId)
        if (error) throw error
      },
      plant_note: async (payload) => {
        const finalBlocks = []
        for (const b of payload.blocks) {
          if (b.type === 'text') finalBlocks.push(b)
          else if (b.url) finalBlocks.push(b)
          else {
            const url = await uploadImage(b.file, 'category-notes')
            if (url) finalBlocks.push({ type: b.type, url })
          }
        }
        const { error } = payload.editingNoteId
          ? await supabase.from('plant_notes').update({ content_blocks: finalBlocks }).eq('id', payload.editingNoteId)
          : await supabase.from('plant_notes').insert({ plant_id: payload.plantId, content_blocks: finalBlocks })
        if (error) throw error
      },
    })
    setPendingCount(await queueLength())
    setSyncing(false)
    loadData()
  }

  async function loadData() {
    // Solo la PRIMERA carga muestra "Cargando..." y oculta las vistas. Las recargas siguientes
    // (que se llaman después de casi cualquier acción) se hacen en segundo plano: así la pantalla
    // no se desmonta, no se pierde el scroll ni la pestaña/sección en la que estabas.
    if (!hasLoadedOnce.current) setLoading(true)
    // Si alguna consulta falla (sin señal), no se borra lo que ya se está viendo.
    let fallo = false
    const leer = async (q) => { const r = await q; if (r.error) fallo = true; return r.data }
    const cats = await leer(supabase.from('categories').select('*').order('name'))
    const pls = await leer(supabase.from('plants').select('*').order('name'))
    const ords = await leer(supabase.from('orders').select('*, order_items(*)').order('id', { ascending: false }))
    const comps = await leer(supabase.from('compras').select('*').order('created_at', { ascending: false }))
    const lts = await leer(supabase.from('compra_lotes').select('*').order('numero', { ascending: false }))
    const vlts = await leer(supabase.from('venta_lotes').select('*').order('created_at', { ascending: false }))
    const decs = await leer(supabase.from('decrementos').select('*').order('created_at', { ascending: false }))
    const pnts = await leer(supabase.from('plant_notes').select('*').order('created_at', { ascending: false }))
    const flrs = await leer(supabase.from('floraciones').select('*').order('fecha', { ascending: false }))
    const pps = await leer(supabase.from('plant_pups').select('*').order('fecha', { ascending: false }))
    const slg = await leer(supabase.from('plant_stock_log').select('*').order('created_at', { ascending: false }))
    const sbs = await leer(supabase.from('seed_batches').select('*').order('fecha', { ascending: false }))
    const sbevs = await leer(supabase.from('seed_batch_events').select('*').order('fecha', { ascending: false }))
    const catNotes = await leer(supabase.from('category_notes').select('*').order('updated_at', { ascending: false }))
    if (fallo && hasLoadedOnce.current) { setLoading(false); return }
    setSeedBatches(sbs || [])
    setSeedBatchEvents(sbevs || [])
    setCategoryNotes(catNotes || [])
    setCategories(cats || [])
    setPlants((pls || []).filter(p => !p.deleted_at))
    setTrashedPlants((pls || []).filter(p => p.deleted_at))
    setOrders(ords || [])
    setCompras(comps || [])
    setLotes(lts || [])
    setVentaLotes(vlts || [])
    setDecrementos(decs || [])
    setPlantNotes(pnts || [])
    setFloraciones(flrs || [])
    setPups(pps || [])
    setStockLog(slg || [])
    let intercambiosOkLocal = true, intsLocal = [], iitsLocal = []
    try {
      const { data: ints, error: eInt } = await supabase.from('intercambios').select('*').order('id', { ascending: false })
      const { data: iits, error: eIit } = await supabase.from('intercambio_items').select('*').order('id')
      if (eInt || eIit) { intercambiosOkLocal = false; setIntercambiosOk(false); setIntercambios([]); setIntercambioItems([]) }
      else {
        intsLocal = ints || []; iitsLocal = iits || []; setIntercambiosOk(true); setIntercambios(intsLocal); setIntercambioItems(iitsLocal)
        // Arregla los nombres que quedaron viejos en intercambios anteriores (planta renombrada después)
        const viejos = new Map()
        for (const x of iitsLocal) {
          const pl = (pls || []).find(q => String(q.id) === String(x.plant_id))
          if (pl && pl.name !== x.plant_name) viejos.set(String(pl.id), pl.name)
        }
        if (viejos.size) {
          for (const [pid, nombre] of viejos) await supabase.from('intercambio_items').update({ plant_name: nombre }).eq('plant_id', pid)
          iitsLocal = iitsLocal.map(x => (viejos.has(String(x.plant_id)) ? { ...x, plant_name: viejos.get(String(x.plant_id)) } : x))
          setIntercambioItems(iitsLocal)
        }
        const { error: eConf } = await supabase.from('intercambio_items').select('confirmado').limit(1)
        setIntConfOk(!eConf)
        const { error: eTipo } = await supabase.from('intercambio_items').select('tipo').limit(1)
        setIntTipoOk(!eTipo)
        const { error: eSem } = await supabase.from('intercambio_items').select('seed_batch_id').limit(1)
        setIntSemOk(!eSem)
      }
    } catch (e) { intercambiosOkLocal = false; setIntercambiosOk(false) }
    if (!fallo) {
      guardarCache('datos', {
        cats: cats || [], pls: pls || [], ords: ords || [], comps: comps || [], lts: lts || [], vlts: vlts || [],
        decs: decs || [], pnts: pnts || [], flrs: flrs || [], pps: pps || [], slg: slg || [], sbs: sbs || [],
        sbevs: sbevs || [], catNotes: catNotes || [], intercambiosOk: intercambiosOkLocal,
        ints: intsLocal, iits: iitsLocal,
      })
    }
    hasLoadedOnce.current = true
    setLoading(false)
  }

  async function handleLogin(e) {
    e.preventDefault()
    setLoggingIn(true)
    setFailed(false)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setFailed(true)
    }
    setLoggingIn(false)
  }

  async function handleForgotPassword(e) {
    e.preventDefault()
    if (!resetEmail.trim()) return
    setSendingReset(true)
    const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
      redirectTo: window.location.origin + window.location.pathname,
    })
    setSendingReset(false)
    if (error) {
      alert('Error al enviar el correo: ' + error.message)
      return
    }
    setResetSent(true)
  }

  async function handleUpdatePassword(e) {
    e.preventDefault()
    if (!newPassword.trim()) return
    setUpdatingPassword(true)
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    setUpdatingPassword(false)
    if (error) {
      alert('Error al actualizar la contraseña: ' + error.message)
      return
    }
    setNewPassword('')
    setRecoveryMode(false)
    alert('Contraseña actualizada. Ya puedes usarla la próxima vez que entres.')
  }

  async function handleLogout() {
    await borrarCache('datos')
    await supabase.auth.signOut()
  }

  // Optimiza las fotos que ya están en Supabase Storage, sobrescribiéndolas en el MISMO archivo (la dirección no cambia,
  // así no hay que tocar la base de datos). Solo toca fotos de más de 300 KB y solo si ganan al menos un 20 %.
  async function optimizarFotosAntiguas(limite) {
    if (optFotos.corriendo) return
    if (!confirm(limite ? `Prueba: se optimizarán hasta ${limite} fotos y se sobrescribirán (no hay vuelta atrás con esas fotos). ¿Seguir?` : 'Se optimizarán TODAS las fotos pesadas y se sobrescribirán. Las originales no se pueden recuperar. ¿Seguir?')) return
    optFotosCancel.current = false
    setOptFotos({ corriendo: true, texto: 'Buscando fotos…' })
    let hechas = 0, saltadas = 0, ahorro = 0
    try {
      for (const bucket of ['plant-photos', 'category-notes']) {
        let offset = 0
        while (true) {
          const { data: lista, error } = await supabaseStorage.storage.from(bucket).list('', { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } })
          if (error) throw new Error(error.message)
          if (!lista || lista.length === 0) break
          for (const it of lista) {
            if (optFotosCancel.current) throw new Error('__cancelado__')
            if (limite && hechas >= limite) throw new Error('__limite__')
            const tam = Number(it.metadata?.size) || 0
            const tipo = String(it.metadata?.mimetype || '')
            if (!it.id || !tipo.startsWith('image/') || /gif|svg/i.test(tipo) || tam < 300 * 1024) { saltadas++; continue }
            setOptFotos({ corriendo: true, texto: `${bucket}: ${it.name} (${(tam / 1048576).toFixed(1)} MB) — optimizadas ${hechas}, ahorro ${(ahorro / 1048576).toFixed(1)} MB` })
            const url = supabaseStorage.storage.from(bucket).getPublicUrl(it.name).data.publicUrl
            let blob
            try { const r = await fetch(`${url}?t=${Date.now()}`); if (!r.ok) throw new Error('descarga'); blob = await r.blob() } catch (e) { saltadas++; continue }
            const original = new File([blob], it.name, { type: blob.type || tipo })
            const nueva = await comprimirImagen(original, 1600, 0.82, true)
            if (nueva === original || nueva.size > original.size * 0.8) { saltadas++; continue }
            const { error: eUp } = await supabaseStorage.storage.from(bucket).upload(it.name, nueva, { upsert: true, contentType: nueva.type, cacheControl: '3600' })
            if (eUp) throw new Error('No se pudo sobrescribir: ' + eUp.message + '\n\nSi dice "row-level security" o "policy", falta permitir actualizar archivos. Ejecuta en el SQL Editor de tu proyecto de almacenamiento el archivo permitir_optimizar_fotos.sql')
            hechas++
            ahorro += original.size - nueva.size
          }
          if (lista.length < 100) break
          offset += 100
        }
      }
      setOptFotos({ corriendo: false, texto: `✅ Listo: ${hechas} foto(s) optimizadas, ${(ahorro / 1048576).toFixed(1)} MB ahorrados. (${saltadas} omitidas: ya eran livianas, videos u otros.)` })
    } catch (e) {
      const m = String(e.message || e)
      if (m === '__limite__') setOptFotos({ corriendo: false, texto: `✅ Prueba terminada: ${hechas} foto(s) optimizadas, ${(ahorro / 1048576).toFixed(1)} MB ahorrados. Revisa en Galería que se vean bien.` })
      else if (m === '__cancelado__') setOptFotos({ corriendo: false, texto: `⏹️ Detenido: ${hechas} foto(s) optimizadas, ${(ahorro / 1048576).toFixed(1)} MB ahorrados.` })
      else { setOptFotos({ corriendo: false, texto: `⚠️ Se detuvo: ${m}` }); alert(m) }
    }
  }

  // ---------- Ingresos (compras agrupadas en lotes) ----------
  // Carga masiva dentro de "Nueva compra": cada foto se agrega directo a la lista de
  // productos (como una línea "planta nueva" más), sin subirla todavía — recién se sube
  // al tocar "Guardar compra", igual que el resto de las líneas.
  function addBulkPhotosToLoteBuilder(fileList) {
    const files = Array.from(fileList || [])
    if (files.length === 0) return
    const startIndex = loteLines.length
    const newEntries = files.map((file, i) => {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim()
      const name = baseName || `Planta sin nombre ${startIndex + i + 1}`
      return {
        plant_id: '',
        new_plant_name: name,
        new_plant_category: bulkChosenCategoryId || null,
        plant_name: name,
        quantity: '1',
        unit_cost: '0',
        sale_price: '',
        file,
      }
    })
    setLoteLines(prev => [...prev, ...newEntries])
  }

  function addLineToLote(e) {
    e.preventDefault()
    const usingNew = !lineForm.plant_id && lineForm.new_plant_name
    if ((!lineForm.plant_id && !usingNew) || !lineForm.quantity) {
      alert('Selecciona una planta o escribe el nombre de una nueva, y completa la cantidad')
      return false
    }
    if (usingNew && !lineForm.new_plant_category) {
      alert('Selecciona una categoría para la planta nueva')
      return false
    }
    if (usingNew) {
      const { exacta, parecidas } = buscarPlantaParecida(lineForm.new_plant_name, plants)
      if (exacta) {
        alert(`Ya existe una planta llamada "${exacta.name}". Selecciónala de la lista "Selecciona planta existente" en vez de escribirla como nueva, para no duplicarla.`)
        return false
      }
      if (parecidas.length > 0 && !confirm(`Hay plantas parecidas en tu catálogo:\n• ${parecidas.map(p => p.name).join('\n• ')}\n\n¿Aun así es una planta NUEVA?\n(Cancelar = volver y elegir la que ya existe)`)) {
        return false
      }
    }
    const plant = lineForm.plant_id ? plants.find(p => p.id === lineForm.plant_id) : null
    setLoteLines(prev => [...prev, { ...lineForm, plant_name: usingNew ? lineForm.new_plant_name : (plant ? plant.name : '') }])
    setLineForm({ plant_id: '', new_plant_name: '', new_plant_category: '', quantity: '', unit_cost: '', sale_price: '', file: null })
    return true
  }

  function removeLoteLine(index) {
    setLoteLines(prev => prev.filter((_, i) => i !== index))
  }

  async function saveLote() {
    if (loteLines.length === 0) { alert('Agrega al menos una planta a la compra'); return }
    setSavingLote(true)

    if (!isOnline()) {
      await addToQueue('compra_lote_group', { nota: loteNota, proveedor: loteProveedor, lines: loteLines })
      setLoteNota('')
      setLoteProveedor('')
      setLoteLines([])
      setLoteBuilderOpen(false)
      setSavingLote(false)
      setPendingCount(await queueLength())
      alert('Sin conexión: la compra se guardó en el celular y se subirá sola cuando vuelva la señal.')
      return
    }

    const { data: lote, error: loteError } = await supabase
      .from('compra_lotes').insert({ nota: loteNota, proveedor: loteProveedor }).select().single()
    if (loteError) { alert('Error al crear la compra: ' + loteError.message); setSavingLote(false); return }

    // Si una línea "nueva" (por ejemplo, una foto cargada en masa) coincide con una planta que ya existe,
    // se vincula a esa planta en vez de duplicarla. Solo se crea una planta cuando de verdad es nueva.
    const creadasEnCompra = new Map()
    const vinculadas = []
    for (const line of loteLines) {
      const quantity = Number(line.quantity)
      const unit_cost = Number(line.unit_cost)
      const sale_price = line.sale_price ? Number(line.sale_price) : null
      let image_url = null
      if (line.file) image_url = await uploadImage(line.file)

      let plantId = line.plant_id || null
      let plantName = line.plant_name
      let creada = false
      const key = normalizarNombrePlanta(line.new_plant_name)
      if (!plantId && line.new_plant_name) {
        const ya = buscarPlantaParecida(line.new_plant_name, plants).exacta
        const reuse = ya || creadasEnCompra.get(key)
        if (reuse) {
          plantId = reuse.id
          plantName = reuse.name
          if (ya) vinculadas.push(ya.name)
        } else {
          const { data: newPlant, error: plantError } = await supabase.from('plants').insert({
            name: line.plant_name,
            category_id: line.new_plant_category || null,
            price: sale_price || 0,
            stock: 0,
            image_url: image_url || null,
            active: false,
            flagged: !line.new_plant_category,
          }).select().single()
          if (plantError || !newPlant) { alert('No se pudo crear la planta "' + line.plant_name + '": ' + (plantError ? plantError.message : '')); continue }
          plantId = newPlant.id
          creada = true
          creadasEnCompra.set(key, newPlant)
        }
      }

      const row = {
        plant_id: plantId, plant_name: plantName, ...(creada ? { new_plant_category: line.new_plant_category } : {}),
        quantity, unit_cost, sale_price, image_url, total: quantity * unit_cost,
        proveedor: loteProveedor, status: 'pedido', lote_id: lote.id,
        crea_planta: creada, // true = esta compra creó la planta
      }
      const { error } = await supabase.from('compras').insert(row)
      if (error) {
        alert('Error al guardar una de las plantas: ' + error.message)
        if (creada) { await supabase.from('plants').delete().eq('id', plantId); creadasEnCompra.delete(key) }
        continue
      }
    }
    setLoteNota('')
    setLoteProveedor('')
    setLoteLines([])
    setLoteBuilderOpen(false)
    setSavingLote(false)
    loadData()
    if (vinculadas.length > 0) alert('🔗 ' + vinculadas.length + ' planta(s) ya existían y se vincularon a esta compra sin duplicarlas:\n• ' + vinculadas.join('\n• '))
  }

  async function saveAddToLote(lote) {
    const usingNew = !addToLoteForm.plant_id && addToLoteForm.new_plant_name
    if ((!addToLoteForm.plant_id && !usingNew) || !addToLoteForm.quantity) {
      alert('Selecciona una planta o escribe el nombre de una nueva, y completa la cantidad')
      return
    }
    if (usingNew && !addToLoteForm.new_plant_category) {
      alert('Selecciona una categoría para la planta nueva')
      return
    }
    if (usingNew) {
      const { exacta, parecidas } = buscarPlantaParecida(addToLoteForm.new_plant_name, plants)
      if (exacta) {
        alert(`Ya existe una planta llamada "${exacta.name}". Selecciónala de la lista de plantas existentes en vez de escribirla como nueva, para no duplicarla.`)
        return
      }
      if (parecidas.length > 0 && !confirm(`Hay plantas parecidas en tu catálogo:\n• ${parecidas.map(p => p.name).join('\n• ')}\n\n¿Aun así es una planta NUEVA?\n(Cancelar = volver y elegir la que ya existe)`)) {
        return
      }
    }
    setSavingAddToLote(true)
    const plant = addToLoteForm.plant_id ? plants.find(p => p.id === addToLoteForm.plant_id) : null
    const quantity = Number(addToLoteForm.quantity)
    const unit_cost = Number(addToLoteForm.unit_cost) || 0
    const sale_price = addToLoteForm.sale_price ? Number(addToLoteForm.sale_price) : null

    // Toma el mismo estado que ya tienen las demás líneas de esta compra
    const lineasDeEsteLote = compras.filter(c => c.lote_id === lote.id)
    const status = lineasDeEsteLote.some(c => c.status === 'recibido')
      ? 'recibido'
      : lineasDeEsteLote.some(c => c.status === 'pagado')
        ? 'pagado'
        : 'pedido'

    if (!isOnline()) {
      await addToQueue('compra_add_line', {
        plant_id: addToLoteForm.plant_id || null,
        plant_name: plant ? plant.name : '',
        new_plant_name: addToLoteForm.new_plant_name,
        new_plant_category: addToLoteForm.new_plant_category,
        quantity, unit_cost, sale_price,
        file: addToLoteForm.file,
        proveedor: lote.proveedor,
        status,
        loteId: lote.id,
      })
      setAddToLoteForm({ plant_id: '', new_plant_name: '', new_plant_category: '', quantity: '', unit_cost: '', sale_price: '', file: null })
      setAddToLoteId(null)
      setSavingAddToLote(false)
      setPendingCount(await queueLength())
      alert('Sin conexión: se guardó en el celular y se subirá sola cuando vuelva la señal.')
      return
    }

    let image_url = null
    if (addToLoteForm.file) image_url = await uploadImage(addToLoteForm.file)

    const row = usingNew
      ? { plant_id: null, plant_name: addToLoteForm.new_plant_name, new_plant_category: addToLoteForm.new_plant_category, quantity, unit_cost, sale_price, image_url, total: quantity * unit_cost, proveedor: lote.proveedor, status, lote_id: lote.id }
      : { plant_id: addToLoteForm.plant_id, plant_name: plant ? plant.name : '', quantity, unit_cost, sale_price, image_url, total: quantity * unit_cost, proveedor: lote.proveedor, status, lote_id: lote.id }

    if (status === 'pagado' || status === 'recibido') row.fecha_pago = new Date().toISOString()
    if (status === 'recibido') row.fecha_recibido = new Date().toISOString()

    const { data: insertedCompra, error } = await supabase.from('compras').insert(row).select().single()
    if (error) { alert('Error al agregar la planta: ' + error.message); setSavingAddToLote(false); return }

    // La foto se aplica de inmediato si es una planta existente (no afecta el stock)
    if (!usingNew && plant && image_url) {
      await supabase.from('plants').update({ image_url }).eq('id', plant.id)
    }

    if (status === 'recibido' && !usingNew && plant) {
      // Compra de planta existente ya recibida: sumar stock de inmediato
      await supabase.from('plants').update({ stock: plant.stock + quantity }).eq('id', plant.id)
    } else if (usingNew) {
      // Planta nueva: se crea de inmediato en Galería (con stock 0 si aún no llega), y se enlaza a la compra
      const { data: newPlant } = await supabase.from('plants').insert({
        name: addToLoteForm.new_plant_name,
        category_id: addToLoteForm.new_plant_category,
        price: sale_price || 0,
        stock: status === 'recibido' ? quantity : 0,
        image_url: image_url || null,
        active: false,
      }).select().single()
      if (newPlant) await supabase.from('compras').update({ plant_id: newPlant.id, crea_planta: true }).eq('id', insertedCompra.id)
    }

    setAddToLoteForm({ plant_id: '', new_plant_name: '', new_plant_category: '', quantity: '', unit_cost: '', sale_price: '', file: null })
    setAddToLoteId(null)
    setSavingAddToLote(false)
    loadData()
  }

  // Carga masiva de fotos dentro de una compra que ya existe (ej. "Jardín propio · Amarillis").
  // Cada foto = una planta (nombre = nombre del archivo). Si ya existe una con ese nombre, solo se vincula y no se duplica.
  async function addBulkPhotosToExistingLote(lote, fileList) {
    const files = Array.from(fileList || [])
    if (files.length === 0) return
    const catId = addToLoteForm.new_plant_category
    if (!catId) { alert('Primero elige la categoría de las plantas nuevas (en "Selecciona categoría") y luego las fotos.'); return }
    if (!isOnline()) { alert('Para cargar varias fotos necesitas conexión.'); return }
    if (!confirm(`Se agregarán ${files.length} planta(s) a la compra #${lote.numero}. ¿Continuar?`)) return
    setSavingAddToLote(true)
    let creadas = 0, vinculadas = 0, fallidas = 0
    const existentes = [...plants]
    for (const file of files) {
      const nombre = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Planta sin nombre'
      const { exacta } = buscarPlantaParecida(nombre, existentes)
      const image_url = await uploadImage(file)
      const base = { plant_name: exacta ? exacta.name : nombre, quantity: 1, unit_cost: 0, sale_price: null, image_url, total: 0, proveedor: lote.proveedor || null, status: 'recibido', lote_id: lote.id, fecha_pago: new Date().toISOString(), fecha_recibido: new Date().toISOString() }
      if (exacta) {
        const { error } = await supabase.from('compras').insert({ ...base, plant_id: exacta.id })
        if (error) { fallidas++; continue }
        await supabase.from('plants').update({ stock: (Number(exacta.stock) || 0) + 1, ...(exacta.image_url ? {} : { image_url }) }).eq('id', exacta.id)
        vinculadas++
      } else {
        const { data: nueva, error: ep } = await supabase.from('plants').insert({ name: nombre, category_id: catId, price: 0, stock: 1, image_url, active: false }).select().single()
        if (ep || !nueva) { fallidas++; continue }
        const { error } = await supabase.from('compras').insert({ ...base, plant_id: nueva.id, crea_planta: true })
        if (error) { await supabase.from('plants').delete().eq('id', nueva.id); fallidas++; continue }
        existentes.push(nueva)
        creadas++
      }
    }
    setSavingAddToLote(false)
    await loadData()
    alert(`Listo: ${creadas} planta(s) nueva(s), ${vinculadas} vinculada(s) a plantas que ya existían${fallidas ? `, ${fallidas} con error` : ''}.`)
  }

  async function markLotePagado(loteId) {
    if (approvingIds.includes(loteId)) return
    const lineas = compras.filter(c => c.lote_id === loteId && c.status === 'pedido')
    if (lineas.length === 0) return
    setApprovingIds(prev => [...prev, loteId])
    const ids = lineas.map(c => c.id)
    // Se marca también la casilla "pagado" de cada planta, para que coincida con la compra completa.
    const patch = { status: 'pagado', pagado: true, fecha_pago: new Date().toISOString() }
    const undo = patchLocal(setCompras, compras, ids, patch) // se ve al instante
    const { error } = await supabase.from('compras').update(patch).in('id', ids) // una sola llamada
    if (error) { undo(); alert('No se pudo marcar como pagado: ' + error.message) }
    setApprovingIds(prev => prev.filter(id => id !== loteId))
  }

  async function markLoteRecibido(loteId) {
    if (approvingIds.includes(loteId)) return
    const lineas = compras.filter(c => c.lote_id === loteId && c.status === 'pagado' && !recibidoDe(c))
    if (lineas.length === 0) return
    setApprovingIds(prev => [...prev, loteId])
    const ids = lineas.map(c => c.id)
    // Se marcan también las casillas "pagado" y "recibido" de cada planta: así, si luego las tocas una por una,
    // la app sabe que ya se recibieron y no vuelve a sumar el stock.
    const patch = { status: 'recibido', pagado: true, recibido: true, fecha_recibido: new Date().toISOString() }
    const undo = patchLocal(setCompras, compras, ids, patch) // se ve al instante
    const { error } = await supabase.from('compras').update(patch).in('id', ids) // una sola llamada
    if (error) {
      undo()
      alert('No se pudo marcar como recibido: ' + error.message)
    } else {
      const stockNow = {}
      for (const c of lineas) await applyRecepcionAPlanta(c, stockNow)
    }
    setApprovingIds(prev => prev.filter(id => id !== loteId))
  }

  async function deleteLote(loteId) {
    if (!confirm('¿Eliminar esta compra completa? Se borrarán todas las plantas registradas en ella. Esta acción no se puede deshacer.')) return
    const deletedNumero = lotes.find(l => l.id === loteId)?.numero
    const lineas = compras.filter(c => c.lote_id === loteId)
    for (const c of lineas) {
      if (c.status === 'recibido' && c.plant_id) {
        const { data: current } = await supabase.from('plants').select('stock').eq('id', c.plant_id).single()
        if (current) {
          await supabase.from('plants').update({ stock: Math.max(0, current.stock - c.quantity) }).eq('id', c.plant_id)
        }
      }
    }
    // Solo se consideran para borrar las plantas que ESTA compra creó (crea_planta). Las que ya existían
    // antes y solo se vincularon a la compra nunca se borran: conservan sus fotos y notas.
    const plantIds = [...new Set(lineas.filter(c => c.crea_planta && c.plant_id).map(c => c.plant_id))]
    const { error: comprasError } = await supabase.from('compras').delete().eq('lote_id', loteId)
    if (comprasError) {
      alert('Error al borrar las plantas de la compra: ' + comprasError.message)
      return
    }
    const { error: loteError } = await supabase.from('compra_lotes').delete().eq('id', loteId)
    if (loteError) {
      alert('Error al borrar la compra: ' + loteError.message)
      return
    }
    // Se borran solo las plantas creadas por esta compra que no tengan nada más (ya se borraron las
    // líneas de esta compra, así que "otras compras" cuenta las de otras facturas).
    for (const plantId of plantIds) {
      if (await plantaTieneHistorial(plantId)) continue
      await supabase.from('plants').delete().eq('id', plantId)
    }
    await renumberLotesAfterDelete('compra_lotes', lotes, deletedNumero)
    loadData()
  }

  async function cancelVentaLote(loteId) {
    const lote = ventaLotes.find(l => l.id === loteId)
    if (!lote) return
    if (lote.status === 'cancelada') { alert('Esta venta ya está cancelada.'); return }
    const motivo = prompt('¿Por qué se cancela esta venta? (ej. "Cliente no pagó", "Se arrepintió")')
    if (motivo === null) return // el usuario le dio "Cancelar" al prompt, no seguimos
    const lineas = decrementos.filter(d => d.lote_id === loteId)
    for (const d of lineas) {
      if (d.plant_id) {
        const { data: current } = await supabase.from('plants').select('stock, stock_disponible').eq('id', d.plant_id).single()
        if (current) {
          await supabase.from('plants').update({ stock: current.stock + d.quantity, stock_disponible: (current.stock_disponible ?? current.stock ?? 0) + d.quantity }).eq('id', d.plant_id)
        }
      }
    }
    const { error } = await supabase
      .from('venta_lotes')
      .update({ status: 'cancelada', motivo_cancelacion: motivo || 'Sin motivo especificado' })
      .eq('id', loteId)
    if (error) {
      alert('Error al cancelar la venta: ' + error.message)
      return
    }
    loadData()
  }

  async function deleteVentaLote(loteId) {
    if (!confirm('¿Eliminar esta venta completa? Se borrarán todas las plantas registradas en ella. Esta acción no se puede deshacer.')) return
    const lote = ventaLotes.find(l => l.id === loteId)
    const deletedNumero = lote?.numero
    const yaCancelada = lote?.status === 'cancelada'
    const lineas = decrementos.filter(d => d.lote_id === loteId)
    if (!yaCancelada) {
      for (const d of lineas) {
        if (d.plant_id) {
          const { data: current } = await supabase.from('plants').select('stock, stock_disponible').eq('id', d.plant_id).single()
          if (current) {
            await supabase.from('plants').update({ stock: current.stock + d.quantity, stock_disponible: (current.stock_disponible ?? current.stock ?? 0) + d.quantity }).eq('id', d.plant_id)
          }
        }
      }
    }
    const { error: decError } = await supabase.from('decrementos').delete().eq('lote_id', loteId)
    if (decError) {
      alert('Error al borrar las plantas de la venta: ' + decError.message)
      return
    }
    const { error: loteError } = await supabase.from('venta_lotes').delete().eq('id', loteId)
    if (loteError) {
      alert('Error al borrar la venta: ' + loteError.message)
      return
    }
    await renumberLotesAfterDelete('venta_lotes', ventaLotes, deletedNumero)
    loadData()
  }

  // Quita UNA planta de una venta (sin borrar la venta entera) y devuelve su cantidad al stock.
  async function quitarLineaVenta(d, lote) {
    const lineas = decrementos.filter(x => x.lote_id === lote.id)
    if (lineas.length <= 1) {
      alert('Esta es la única planta de la venta. Para quitarla, usa "🗑️ Eliminar" y se borra toda la venta.')
      return
    }
    const qty = Number(d.quantity) || 0
    const yaCancelada = lote.status === 'cancelada'
    const devuelve = qty > 0 && !yaCancelada
    const aviso = devuelve
      ? `¿Quitar "${d.plant_name}" (${qty} u.) de esta venta? Se devolverán ${qty} al stock.`
      : `¿Quitar "${d.plant_name}" de esta venta?`
    if (!confirm(aviso)) return
    // Primero se borra la línea; si eso falla, el stock no se toca.
    const { error } = await supabase.from('decrementos').delete().eq('id', d.id)
    if (error) { alert('No se pudo quitar la planta: ' + error.message); return }
    if (devuelve) {
      if (d.plant_id) {
        const { data: cur } = await supabase.from('plants').select('stock, stock_disponible').eq('id', d.plant_id).single()
        if (cur) {
          await supabase.from('plants').update({ stock: (cur.stock || 0) + qty, stock_disponible: (cur.stock_disponible ?? cur.stock ?? 0) + qty }).eq('id', d.plant_id)
        }
      } else if (d.seed_batch_id) {
        const { data: cur } = await supabase.from('seed_batches').select('stock').eq('id', d.seed_batch_id).single()
        if (cur) await supabase.from('seed_batches').update({ stock: (cur.stock || 0) + qty }).eq('id', d.seed_batch_id)
      }
    }
    loadData()
  }

  async function updateLoteProveedor(lote, value) {
    const { error } = await supabase.from('compra_lotes').update({ proveedor: value }).eq('id', lote.id)
    if (error) { alert('Error al guardar el cambio: ' + error.message); return }
    // Actualiza también el proveedor de todas las líneas de esta compra, para mantenerlo consistente
    await supabase.from('compras').update({ proveedor: value }).eq('lote_id', lote.id)
    loadData()
  }

  async function updateLoteExtra(lote, field, value) {
    const num = Number(value) || 0
    const { error } = await supabase.from('compra_lotes').update({ [field]: num }).eq('id', lote.id)
    if (error) { alert('Error al guardar el cambio: ' + error.message); return }
    loadData()
  }

  async function updateOrderExtra(order, field, value) {
    const num = Number(value) || 0
    const { error } = await supabase.from('orders').update({ [field]: num }).eq('id', order.id)
    if (error) { alert('Error al guardar el cambio: ' + error.message); return }
    loadData()
  }

  function orderProration(order) {
    const items = (order.order_items || []).map(it => {
      const plant = plants.find(p => p.id === it.plant_id)
      const unitPrice = it.price ?? plant?.price ?? 0
      return { ...it, _plant: plant, _unitPrice: Number(unitPrice) }
    })
    const subtotal = items.reduce((sum, it) => sum + it._unitPrice * Number(it.quantity), 0)
    const extras = Number(order.envio1 || 0) + Number(order.envio2 || 0) + Number(order.varios || 0)
    const withExtra = items.map(it => {
      const value = it._unitPrice * Number(it.quantity)
      const proportion = subtotal > 0 ? value / subtotal : 0
      const prorated = proportion * extras
      return { ...it, _value: value, _prorated: prorated, _lineTotal: value + prorated }
    })
    return { subtotal, extras, total: subtotal + extras, items: withExtra }
  }

  const [compraDrafts, setCompraDrafts] = useState({})
  const [loteDrafts, setLoteDrafts] = useState({})

  function setLineDraft(compraId, field, value) {
    setCompraDrafts(prev => ({ ...prev, [compraId]: { ...prev[compraId], [field]: value } }))
  }

  function setLoteDraftField(loteId, field, value) {
    setLoteDrafts(prev => ({ ...prev, [loteId]: { ...prev[loteId], [field]: value } }))
  }

  async function commitCompraLineDraft(compra, draft) {
    if (!draft) return
    const updates = {}
    if (draft.plant_name !== undefined) updates.plant_name = draft.plant_name
    const quantity = draft.quantity !== undefined ? (Number(draft.quantity) || 0) : Number(compra.quantity)
    const unit_cost = draft.unit_cost !== undefined ? (Number(draft.unit_cost) || 0) : Number(compra.unit_cost)
    if (draft.quantity !== undefined) updates.quantity = quantity
    if (draft.unit_cost !== undefined) updates.unit_cost = unit_cost
    if (draft.quantity !== undefined || draft.unit_cost !== undefined) updates.total = quantity * unit_cost
    if (draft.sale_price !== undefined) updates.sale_price = draft.sale_price === '' ? null : Number(draft.sale_price)
    if (draft.proveedor !== undefined) updates.proveedor = draft.proveedor
    if (Object.keys(updates).length === 0) return
    const { error } = await supabase.from('compras').update(updates).eq('id', compra.id)
    if (error) { alert(`Error al guardar "${draft.plant_name || compra.plant_name}": ${error.message}`); return }
    if (draft.quantity !== undefined) await ajustarStockPorCantidadCompra(compra, quantity)
    // Si cambió el nombre de una línea enlazada a una planta, se renombra también la planta
    const newName = (draft.plant_name ?? '').trim()
    if (compra.plant_id && newName && newName !== compraNombre(compra)) await renombrarPlantaEverywhere(compra.plant_id, newName)
  }

  async function commitLoteDraft(lote) {
    const draft = loteDrafts[lote.id]
    if (!draft) return
    const updates = {}
    if (draft.proveedor !== undefined) updates.proveedor = draft.proveedor
    if (draft.fecha !== undefined && draft.fecha) updates.created_at = new Date(draft.fecha + 'T12:00:00').toISOString()
    if (draft.envio1 !== undefined) updates.envio1 = Number(draft.envio1) || 0
    if (draft.envio2 !== undefined) updates.envio2 = Number(draft.envio2) || 0
    if (draft.varios !== undefined) updates.varios = Number(draft.varios) || 0
    if (Object.keys(updates).length === 0) return
    const { error } = await supabase.from('compra_lotes').update(updates).eq('id', lote.id)
    if (error) alert('Error al guardar los datos de la compra: ' + error.message)
  }

  async function finishEditingLote(lote, lineas) {
    await commitLoteDraft(lote)
    for (const c of lineas) {
      if (compraDrafts[c.id]) await commitCompraLineDraft(c, compraDrafts[c.id])
    }
    setCompraDrafts(prev => {
      const next = { ...prev }
      lineas.forEach(c => delete next[c.id])
      return next
    })
    setLoteDrafts(prev => {
      const next = { ...prev }
      delete next[lote.id]
      return next
    })
    setEditingLoteId(null)
    await loadData()
  }

  async function updateCompraField(compra, field, rawValue) {
    let updates = {}
    if (field === 'plant_name') {
      updates.plant_name = rawValue
    } else if (field === 'quantity') {
      const quantity = Number(rawValue) || 0
      updates.quantity = quantity
      updates.total = quantity * Number(compra.unit_cost)
    } else if (field === 'unit_cost') {
      const unit_cost = Number(rawValue) || 0
      updates.unit_cost = unit_cost
      updates.total = Number(compra.quantity) * unit_cost
    } else if (field === 'sale_price') {
      updates.sale_price = rawValue === '' ? null : Number(rawValue)
    } else if (field === 'proveedor') {
      updates.proveedor = rawValue
    } else if (field === 'image_url') {
      updates.image_url = rawValue
    }
    const { error } = await supabase.from('compras').update(updates).eq('id', compra.id)
    if (error) { alert('Error al guardar el cambio: ' + error.message); return }
    if (field === 'quantity') await ajustarStockPorCantidadCompra(compra, updates.quantity)
    if (field === 'plant_name') {
      const newName = (rawValue ?? '').trim()
      if (compra.plant_id && newName && newName !== compraNombre(compra)) await renombrarPlantaEverywhere(compra.plant_id, newName)
    }
    // La foto de una línea de compra pasa de inmediato a la Galería (a la planta enlazada),
    // sin esperar a que la compra se reciba. Si la planta tiene otra foto, se pregunta antes de cambiarla.
    if (field === 'image_url' && rawValue && compra.plant_id) {
      const plantaDeLaLinea = plants.find(p => p.id === compra.plant_id)
      const cambiarGaleria = plantaDeLaLinea && plantaDeLaLinea.image_url !== rawValue && (
        !plantaDeLaLinea.image_url || plantaDeLaLinea.image_url === compra.image_url ||
        confirm(`¿Cambiar también la foto de "${plantaDeLaLinea.name}" en la Galería?`))
      if (cambiarGaleria) {
        const { error: errFoto } = await supabase.from('plants').update({ image_url: rawValue }).eq('id', plantaDeLaLinea.id)
        if (!errFoto) setPlants(prev => prev.map(p => (p.id === plantaDeLaLinea.id ? { ...p, image_url: rawValue } : p)))
      }
    }
    loadData()
  }

  // Nombre "vivo" de una línea de compra: si la línea está enlazada a una planta (plant_id),
  // se muestra el nombre ACTUAL de esa planta, así los renombres hechos en la Tabla se reflejan
  // solos en Ingresos. Si no hay planta enlazada, se usa el texto guardado en la compra.
  // Foto de una línea de compra: la suya, o si no tiene, la de la planta enlazada.
  function compraFoto(c) {
    if (c.image_url) return c.image_url
    const plant = c.plant_id ? plants.find(p => p.id === c.plant_id) : null
    return plant?.image_url || null
  }

  function compraNombre(c) {
    const plant = c.plant_id ? plants.find(p => p.id === c.plant_id) : null
    return plant?.name || c.plant_name || ''
  }

  // Efecto de recibir una compra sobre su planta (stock, activa, foto), en Supabase y en el estado local.
  // stockNow acumula el stock ya sumado en esta misma tanda, por si varias líneas son de la misma planta.
  async function applyRecepcionAPlanta(c, stockNow = {}) {
    if (c.plant_id) {
      const plant = plants.find(p => p.id === c.plant_id)
      if (!plant) return
      const updates = { stock: (stockNow[plant.id] ?? plant.stock) + c.quantity }
      if (c.new_plant_category) updates.active = true
      if (c.image_url) updates.image_url = c.image_url
      const { error } = await supabase.from('plants').update(updates).eq('id', plant.id)
      if (error) { alert(`La compra quedó recibida, pero no se pudo sumar el stock de "${plant.name}": ${error.message}`); return }
      stockNow[plant.id] = updates.stock
      setPlants(prev => prev.map(p => (p.id === plant.id ? { ...p, ...updates } : p)))
    } else if (c.plant_name) {
      // Compatibilidad con compras antiguas creadas antes de que la planta se generara de inmediato
      const { data: newPlant, error } = await supabase.from('plants').insert({
        name: c.plant_name,
        category_id: c.new_plant_category || null,
        price: c.sale_price || 0,
        stock: c.quantity,
        image_url: c.image_url || null,
        active: true,
        flagged: !c.new_plant_category,
      }).select().single()
      if (error || !newPlant) { alert(`La compra quedó recibida, pero no se pudo crear la planta "${c.plant_name}".`); return }
      await supabase.from('compras').update({ plant_id: newPlant.id }).eq('id', c.id)
      setPlants(prev => [...prev, newPlant])
      setCompras(prev => prev.map(x => (x.id === c.id ? { ...x, plant_id: newPlant.id } : x)))
    }
  }

  // Pagado y Recibido se guardan por separado -- se pueden marcar y desmarcar en cualquier orden,
  // para poder corregir un error (ej. "recibido" marcado antes de tiempo, sin haber pagado).
  async function toggleCompraFlag(compra, flag, value) {
    if (approvingIds.includes(compra.id)) return
    setApprovingIds(prev => [...prev, compra.id])
    const pagado = flag === 'pagado' ? value : pagadoDe(compra)
    const recibido = flag === 'recibido' ? value : recibidoDe(compra)
    const wasRecibido = recibidoDe(compra)
    const patch = { [flag]: value, status: recibido ? 'recibido' : pagado ? 'pagado' : 'pedido' }
    if (flag === 'pagado' && value) patch.fecha_pago = new Date().toISOString()
    if (flag === 'recibido' && value) patch.fecha_recibido = new Date().toISOString()
    const undo = patchLocal(setCompras, compras, [compra.id], patch) // se ve al instante
    const { error } = await supabase.from('compras').update(patch).eq('id', compra.id)
    if (error) { undo(); alert('No se pudo actualizar: ' + error.message); setApprovingIds(prev => prev.filter(id => id !== compra.id)); return }
    if (flag === 'recibido' && value && !wasRecibido) await applyRecepcionAPlanta(compra) // solo la primera vez que se marca
    if (flag === 'recibido' && !value && wasRecibido && compra.plant_id) {
      // Al desmarcar "recibido" se resta lo que se había sumado; si no, al volver a marcarlo el stock se contaba dos veces.
      const plant = plants.find(pl => pl.id === compra.plant_id)
      if (plant) {
        const nuevo = Math.max(0, (Number(plant.stock) || 0) - (Number(compra.quantity) || 0))
        const upd = { stock: nuevo }
        if (plant.stock_disponible != null) upd.stock_disponible = Math.min(Number(plant.stock_disponible) || 0, nuevo)
        const { error: e2 } = await supabase.from('plants').update(upd).eq('id', plant.id)
        if (!e2) setPlants(prev => prev.map(pl => (pl.id === plant.id ? { ...pl, ...upd } : pl)))
      }
    }
    setApprovingIds(prev => prev.filter(id => id !== compra.id))
  }

  async function updateCompraAnticipo(compra, value) {
    const patch = { anticipo: value }
    const undo = patchLocal(setCompras, compras, [compra.id], patch)
    const { error } = await supabase.from('compras').update(patch).eq('id', compra.id)
    if (error) { undo(); alert('No se pudo guardar el abono: ' + error.message) }
  }

  // ---------- Nota libre por compra ----------
  function openLoteNote(lote) {
    setCurrentNoteLoteId(lote.id)
    setLoteNoteBlocks(lote.content_blocks || [])
    setLoteNoteCurrentText('')
    setLoteNoteModalOpen(true)
  }

  function insertPhotoBlockToLoteNote(file) {
    if (!file) return
    setLoteNoteBlocks(prev => {
      const next = [...prev]
      if (loteNoteCurrentText.trim()) next.push({ type: 'text', content: loteNoteCurrentText })
      next.push({ type: 'photo', file })
      return next
    })
    setLoteNoteCurrentText('')
  }

  function insertVideoBlockToLoteNote(file) {
    if (!file) return
    setLoteNoteBlocks(prev => {
      const next = [...prev]
      if (loteNoteCurrentText.trim()) next.push({ type: 'text', content: loteNoteCurrentText })
      next.push(bloqueVideo(file))
      return next
    })
    setLoteNoteCurrentText('')
  }

  function removeLastLoteNoteBlock() {
    setLoteNoteBlocks(prev => prev.slice(0, -1))
  }

  async function saveLoteNote() {
    if (!currentNoteLoteId) return
    const blocks = [...loteNoteBlocks]
    if (loteNoteCurrentText.trim()) blocks.push({ type: 'text', content: loteNoteCurrentText })
    setSavingLoteNote(true)

    if (!isOnline()) {
      await addToQueue('lote_note', { loteId: currentNoteLoteId, blocks })
      setLoteNoteBlocks([])
      setLoteNoteCurrentText('')
      setSavingLoteNote(false)
      setLoteNoteModalOpen(false)
      setPendingCount(await queueLength())
      alert('Sin conexión: la nota se guardó en el celular y se subirá sola cuando vuelva la señal.')
      return
    }

    const finalBlocks = []
    for (const b of blocks) {
      if (b.type === 'text') {
        finalBlocks.push(b)
      } else if (b.url) {
        finalBlocks.push(b)
      } else {
        const url = await uploadImage(b.file, 'category-notes')
        if (url) finalBlocks.push({ type: b.type, url })
      }
    }
    const { error } = await supabase.from('compra_lotes').update({ content_blocks: finalBlocks }).eq('id', currentNoteLoteId)
    if (error) { alert('Error al guardar la nota: ' + error.message); setSavingLoteNote(false); return }
    setLoteNoteBlocks([])
    setLoteNoteCurrentText('')
    setSavingLoteNote(false)
    setLoteNoteModalOpen(false)
    loadData()
  }

  // ---------- Notas (separadas de las plantas, ej. notas por categoría o generales) ----------
  function openNewCategoryNote() {
    setEditingCategoryNoteId(null)
    setCategoryNoteCategoryId('')
    setCategoryNoteBlocks([])
    setCategoryNoteCurrentText('')
    setCategoryNoteEditIndex(null)
    setCategoryNoteModalOpen(true)
  }

  function openEditCategoryNote(note) {
    setEditingCategoryNoteId(note.id)
    setCategoryNoteCategoryId(note.category_id || '')
    setCategoryNoteBlocks(note.content_blocks || [])
    setCategoryNoteCurrentText('')
    setCategoryNoteEditIndex(null)
    setCategoryNoteModalOpen(true)
  }

  function commitCategoryNoteText() {
    if (!categoryNoteCurrentText.trim()) return
    setCategoryNoteBlocks(prev => [...prev, { type: 'text', content: categoryNoteCurrentText.trim(), at: new Date().toISOString() }])
    setCategoryNoteCurrentText('')
  }
  function startEditCategoryNoteBlock(i) {
    setCategoryNoteEditIndex(i)
    setCategoryNoteEditText(categoryNoteBlocks[i].content)
  }
  function cancelEditCategoryNoteBlock() {
    setCategoryNoteEditIndex(null)
    setCategoryNoteEditText('')
  }
  function saveEditCategoryNoteBlock() {
    setCategoryNoteBlocks(prev => prev.map((b, i) => (i === categoryNoteEditIndex ? { ...b, content: categoryNoteEditText, editedAt: new Date().toISOString() } : b)))
    cancelEditCategoryNoteBlock()
  }
  function deleteCategoryNoteBlock(i) {
    if (!confirm('¿Borrar esta entrada de la nota?')) return
    setCategoryNoteBlocks(prev => prev.filter((_, idx) => idx !== i))
    if (categoryNoteEditIndex === i) cancelEditCategoryNoteBlock()
  }

  function insertPhotoBlockToCategoryNote(files) {
    const list = files instanceof FileList || Array.isArray(files) ? Array.from(files) : (files ? [files] : [])
    if (list.length === 0) return
    setCategoryNoteBlocks(prev => {
      const next = [...prev]
      if (categoryNoteCurrentText.trim()) next.push({ type: 'text', content: categoryNoteCurrentText.trim(), at: new Date().toISOString() })
      list.forEach(file => next.push({ type: 'photo', file, at: new Date().toISOString() }))
      return next
    })
    setCategoryNoteCurrentText('')
  }

  // Dictado por voz para "Notas" (igual que en las notas de cada planta). Solo funciona en
  // navegadores con reconocimiento de voz web (Chrome en Android); en iPhone no está disponible.
  function toggleCategoryNoteDictation() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('El dictado por este botón no está disponible en este navegador (funciona en Chrome para Android). En iPhone, usa el micrófono del teclado para dictar directo en el cuadro de texto.')
      return
    }
    if (isDictatingCategoryNote) {
      categoryNoteWantDictationRef.current = false
      categoryNoteRecognitionRef.current?.stop()
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'es-ES'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = event => {
      let finalText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalText += event.results[i][0].transcript
      }
      if (finalText.trim()) {
        setCategoryNoteCurrentText(prev => (prev.trim() ? prev.trim() + ' ' : '') + finalText.trim())
      }
    }
    recognition.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') categoryNoteWantDictationRef.current = false }
    recognition.onend = () => {
      if (categoryNoteWantDictationRef.current) { try { recognition.start(); return } catch { /* seguir y apagar */ } }
      setIsDictatingCategoryNote(false)
    }
    categoryNoteWantDictationRef.current = true
    recognition.start()
    categoryNoteRecognitionRef.current = recognition
    setIsDictatingCategoryNote(true)
  }

  function insertVideoBlockToCategoryNote(file) {
    if (!file) return
    setCategoryNoteBlocks(prev => {
      const next = [...prev]
      if (categoryNoteCurrentText.trim()) next.push({ type: 'text', content: categoryNoteCurrentText.trim(), at: new Date().toISOString() })
      next.push(bloqueVideo(file))
      return next
    })
    setCategoryNoteCurrentText('')
  }

  function removeLastCategoryNoteBlock() {
    setCategoryNoteBlocks(prev => prev.slice(0, -1))
  }

  async function saveCategoryNote() {
    const blocks = [...categoryNoteBlocks]
    if (categoryNoteCurrentText.trim()) blocks.push({ type: 'text', content: categoryNoteCurrentText.trim(), at: new Date().toISOString() })
    if (blocks.length === 0) { alert('Escribe algo o agrega una foto/video antes de guardar'); return }
    setSavingCategoryNote(true)
    const finalBlocks = []
    for (const b of blocks) {
      if (b.type === 'text') {
        finalBlocks.push(b)
      } else if (b.url) {
        finalBlocks.push(b)
      } else {
        const url = await uploadImage(b.file, 'category-notes')
        if (url) { const { file, ...rest } = b; finalBlocks.push({ ...rest, url }) }
      }
    }
    if (editingCategoryNoteId) {
      const { error } = await supabase.from('category_notes').update({ content_blocks: finalBlocks, category_id: categoryNoteCategoryId || null, updated_at: new Date().toISOString() }).eq('id', editingCategoryNoteId)
      if (error) { alert('Error al guardar la nota: ' + error.message); setSavingCategoryNote(false); return }
    } else {
      const { error } = await supabase.from('category_notes').insert({ content_blocks: finalBlocks, category_id: categoryNoteCategoryId || null })
      if (error) { alert('Error al guardar la nota: ' + error.message); setSavingCategoryNote(false); return }
    }
    setCategoryNoteBlocks([])
    setCategoryNoteCurrentText('')
    setSavingCategoryNote(false)
    setCategoryNoteModalOpen(false)
    loadData()
  }

  async function deleteCategoryNote(id) {
    if (!confirm('¿Borrar esta nota permanentemente?')) return
    await supabase.from('category_notes').delete().eq('id', id)
    loadData()
  }

  // Pagado y Entregado se guardan por separado -- se pueden marcar y desmarcar en cualquier orden.
  async function toggleOrderFlag(order, flag, value) {
    if (approvingIds.includes(order.id)) return
    setApprovingIds(prev => [...prev, order.id])
    const pagado = flag === 'pagado' ? value : pagadoDe(order)
    const entregado = flag === 'entregado' ? value : entregadoDe(order)
    const patch = { [flag]: value, status: entregado ? 'entregado' : pagado ? 'pagado' : 'pedido' }
    if (flag === 'pagado' && value) patch.fecha_pago = new Date().toISOString()
    if (flag === 'entregado' && value) patch.fecha_entrega = new Date().toISOString()
    const undo = patchLocal(setOrders, orders, [order.id], patch) // se ve al instante
    const { error } = await supabase.from('orders').update(patch).eq('id', order.id)
    // Nota: el stock ya se descontó una vez cuando el cliente hizo el pedido (en App.jsx),
    // así que NO se vuelve a descontar acá — antes esto causaba un doble descuento.
    if (error) { undo(); alert('No se pudo actualizar: ' + error.message) }
    setApprovingIds(prev => prev.filter(id => id !== order.id))
  }

  async function updateOrderAnticipo(order, value) {
    const patch = { anticipo: value }
    const undo = patchLocal(setOrders, orders, [order.id], patch)
    const { error } = await supabase.from('orders').update(patch).eq('id', order.id)
    if (error) { undo(); alert('No se pudo guardar el abono: ' + error.message) }
  }

  // ---------- Ventas agrupadas en factura (venta_lotes) ----------
  // En el buscador de "Nueva venta", los lotes de semillas se identifican con el
  // prefijo 'seed:' delante de su id, para poder mezclarlos con las plantas en la
  // misma lista sin confundir los ids.
  function resolveVentaTarget(selectionId) {
    if (!selectionId) return { isSeed: false, plant: null, seedBatch: null }
    if (selectionId.startsWith('seed:')) {
      const seedBatchId = selectionId.slice(5)
      return { isSeed: true, plant: null, seedBatch: seedBatches.find(sb => sb.id === seedBatchId) }
    }
    return { isSeed: false, plant: plants.find(p => p.id === selectionId), seedBatch: null }
  }

  // Precio que ya tiene la planta (o el lote de semillas) en la tienda: se sugiere solo en las ventas manuales; se puede cambiar.
  function precioSugerido(selectionId) {
    const t = resolveVentaTarget(selectionId)
    const n = Number(t.isSeed ? (t.seedBatch && t.seedBatch.price) : (t.plant && t.plant.price))
    return n > 0 ? String(n) : ''
  }

  // Convierte los lotes en "ítems tipo planta" para mostrarlos junto a las plantas (Galería y Tabla).
  function seedBatchesAsItems() {
    return seedBatches.filter(isSeedBatchVisibleInAdmin).map(sb => {
      const foto = seedBatchEvents.find(ev => ev.seed_batch_id === sb.id && ev.photo_url)
      const fotoNota = (Array.isArray(sb.content_blocks) ? sb.content_blocks : []).find(b => b && b.type === 'photo' && b.url)
      return {
        id: `seed:${sb.id}`,
        isSeed: true,
        seedBatchId: sb.id,
        name: seedBatchRawName(sb),
        category_id: sb.category_id || null,
        price: Number(sb.price) || 0,
        stock: Number(sb.stock) || 0,
        image_url: foto ? foto.photo_url : (fotoNota ? fotoNota.url : null),
        proveedor: sb.proveedor || '',
        marcado_cliente: !!sb.marcado_cliente,
        costoSemilla: (() => {
          const cant = Number(sb.cantidad_semillas) || 0
          const total = (Number(sb.costo) || 0) + (Number(sb.envio1) || 0) + (Number(sb.envio2) || 0) + (Number(sb.varios) || 0)
          return cant > 0 && total > 0 ? { solo: (Number(sb.costo) || 0) / cant, conEnvio: total / cant } : null
        })(),
        active: true,
      }
    })
  }

  async function toggleSeedMarcadoCliente(batchId, current) {
    const next = !current
    const prev = seedBatches
    setSeedBatches(list => list.map(b => b.id === batchId ? { ...b, marcado_cliente: next } : b)) // se ve al instante
    const { error } = await supabase.from('seed_batches').update({ marcado_cliente: next }).eq('id', batchId)
    if (error) { setSeedBatches(prev); alertSeedClienteError(error) }
  }

  async function markSeedBatchesCliente(ids, value) {
    if (ids.length === 0) return
    const prev = seedBatches
    const set = new Set(ids)
    setSeedBatches(list => list.map(b => set.has(b.id) ? { ...b, marcado_cliente: value } : b))
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from('seed_batches').update({ marcado_cliente: value }).in('id', ids.slice(i, i + 50))
      if (error) { setSeedBatches(prev); alertSeedClienteError(error); loadData(); return }
    }
  }

  // Usar semillas del stock para sembrar: descuenta el stock y deja registro en las notas del lote.
  async function sembrarSemillas(sb) {
    const stockActual = Number(sb.stock) || 0
    const txt = window.prompt(`¿Cuántas semillas vas a sembrar? (stock actual: ${stockActual})`, '')
    if (txt === null) return
    const n = Math.floor(Number(txt))
    if (!n || n <= 0) { alert('Escribe un número mayor que 0.'); return }
    if (n > stockActual) { alert(`Solo hay ${stockActual} semillas en stock.`); return }
    const nuevoStock = stockActual - n
    const bloques = [...(Array.isArray(sb.content_blocks) ? sb.content_blocks : []), { type: 'text', content: `🌱 ${new Date().toLocaleDateString()} — Sembradas ${n} semillas (stock: ${stockActual} → ${nuevoStock}).`, at: new Date().toISOString() }]
    const patch = { stock: nuevoStock, content_blocks: bloques, sembradas: (Number(sb.sembradas) || 0) + n }
    if (sb.estado === 'semillas') patch.estado = 'sembrado'
    const { error } = await supabase.from('seed_batches').update(patch).eq('id', sb.id)
    if (error) { alert('No se pudo guardar: ' + error.message); return }
    loadData()
  }

  // Anota cuántas semillas germinaron (no cambia el stock; queda en las notas del lote).
  async function anotarGerminacion(sb) {
    const txt = window.prompt('¿Cuántas semillas germinaron?', '')
    if (txt === null) return
    const n = Math.floor(Number(txt))
    if (!n || n <= 0) { alert('Escribe un número mayor que 0.'); return }
    const bloques = [...(Array.isArray(sb.content_blocks) ? sb.content_blocks : []), { type: 'text', content: `🌿 ${new Date().toLocaleDateString()} — Germinaron ${n} semillas.` }]
    const patch = { content_blocks: bloques }
    if (sb.estado === 'semillas' || sb.estado === 'sembrado') patch.estado = 'en_crecimiento'
    const { error } = await supabase.from('seed_batches').update(patch).eq('id', sb.id)
    if (error) { alert('No se pudo guardar: ' + error.message); return }
    loadData()
  }

  // Poner o quitar un lote de la venta (necesita la columna seed_batches.en_venta)
  async function toggleSeedBatchEnVenta(batch, value) {
    const { error } = await supabase.from('seed_batches').update({ en_venta: value }).eq('id', batch.id)
    if (error) {
      alert('No se pudo guardar. Falta crear la columna "en_venta" en Supabase (SQL Editor):\n\nalter table seed_batches add column if not exists en_venta boolean not null default false;\n\nDetalle: ' + error.message)
      return
    }
    loadData()
  }

  // Lista de ventas con color por estado, filtros y casillas Pedido / Pagado / Entregado
  // que se marcan y desmarcan de forma independiente (no en un orden fijo).
  // Cada venta: { id, busyId, pagado, entregado, anticipo, cantidad, unit_price, cliente, numero, fecha, motivo, toggle(), saveAnticipo() }
  function renderVentasConEstado(ventas) {
    const unidades = fn => ventas.filter(fn).reduce((sum, v) => sum + v.cantidad, 0)
    const total = unidades(() => true)
    const pedidas = unidades(v => !v.pagado && !v.entregado)
    const pagadas = unidades(v => v.pagado)
    const entregadas = unidades(v => v.entregado)
    const cuenta = fn => ventas.filter(fn).length
    const matches = v => seedVentasFilter === 'all'
      || (seedVentasFilter === 'pedido' ? (!v.pagado && !v.entregado) : seedVentasFilter === 'pagado' ? v.pagado : v.entregado)
    const visibles = ventas.filter(matches)
    const filtros = [
      ['all', `Todas (${ventas.length})`],
      ['pedido', `🕒 Pedidas (${cuenta(v => !v.pagado && !v.entregado)})`],
      ['pagado', `💵 Pagadas (${cuenta(v => v.pagado)})`],
      ['entregado', `✅ Entregadas (${cuenta(v => v.entregado)})`],
    ]
    if (ventas.length === 0) return <p className="historial-empty">Todavía no se vendió ninguna.</p>
    return (
      <>
        <p className="historial-entry"><strong>Total vendidas: {total} u.</strong> · 🕒 {pedidas} pedidas (sin pagar) · 💵 {pagadas} pagadas · ✅ {entregadas} entregadas</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0 2px' }}>
          {filtros.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSeedVentasFilter(key)}
              style={{ padding: '5px 10px', fontSize: 12.5, ...(seedVentasFilter === key ? { background: PILL_ACTIVE_BG, borderColor: '#6E8161' } : null) }}
            >
              {label}
            </button>
          ))}
        </div>
        <p style={{ margin: '0 0 6px', fontSize: 11.5, color: '#8a8a7a' }}>Los números de los botones son cantidad de ventas; arriba, unidades. Pagado y Entregado se marcan por separado.</p>
        {visibles.length === 0 && <p className="historial-empty">No hay ventas con ese estado.</p>}
        {visibles.map(v => {
          const est = estadoVentaInfo(v)
          const totalV = v.cantidad * v.unit_price
          return (
            <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, background: est.bg, border: `1px solid ${est.border}`, borderRadius: 10, padding: '8px 10px', margin: '6px 0' }}>
              <div style={{ minWidth: 0 }}>
                <div><strong>{v.cantidad} u.</strong>{v.cliente ? ` — ${v.cliente}` : ''}</div>
                <div style={{ fontSize: 12.5, color: '#5B4636' }}>
                  {v.numero ? `Venta #${v.numero} · ` : ''}{new Date(v.fecha).toLocaleDateString()} · {money(v.unit_price)} c/u = {money(totalV)}{v.motivo ? ` · ${v.motivo}` : ''}
                </div>
                {!v.pagado && v.anticipo > 0 && (
                  <div style={{ fontSize: 12, color: '#8a6d3b' }}>Abonado: {money(v.anticipo)} · Saldo: {money(totalV - v.anticipo)}</div>
                )}
                <div style={{ marginTop: 4, fontWeight: 700, fontSize: 13 }}>{est.icon} {est.label}</div>
              </div>
              <StatusChecklist
                steps={[{ key: 'pedido', label: 'Pedido' }, { key: 'pagado', label: 'Pagado' }, { key: 'entregado', label: 'Entregado' }]}
                values={{ pedido: true, pagado: v.pagado, entregado: v.entregado }}
                onToggle={v.toggle}
                disabled={approvingIds.includes(v.busyId)}
                anticipo={v.anticipo}
                onAnticipoSave={v.saveAnticipo}
              />
            </div>
          )
        })}
      </>
    )
  }

  function openSeedSheet(batchId) {
    setSeedSheetSection('resumen')
    setSeedSheetMenuOpen(false)
    setSeedVentasFilter('all')
    setSeedSheetId(batchId)
  }

  // Vender desde Galería/Tabla: abre "Nueva venta" con el lote elegido. El stock del lote se descuenta al guardar la venta.
  function sellSeedBatch(sb) {
    setVentaLineForm({ plant_id: `seed:${sb.id}`, quantity: '1', unit_price: sb.price ? String(sb.price) : '', motivo: 'Venta manual (con precio)' })
    setVentaLoteBuilderOpen(true)
    setSeedSheetId(null)
    setView('pedidos')
  }

  function addLineToVentaLote(e) {
    e.preventDefault()
    if (!ventaLineForm.plant_id || !ventaLineForm.quantity || !ventaLineForm.motivo) {
      alert('Selecciona una planta o lote de semillas, la cantidad y el motivo')
      return
    }
    const { isSeed, plant, seedBatch } = resolveVentaTarget(ventaLineForm.plant_id)
    setVentaLoteLines(prev => [...prev, {
      ...ventaLineForm,
      seed_batch_id: isSeed ? seedBatch?.id : null,
      plant_id: isSeed ? null : ventaLineForm.plant_id,
      plant_name: isSeed ? seedBatchDisplayName(seedBatch) : (plant ? plant.name : ''),
      unit_price: ventaLineForm.unit_price !== '' ? ventaLineForm.unit_price : 0,
    }])
    setVentaLineForm({ plant_id: '', quantity: '', unit_price: '', motivo: 'Venta manual (con precio)' })
  }

  function removeVentaLoteLine(index) {
    setVentaLoteLines(prev => prev.filter((_, i) => i !== index))
  }

  async function saveVentaLote() {
    if (ventaLoteLines.length === 0) { alert('Agrega al menos una planta a la factura'); return }
    setSavingVentaLote(true)
    const { data: lote, error: loteError } = await supabase.from('venta_lotes').insert({ cliente: ventaLoteCliente }).select().single()
    if (loteError) { alert('Error al crear la venta: ' + loteError.message); setSavingVentaLote(false); return }

    for (const line of ventaLoteLines) {
      const plant = line.plant_id ? plants.find(p => p.id === line.plant_id) : null
      const seedBatch = line.seed_batch_id ? seedBatches.find(sb => sb.id === line.seed_batch_id) : null
      const quantity = Number(line.quantity)
      const unit_price = Number(line.unit_price) || 0
      const { error } = await supabase.from('decrementos').insert({
        plant_id: line.plant_id || null, seed_batch_id: line.seed_batch_id || null, plant_name: line.plant_name, quantity, motivo: line.motivo, unit_price, lote_id: lote.id, status: 'pedido',
      })
      if (error) { alert('Error al guardar una de las plantas: ' + error.message); continue }
      // Descontar stock de inmediato al registrar el decremento (venta manual, pérdida o regalo)
      if (plant) {
        await supabase.from('plants').update({ stock: Math.max(0, plant.stock - quantity), stock_disponible: Math.max(0, (plant.stock_disponible ?? plant.stock) - quantity) }).eq('id', plant.id)
      } else if (seedBatch) {
        await supabase.from('seed_batches').update({ stock: Math.max(0, (seedBatch.stock || 0) - quantity) }).eq('id', seedBatch.id)
      }
    }
    setVentaLoteCliente('')
    setVentaLoteLines([])
    setVentaLoteBuilderOpen(false)
    setSavingVentaLote(false)
    loadData()
  }

  async function addPlantToVentaLote(loteId) {
    if (!ventaLineForm.plant_id || !ventaLineForm.quantity || !ventaLineForm.motivo) {
      alert('Selecciona una planta o lote de semillas, la cantidad y el motivo')
      return
    }
    const { isSeed, plant, seedBatch } = resolveVentaTarget(ventaLineForm.plant_id)
    const quantity = Number(ventaLineForm.quantity)
    const unit_price = Number(ventaLineForm.unit_price) || 0
    const { error } = await supabase.from('decrementos').insert({
      plant_id: isSeed ? null : ventaLineForm.plant_id,
      seed_batch_id: isSeed ? seedBatch?.id : null,
      plant_name: isSeed ? seedBatchDisplayName(seedBatch) : (plant ? plant.name : ''),
      quantity, motivo: ventaLineForm.motivo, unit_price, lote_id: loteId, status: 'pedido',
    })
    if (error) { alert('Error al guardar la planta: ' + error.message); return }
    // Descontar stock de inmediato al registrar el decremento (venta manual, pérdida o regalo)
    if (plant) {
      await supabase.from('plants').update({ stock: Math.max(0, plant.stock - quantity), stock_disponible: Math.max(0, (plant.stock_disponible ?? plant.stock) - quantity) }).eq('id', plant.id)
    } else if (seedBatch) {
      await supabase.from('seed_batches').update({ stock: Math.max(0, (seedBatch.stock || 0) - quantity) }).eq('id', seedBatch.id)
    }
    setVentaLineForm({ plant_id: '', quantity: '', unit_price: '', motivo: 'Venta manual (con precio)' })
    setAddToVentaLoteId(null)
    loadData()
  }

  async function updateDecrementoField(d, field, rawValue) {
    const updates = {}
    if (field === 'quantity' || field === 'unit_price') {
      updates[field] = Number(rawValue) || 0
    } else {
      updates[field] = rawValue
    }
    const { error } = await supabase.from('decrementos').update(updates).eq('id', d.id)
    if (error) { alert('Error al guardar el cambio: ' + error.message); return }
    loadData()
  }

  // Pagado y Entregado se guardan por separado -- se pueden marcar y desmarcar en cualquier orden,
  // para poder corregir casos como "entregado sin pagar" o "pagado sin entregar".
  async function toggleDecrementoFlag(d, flag, value) {
    if (approvingIds.includes(d.id)) return
    setApprovingIds(prev => [...prev, d.id])
    const pagado = flag === 'pagado' ? value : pagadoDe(d)
    const entregado = flag === 'entregado' ? value : entregadoDe(d)
    const patch = { [flag]: value, status: entregado ? 'entregado' : pagado ? 'pagado' : 'pedido' }
    const undo = patchLocal(setDecrementos, decrementos, [d.id], patch) // se ve al instante
    const { error } = await supabase.from('decrementos').update(patch).eq('id', d.id)
    // Nota: el stock ya se descontó al momento de registrar este decremento, no acá.
    if (error) { undo(); alert('Error al actualizar: ' + error.message) }
    setApprovingIds(prev => prev.filter(id => id !== d.id))
  }

  // Marca TODAS las líneas de una venta como pagadas o entregadas de una sola vez.
  async function marcarVentaLote(loteId, flag, value) {
    const lineas = decrementos.filter(d => d.lote_id === loteId && (flag === 'pagado' ? pagadoDe(d) : entregadoDe(d)) !== value)
    if (lineas.length === 0) return
    const ids = lineas.map(d => d.id)
    setApprovingIds(prev => [...prev, ...ids])
    const antes = decrementos.filter(d => ids.includes(d.id))
    const nuevoStatus = d => {
      const pagado = flag === 'pagado' ? value : pagadoDe(d)
      const entregado = flag === 'entregado' ? value : entregadoDe(d)
      return entregado ? 'entregado' : pagado ? 'pagado' : 'pedido'
    }
    setDecrementos(prev => prev.map(d => (ids.includes(d.id) ? { ...d, [flag]: value, status: nuevoStatus(d) } : d)))
    const resultados = await Promise.all(lineas.map(d => supabase.from('decrementos').update({ [flag]: value, status: nuevoStatus(d) }).eq('id', d.id)))
    const fallo = resultados.find(r => r.error)
    if (fallo) {
      setDecrementos(prev => prev.map(d => antes.find(b => b.id === d.id) || d))
      alert('No se pudo actualizar toda la venta: ' + fallo.error.message)
    }
    setApprovingIds(prev => prev.filter(id => !ids.includes(id)))
  }

  async function updateDecrementoAnticipo(d, value) {
    const patch = { anticipo: value }
    const undo = patchLocal(setDecrementos, decrementos, [d.id], patch)
    const { error } = await supabase.from('decrementos').update(patch).eq('id', d.id)
    if (error) { undo(); alert('No se pudo guardar el abono: ' + error.message) }
  }

  async function updateVentaLoteCliente(lote, value) {
    const cliente = (value || '').trim() || null
    const { error } = await supabase.from('venta_lotes').update({ cliente }).eq('id', lote.id)
    if (error) { alert('No se pudo guardar el nombre del cliente: ' + error.message); return }
    loadData()
  }

  async function updateVentaLoteExtra(lote, field, value) {
    const num = Number(value) || 0
    const { error } = await supabase.from('venta_lotes').update({ [field]: num }).eq('id', lote.id)
    if (error) { alert('Error al guardar el cambio: ' + error.message); return }
    loadData()
  }

  // Guarda el día previsto de entrega o de cobro de un pedido web (orders) o de una factura de venta (venta_lotes).
  async function updateFechaPrevista(tabla, row, campo, valor) {
    const setter = tabla === 'orders' ? setOrders : setVentaLotes
    const lista = tabla === 'orders' ? orders : ventaLotes
    const patch = { [campo]: valor || null }
    const undo = patchLocal(setter, lista, [row.id], patch) // se ve al instante
    const { error } = await supabase.from(tabla).update(patch).eq('id', row.id)
    if (error) {
      undo()
      alert('No se pudo guardar la fecha. Falta correr el archivo supabase_enlace_days.sql en Supabase (SQL Editor).\n\n' + error.message)
    }
  }

  // Factura de compra por WhatsApp: sin estados, solo detalle y totales
  function sendCompraInvoiceWhatsApp(lote, lineasConProrrateo, subtotal, totalLote) {
    const items = lineasConProrrateo.map(l => `- ${compraNombre(l)} x${l.quantity} — $${l._lineTotal.toFixed(2)}`).join('\n')
    let text = `🧺 Factura de compra #${lote.numero}\n`
    if (lote.proveedor) text += `Proveedor: ${lote.proveedor}\n`
    text += `Fecha: ${new Date(lote.created_at).toLocaleDateString()}\n\n`
    text += `Detalle:\n${items}\n\n`
    text += `Subtotal: $${subtotal.toFixed(2)}\n`
    if (lote.envio1) text += `Envío 1: $${Number(lote.envio1).toFixed(2)}\n`
    if (lote.envio2) text += `Envío 2: $${Number(lote.envio2).toFixed(2)}\n`
    if (lote.varios) text += `Varios: $${Number(lote.varios).toFixed(2)}\n`
    text += `Total: $${totalLote.toFixed(2)}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  }

  // Factura como FOTO (imagen JPG) para enviar por WhatsApp u otra app
  async function shareInvoiceImage(params) {
    try {
      const W = 900, PAD = 48, SCALE = 2
      let ROW = 46
      const lineas = params.lineas || []
      // Miniaturas de cada planta (si no se pueden cargar, esa fila queda sin foto y la factura sale igual)
      const cargarFoto = url => new Promise(resolve => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        const t = setTimeout(() => resolve(null), 8000)
        img.onload = () => { clearTimeout(t); resolve(img) }
        img.onerror = () => { clearTimeout(t); resolve(null) }
        img.src = urlParaCanvas(url)
      })
      const fotos = await Promise.all(lineas.map(l => {
        const url = l.photo_url || l.image_url || (l.plant_id ? plants.find(pl => String(pl.id) === String(l.plant_id))?.image_url : null)
        return url ? cargarFoto(url) : Promise.resolve(null)
      }))
      const hayFotos = fotos.some(Boolean)
      if (hayFotos) ROW = 78
      let banner = null
      try {
        banner = await new Promise((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve(img)
          img.onerror = reject
          img.src = '/banner-diamantev.jpg'
        })
      } catch (e) { banner = null }
      const bannerH = banner ? Math.round(W * banner.naturalHeight / banner.naturalWidth) : 0
      const extraRows = [['Subtotal', Number(params.subtotal || 0)]]
      if (params.envio1) extraRows.push(['Envío 1', Number(params.envio1)])
      if (params.envio2) extraRows.push(['Envío 2', Number(params.envio2)])
      if (params.varios) extraRows.push(['Varios', Number(params.varios)])
      const headH = 40 + 40 + (params.cliente ? 34 : 0) + 30 + 16
      const H = bannerH + headH + 44 + lineas.length * ROW + 24 + extraRows.length * 40 + 84 + 96 + 560 // sobra alto: al final se recorta a lo usado
      const canvas = document.createElement('canvas')
      canvas.width = W * SCALE
      canvas.height = H * SCALE
      const ctx = canvas.getContext('2d')
      ctx.scale(SCALE, SCALE)
      const SERIF = 'Georgia, "Times New Roman", serif'
      const money = n => `$${Number(n || 0).toFixed(2)}`
      const fit = (text, maxW) => {
        let t = String(text || '')
        if (ctx.measureText(t).width <= maxW) return t
        while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
        return t + '…'
      }

      ctx.fillStyle = '#FBF3E6'
      ctx.fillRect(0, 0, W, H)
      if (banner) ctx.drawImage(banner, 0, 0, W, bannerH)

      let y = bannerH + 54
      ctx.textAlign = 'left'
      ctx.fillStyle = '#4a5d3a'
      ctx.font = `bold 34px ${SERIF}`
      ctx.fillText(params.numeroLabel, PAD, y)
      y += 40
      ctx.fillStyle = '#5a5040'
      ctx.font = `24px ${SERIF}`
      if (params.cliente) { ctx.fillText(`Cliente: ${params.cliente}`, PAD, y); y += 34 }
      ctx.fillText(`Fecha: ${params.dateStr}`, PAD, y)
      y += 46

      const colName = PAD + 14
      const colQty = W - PAD - 300
      const colUnit = W - PAD - 150
      const colTot = W - PAD - 14
      ctx.fillStyle = '#f3ecdd'
      ctx.fillRect(PAD, y, W - 2 * PAD, 44)
      ctx.fillStyle = '#4a5d3a'
      ctx.font = `bold 22px ${SERIF}`
      ctx.textAlign = 'left'; ctx.fillText('Producto', colName, y + 30)
      ctx.textAlign = 'center'; ctx.fillText('Cant.', colQty, y + 30)
      ctx.textAlign = 'right'; ctx.fillText('P.Unit', colUnit, y + 30)
      ctx.fillText('Total', colTot, y + 30)
      y += 44

      ctx.font = `22px ${SERIF}`
      lineas.forEach((l, i) => {
        if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(PAD, y, W - 2 * PAD, ROW) }
        ctx.fillStyle = '#3b3b32'
        const ty = y + ROW / 2 + 8
        const nameX = colName + (hayFotos ? 74 : 0)
        const foto = fotos[i]
        if (foto) {
          const S = 62, fx = colName - 6, fy = y + (ROW - S) / 2
          ctx.save()
          ctx.beginPath()
          if (ctx.roundRect) ctx.roundRect(fx, fy, S, S, 8); else ctx.rect(fx, fy, S, S)
          ctx.clip()
          const lado = Math.min(foto.naturalWidth, foto.naturalHeight)
          ctx.drawImage(foto, (foto.naturalWidth - lado) / 2, (foto.naturalHeight - lado) / 2, lado, lado, fx, fy, S, S)
          ctx.restore()
        }
        ctx.textAlign = 'left'; ctx.fillText(fit(l.plant_name, colQty - 40 - nameX), nameX, ty)
        ctx.textAlign = 'center'; ctx.fillText(String(l.quantity), colQty, ty)
        ctx.textAlign = 'right'; ctx.fillText(money(l.unit_price), colUnit, ty)
        ctx.fillText(money(l._lineTotal), colTot, ty)
        y += ROW
      })

      y += 10
      ctx.strokeStyle = '#C8B58A'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke()
      y += 34
      ctx.font = `22px ${SERIF}`
      ctx.fillStyle = '#5a5040'
      extraRows.forEach(([label, value]) => {
        ctx.textAlign = 'left'; ctx.fillText(label, W - PAD - 330, y)
        ctx.textAlign = 'right'; ctx.fillText(money(value), colTot, y)
        y += 40
      })
      y += 20
      ctx.font = `bold 32px ${SERIF}`
      ctx.fillStyle = '#4a5d3a'
      ctx.textAlign = 'left'; ctx.fillText('Total', W - PAD - 330, y)
      ctx.textAlign = 'right'; ctx.fillText(money(params.total), colTot, y)

      // Datos para el pago + agradecimiento
      let by = y + 44
      if (DATOS_PAGO.numero) {
        const boxX = PAD, boxW = W - PAD * 2, boxH = 190, r = 18
        ctx.fillStyle = '#F3EAD8'
        ctx.strokeStyle = '#C8B58A'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(boxX + r, by)
        ctx.arcTo(boxX + boxW, by, boxX + boxW, by + boxH, r)
        ctx.arcTo(boxX + boxW, by + boxH, boxX, by + boxH, r)
        ctx.arcTo(boxX, by + boxH, boxX, by, r)
        ctx.arcTo(boxX, by, boxX + boxW, by, r)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.textAlign = 'center'
        ctx.fillStyle = '#4a5d3a'
        ctx.font = `bold 24px ${SERIF}`
        ctx.fillText('Datos para tu pago', W / 2, by + 44)
        ctx.fillStyle = '#5a5040'
        ctx.font = `22px ${SERIF}`
        ctx.fillText(`${DATOS_PAGO.banco} · ${DATOS_PAGO.tipo}`, W / 2, by + 82)
        ctx.fillStyle = '#2f3b25'
        ctx.font = `bold 36px ${SERIF}`
        ctx.fillText(`N.° ${DATOS_PAGO.numero}`, W / 2, by + 130)
        ctx.fillStyle = '#5a5040'
        ctx.font = `22px ${SERIF}`
        ctx.fillText(`${DATOS_PAGO.titular} · C.C. ${DATOS_PAGO.cedula}`, W / 2, by + 166)
        by += boxH + 20
      }
      by += 36
      ctx.textAlign = 'center'
      ctx.fillStyle = '#4a5d3a'
      ctx.font = `bold italic 32px ${SERIF}`
      ctx.fillText('¡Gracias por tu compra!', W / 2, by + 8)
      ctx.fillStyle = '#7a7060'
      ctx.font = `italic 24px ${SERIF}`
      ctx.fillText('Espero que estas joyas den alegría', W / 2, by + 52)
      ctx.fillText('a tu corazón 💎', W / 2, by + 84)
      ctx.font = `italic 22px ${SERIF}`
      ctx.fillText('— Diamantev', W / 2, by + 124)
      // Espacio abajo para que la hora de WhatsApp no tape nada
      const finalH = by + 124 + 72

      const out = document.createElement('canvas')
      out.width = W * SCALE
      out.height = Math.round(finalH * SCALE)
      out.getContext('2d').drawImage(canvas, 0, 0)
      const blob = await new Promise(resolve => out.toBlob(resolve, 'image/jpeg', 0.92))
      if (!blob) throw new Error('No se pudo crear la imagen')
      const file = new File([blob], `${params.filenameSlug}.jpg`, { type: 'image/jpeg' })
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: params.numeroLabel })
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${params.filenameSlug}.jpg`
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
        alert('Se descargó la foto de la factura. Ábrela desde tu galería para enviarla por WhatsApp.')
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return // cerró el panel de compartir
      alert('No se pudo generar la foto de la factura. Intenta de nuevo.')
    }
  }

  function shareVentaInvoiceImage(lote, lineasConProrrateo, subtotal, totalLote) {
    return shareInvoiceImage({
      numeroLabel: `Factura de venta #${lote.numero}`,
      cliente: lote.cliente,
      dateStr: new Date(lote.created_at).toLocaleDateString(),
      lineas: lineasConProrrateo,
      subtotal, envio1: lote.envio1, envio2: lote.envio2, varios: lote.varios, total: totalLote,
      filenameSlug: `factura-venta-${lote.numero}`,
    })
  }

  function shareOrderInvoiceImage(order, items, subtotal, total) {
    return shareInvoiceImage({
      numeroLabel: `Pedido #${order.id}`,
      cliente: order.customer_name,
      dateStr: new Date(order.created_at).toLocaleDateString(),
      lineas: items.map(it => ({ plant_name: it._plant ? it._plant.name : 'Planta', plant_id: it.plant_id, quantity: it.quantity, unit_price: it._unitPrice, _lineTotal: it._lineTotal })),
      subtotal, envio1: order.envio1, envio2: order.envio2, varios: order.varios, total,
      filenameSlug: `factura-pedido-${order.id}`,
    })
  }

  async function addDecremento(e) {
    e.preventDefault()
    if (!decForm.plant_id || !decForm.quantity || !decForm.motivo) {
      alert('Selecciona la planta, cantidad y motivo')
      return
    }
    if (decForm.motivo === 'Otro' && !decForm.motivo_otro.trim()) {
      alert('Escribe el motivo')
      return
    }
    setSavingDec(true)
    const plant = plants.find(p => p.id === decForm.plant_id)
    const quantity = Number(decForm.quantity)
    const payload = {
      plant_id: decForm.plant_id,
      plant_name: plant ? plant.name : '',
      quantity,
      motivo: decForm.motivo,
      motivo_otro: decForm.motivo === 'Otro' ? decForm.motivo_otro : null,
      unit_price: decForm.motivo === 'Venta' ? Number(decForm.unit_price) || (plant ? Number(plant.price) : 0) : null,
    }

    if (!isOnline()) {
      await addToQueue('decremento', { decremento: payload, plantId: decForm.plant_id, quantity })
      if (plant) {
        setPlants(prev => prev.map(p => p.id === plant.id ? { ...p, stock: Math.max(0, p.stock - quantity) } : p))
      }
      setDecForm({ plant_id: '', quantity: '', motivo: '', motivo_otro: '', unit_price: '' })
      setSavingDec(false)
      setPendingCount(await queueLength())
      alert('Sin conexión: la venta se guardó en el celular y se subirá sola cuando vuelva la señal.')
      return
    }

    const { error: decError } = await supabase.from('decrementos').insert(payload)
    if (decError) { alert('Error al registrar el decremento: ' + decError.message); setSavingDec(false); return }
    if (plant) {
      await supabase.from('plants').update({ stock: Math.max(0, plant.stock - quantity), stock_disponible: Math.max(0, (plant.stock_disponible ?? plant.stock) - quantity) }).eq('id', plant.id)
    }
    setDecForm({ plant_id: '', quantity: '', motivo: '', motivo_otro: '', unit_price: '' })
    setSavingDec(false)
    loadData()
  }

  // ---------- Stock actual ----------
  async function updatePlantDiscount(id, percent) {
    const value = percent === '' ? 0 : Math.max(0, Math.min(100, Number(percent) || 0))
    await supabase.from('plants').update({ discount_percent: value }).eq('id', id)
    loadData()
  }

  const plantPorNombre = name => plants.find(p => normalizarBusqueda(p.name) === normalizarBusqueda(String(name || '').trim()))
  // Al editar, una fila que ya existía y conserva su nombre sigue apuntando a su planta original (aunque luego la hayas renombrado)
  const resolverPlantaFila = r => {
    if (r.itemId && r.origPlantId && normalizarBusqueda(String(r.name || '').trim()) === normalizarBusqueda(r.origName || '')) {
      const orig = plants.find(x => String(x.id) === String(r.origPlantId))
      if (orig) return orig
    }
    return plantPorNombre(r.name)
  }

  // ----- Semillas en intercambios: una línea de tipo "semilla" apunta a un lote de semillas (no a una planta) -----
  const esFilaSemilla = r => intSemOk && intTipoOk && r.tipo === 'semilla'
  const lotePorNombre = name => seedBatches.find(sb => normalizarBusqueda(seedBatchRawName(sb)) === normalizarBusqueda(String(name || '').trim()))
  const resolverLoteFila = r => {
    if (r.itemId && r.origBatchId && normalizarBusqueda(String(r.name || '').trim()) === normalizarBusqueda(r.origName || '')) {
      const orig = seedBatches.find(x => String(x.id) === String(r.origBatchId))
      if (orig) return orig
    }
    return lotePorNombre(r.name)
  }
  // Una fila de tipo "semilla" va al lote de semillas si lo encuentra; si no hay lote pero sí una planta con ese nombre
  // (por ejemplo "Dayliys semillas" guardada como planta), se trata como planta; si no hay ninguno y es "recibí", se crea un lote nuevo.
  const clasificarFilaSemilla = (r, enEdicion) => {
    const fs = esFilaSemilla(r)
    const lote = fs ? (enEdicion ? resolverLoteFila(r) : lotePorNombre(r.name)) : null
    const planta = lote ? null : (enEdicion ? resolverPlantaFila(r) : plantPorNombre(r.name))
    const sem = fs && (!!lote || !planta)
    return { planta: sem ? null : planta, lote, sem }
  }
  // Lista de lotes de semillas para elegir en un intercambio: todos, también los de stock 0 (solo se quedan fuera los ya pasados a planta)
  function semillasParaIntercambio() {
    return seedBatches
      .filter(sb => sb.estado !== 'catalogado' && !sb.converted_plant_id)
      .map(sb => {
        const foto = seedBatchEvents.find(ev => ev.seed_batch_id === sb.id && ev.photo_url)
        const fotoNota = (Array.isArray(sb.content_blocks) ? sb.content_blocks : []).find(b => b && b.type === 'photo' && b.url)
        return { id: `seed:${sb.id}`, seedBatchId: sb.id, name: seedBatchRawName(sb), stock: Number(sb.stock) || 0, image_url: foto ? foto.photo_url : (fotoNota ? fotoNota.url : null) }
      })
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
  }
  // Cambio neto de stock por lote: se deshace lo anterior y se aplica lo nuevo
  function cambiosSemillas(entSem, recSem, oldSeed) {
    const d = new Map()
    const suma = (id, v) => d.set(String(id), (d.get(String(id)) || 0) + v)
    oldSeed.forEach(x => suma(x.seed_batch_id, x.direccion === 'entregado' ? x.quantity : -x.quantity))
    entSem.forEach(r => suma(r.lote.id, -r.qty))
    recSem.forEach(r => { if (r.lote) suma(r.lote.id, r.qty) })
    return d
  }
  function validarSemillas(entSem, recSem, oldSeed) {
    for (const [id, v] of cambiosSemillas(entSem, recSem, oldSeed)) {
      const sb = seedBatches.find(x => String(x.id) === id)
      if (sb && (Number(sb.stock) || 0) + v < 0) { alert(`No alcanza el stock de semillas \"${seedBatchRawName(sb)}\": tienes ${sb.stock || 0} y este cambio necesita ${-v} más.`); return false }
    }
    return true
  }
  async function aplicarSemillasIntercambio(inter, entSem, recSem, oldSeed, contacto) {
    const d = cambiosSemillas(entSem, recSem, oldSeed)
    const filas = []
    const base = { intercambio_id: inter.id, plant_id: null }
    for (const r of entSem) {
      filas.push({ ...base, direccion: 'entregado', seed_batch_id: String(r.lote.id), plant_name: seedBatchRawName(r.lote), quantity: r.qty, tipo: 'semilla', ...(intConfOk ? { confirmado: r.ok } : {}) })
    }
    for (const r of recSem) {
      let lote = r.lote
      if (!lote) { // lote nuevo: nace con la cantidad recibida
        let content_blocks = []
        if (r.file) {
          const url = await uploadImage(r.file, 'category-notes')
          if (url) content_blocks = [{ type: 'photo', url, at: new Date().toISOString() }]
        }
        const { data: nuevo, error: e6 } = await supabase.from('seed_batches').insert({
          content_blocks, origen: 'compra', plant_id: null, category_id: r.categoria || null, nombre: r.name, es_noid: !r.categoria,
          proveedor: contacto || null, cantidad_semillas: r.qty, fecha: inter.fecha || localDateISO(), price: null, stock: r.qty,
          estado: 'semillas', costo: 0, envio1: 0, envio2: 0, varios: 0,
        }).select().single()
        if (e6 || !nuevo) throw new Error(`No se pudo crear el lote de semillas \"${r.name}\": ${e6 ? e6.message : ''}`)
        lote = nuevo
      }
      filas.push({ ...base, direccion: 'recibido', seed_batch_id: String(lote.id), plant_name: seedBatchRawName(lote), quantity: r.qty, estado: 'establecida', estado_fecha: new Date().toISOString(), tipo: 'semilla', ...(intConfOk ? { confirmado: r.ok } : {}) })
    }
    if (filas.length) {
      const { error: e7 } = await supabase.from('intercambio_items').insert(filas)
      if (e7) throw new Error(e7.message)
    }
    if (oldSeed.length) {
      const { error: e8 } = await supabase.from('intercambio_items').delete().in('id', oldSeed.map(x => x.id))
      if (e8) throw new Error(e8.message)
    }
    for (const [id, v] of d) {
      if (!v) continue
      const sb = seedBatches.find(x => String(x.id) === id)
      if (!sb) continue
      const { error: e9 } = await supabase.from('seed_batches').update({ stock: Math.max(0, (Number(sb.stock) || 0) + v) }).eq('id', sb.id)
      if (e9) throw new Error(`No se pudo ajustar el stock de las semillas \"${seedBatchRawName(sb)}\": ${e9.message}`)
    }
  }

  function abrirNuevoIntercambio() {
    setIntForm({ id: null, contacto: '', fecha: hoyISO(), nota: '', entregados: [{ name: '', qty: 1, ok: false, tipo: 'planta' }], recibidos: [{ name: '', qty: 1, ok: false, tipo: 'planta' }] })
    setIntFormOpen(true)
  }

  function abrirEditarIntercambio(i) {
    const its = intercambioItems.filter(x => x.intercambio_id === i.id)
    const fila = x => {
      const pl = plants.find(q => String(q.id) === String(x.plant_id))
      const lote = x.seed_batch_id ? seedBatches.find(q => String(q.id) === String(x.seed_batch_id)) : null
      const nombre = lote ? seedBatchRawName(lote) : (pl ? pl.name : x.plant_name)
      return { itemId: x.id, name: nombre, origName: nombre, qty: x.quantity, origQty: x.quantity, origPlantId: String(x.plant_id), origBatchId: x.seed_batch_id || null, ok: x.confirmado !== false, tipo: x.tipo || (x.seed_batch_id ? 'semilla' : 'planta') }
    }
    setIntForm({
      id: i.id, contacto: i.contacto || '', fecha: i.fecha || hoyISO(), nota: i.nota || '',
      entregados: its.filter(x => x.direccion === 'entregado').map(fila),
      recibidos: its.filter(x => x.direccion === 'recibido').map(fila),
    })
    setIntFormOpen(true)
  }

  // Guarda los cambios de un intercambio ya registrado. Se recalcula el stock con la diferencia:
  // lo entregado antes vuelve al inventario y lo entregado ahora sale; lo recibido solo cuenta (suma) si su línea está "Establecida".
  async function editarIntercambio() {
    if (intSaving) return
    const inter = intercambios.find(x => x.id === intForm.id)
    if (!inter) { alert('No se encontró el intercambio.'); return }
    const contacto = intForm.contacto.trim()
    if (!contacto) { alert('Escribe el nombre de la persona o contacto.'); return }
    if (intForm.entregados.concat(intForm.recibidos).some(r => r.file && !r.name.trim())) { alert('Hay una foto sin nombre. Escribe el nombre de la planta en esa fila (o quítala con la ✕); si no, no se guardaría.'); return }
    const armar = r => ({ itemId: r.itemId || null, name: r.name.trim(), qty: Math.floor(Number(r.qty) || 0), ...clasificarFilaSemilla(r, true), file: r.file || null, categoria: r.category_id || null, ok: !!r.ok, tipo: r.tipo || 'planta' })
    const todosEnt = intForm.entregados.filter(r => r.name.trim()).map(armar)
    const todosRec = intForm.recibidos.filter(r => r.name.trim()).map(armar)
    const entSem = todosEnt.filter(r => r.sem)
    const recSem = todosRec.filter(r => r.sem)
    const entregados = todosEnt.filter(r => !r.sem)
    const recibidos = todosRec.filter(r => !r.sem)
    if (todosEnt.length === 0 && todosRec.length === 0) { alert('Deja al menos una planta en el intercambio.'); return }
    const sinLote = entSem.find(r => !r.lote)
    if (sinLote) { alert(`\"${sinLote.name}\" no existe en tus semillas. En \"Lo que entregué\" elige un lote de semillas que ya tengas.`); return }
    const sinPlanta = entregados.find(r => !r.planta)
    if (sinPlanta) { alert(`"${sinPlanta.name}" no existe en tu galería. En "Lo que entregué" elige plantas que ya tengas.`); return }
    if (todosEnt.concat(todosRec).some(r => r.qty <= 0)) { alert('Cada línea necesita una cantidad mayor a 0.'); return }

    const old = intercambioItems.filter(x => x.intercambio_id === inter.id && !x.seed_batch_id)
    const oldSeed = intercambioItems.filter(x => x.intercambio_id === inter.id && x.seed_batch_id)
    if (!validarSemillas(entSem, recSem, oldSeed)) return
    const oldPorId = new Map(old.map(x => [x.id, x]))
    const efecto = (dir, estado, qty) => (dir === 'entregado' ? -qty : (estado === 'establecida' ? qty : 0))
    const delta = new Map() // plantId -> cambio neto en el stock
    const suma = (pid, d) => { if (d) delta.set(String(pid), (delta.get(String(pid)) || 0) + d) }
    old.forEach(x => suma(x.plant_id, -efecto(x.direccion, x.estado, x.quantity))) // se deshace lo anterior
    entregados.forEach(r => suma(r.planta.id, efecto('entregado', null, r.qty)))
    recibidos.forEach(r => { const antes = r.itemId ? oldPorId.get(r.itemId) : null; if (r.planta && antes) suma(r.planta.id, efecto('recibido', antes.estado, r.qty)) })
    for (const [pid, d] of delta) {
      const pl = plants.find(x => String(x.id) === pid)
      if (pl && (Number(pl.stock) || 0) + d < 0) { alert(`No alcanza el stock de "${pl.name}": tienes ${pl.stock || 0} y este cambio necesita ${-d} más.`); return }
    }

    setIntSaving(true)
    try {
      const { error: e0 } = await supabase.from('intercambios').update({ fecha: intForm.fecha || hoyISO(), contacto, nota: intForm.nota.trim() || null }).eq('id', inter.id)
      if (e0) throw new Error(e0.message)
      const creadas = new Map() // plantas nuevas creadas en esta edición (aún no están en la lista cargada)
      const crearPlanta = async (nombre, archivo, categoriaId) => {
        const fotoUrl = archivo ? await uploadImage(archivo) : null
        const { data: nueva, error: e3 } = await supabase.from('plants').insert({ name: nombre, category_id: categoriaId || null, price: 0, stock: 0, image_url: fotoUrl, active: false, flagged: false }).select().single()
        if (e3 || !nueva) throw new Error(`No se pudo crear "${nombre}": ${e3 ? e3.message : ''}`)
        creadas.set(String(nueva.id), nueva)
        return nueva
      }
      const mantenidos = new Set()
      const inserts = []
      for (const [dir, lista] of [['entregado', entregados], ['recibido', recibidos]]) {
        for (const r of lista) {
          let pl = r.planta
          if (!pl) pl = await crearPlanta(r.name, r.file, r.categoria) // solo pasa en "recibí": planta nueva, oculta y con stock 0
          if (r.itemId && oldPorId.has(r.itemId)) {
            mantenidos.add(r.itemId)
            const antes = oldPorId.get(r.itemId)
            const cambioOk = intConfOk && (antes.confirmado !== false) !== r.ok
            const cambioTipo = intTipoOk && (antes.tipo || 'planta') !== r.tipo
            if (String(antes.plant_id) !== String(pl.id) || antes.quantity !== r.qty || cambioOk || cambioTipo) {
              const parche = { plant_id: String(pl.id), plant_name: pl.name, quantity: r.qty }
              if (intConfOk) parche.confirmado = r.ok
              if (intTipoOk) parche.tipo = r.tipo
              const { error: e1 } = await supabase.from('intercambio_items').update(parche).eq('id', r.itemId)
              if (e1) throw new Error(e1.message)
            }
            if (dir === 'recibido' && !r.planta && antes.estado === 'establecida') suma(pl.id, r.qty)
          } else {
            const fila = dir === 'entregado'
              ? { intercambio_id: inter.id, direccion: 'entregado', plant_id: String(pl.id), plant_name: pl.name, quantity: r.qty }
              : { intercambio_id: inter.id, direccion: 'recibido', plant_id: String(pl.id), plant_name: pl.name, quantity: r.qty, estado: 'cuarentena', estado_fecha: new Date().toISOString() }
            if (intConfOk) fila.confirmado = r.ok
            if (intTipoOk) fila.tipo = r.tipo
            inserts.push(fila)
          }
        }
      }
      if (inserts.length) {
        const { error: e2 } = await supabase.from('intercambio_items').insert(inserts)
        if (e2) throw new Error(e2.message)
      }
      const borrar = old.filter(x => !mantenidos.has(x.id)).map(x => x.id)
      if (borrar.length) {
        const { error: e5 } = await supabase.from('intercambio_items').delete().in('id', borrar)
        if (e5) throw new Error(e5.message)
      }
      for (const [pid, d] of delta) {
        const pl = plants.find(x => String(x.id) === pid) || creadas.get(pid)
        if (!pl) continue
        const nuevoStock = Math.max(0, (Number(pl.stock) || 0) + d)
        const patch = { stock: nuevoStock }
        if (d < 0 && pl.stock_disponible != null) patch.stock_disponible = Math.min(Number(pl.stock_disponible) || 0, nuevoStock)
        const { error: e4 } = await supabase.from('plants').update(patch).eq('id', pl.id)
        if (e4) throw new Error(`No se pudo ajustar el stock de "${pl.name}": ${e4.message}`)
      }
      await aplicarSemillasIntercambio(inter, entSem, recSem, oldSeed, contacto)
      setIntFormOpen(false)
      alert(`Intercambio ${folioInt(inter)} actualizado.`)
    } catch (err) {
      alert('No se pudo guardar el cambio: ' + (err instanceof Error ? err.message : String(err)) + '\n\nRevisa el intercambio: puede haberse guardado solo en parte.')
    } finally {
      setIntSaving(false)
      await loadData()
    }
  }

  async function guardarIntercambio() {
    if (intSaving) return
    if (intForm.id) return editarIntercambio()
    const contacto = intForm.contacto.trim()
    if (!contacto) { alert('Escribe el nombre de la persona o contacto.'); return }
    if (intForm.entregados.concat(intForm.recibidos).some(r => r.file && !r.name.trim())) { alert('Hay una foto sin nombre. Escribe el nombre de la planta en esa fila (o quítala con la ✕); si no, no se guardaría.'); return }
    const armar = r => ({ name: r.name.trim(), qty: Math.floor(Number(r.qty) || 0), ...clasificarFilaSemilla(r, false), file: r.file || null, categoria: r.category_id || null, ok: !!r.ok, tipo: r.tipo || 'planta' })
    const todosEnt = intForm.entregados.filter(r => r.name.trim()).map(armar)
    const todosRec = intForm.recibidos.filter(r => r.name.trim()).map(armar)
    const entSem = todosEnt.filter(r => r.sem)
    const recSem = todosRec.filter(r => r.sem)
    const entregados = todosEnt.filter(r => !r.sem)
    const recibidos = todosRec.filter(r => !r.sem)
    if (todosEnt.length === 0 && todosRec.length === 0) { alert('Agrega al menos una planta.'); return }
    const sinLote = entSem.find(r => !r.lote)
    if (sinLote) { alert(`\"${sinLote.name}\" no existe en tus semillas. En \"Lo que entregué\" elige un lote de semillas que ya tengas.`); return }
    if (todosEnt.concat(todosRec).some(r => r.qty <= 0)) { alert('Cada línea necesita una cantidad mayor a 0.'); return }
    if (!validarSemillas(entSem, recSem, [])) return
    const sinPlanta = entregados.find(r => !r.planta)
    if (sinPlanta) { alert(`"${sinPlanta.name}" no existe en tu galería. En "Lo que entregué" elige plantas que ya tengas.`); return }
    if (entregados.concat(recibidos).some(r => r.qty <= 0)) { alert('Cada planta necesita una cantidad mayor a 0.'); return }
    const salida = new Map() // lo que sale del inventario (junta las repetidas)
    entregados.forEach(r => salida.set(r.planta.id, (salida.get(r.planta.id) || 0) + r.qty))
    for (const [id, qty] of salida) {
      const pl = plants.find(x => x.id === id)
      if ((Number(pl.stock) || 0) < qty) { alert(`No alcanza el stock de "${pl.name}": tienes ${pl.stock || 0} y entregas ${qty}.`); return }
    }
    setIntSaving(true)
    let cabecera = null
    try {
      const { data: cab, error: e1 } = await supabase.from('intercambios').insert({ fecha: intForm.fecha || hoyISO(), contacto, nota: intForm.nota.trim() || null }).select().single()
      if (e1 || !cab) throw new Error(e1 ? e1.message : 'No se pudo crear el intercambio')
      cabecera = cab
      const filas = entregados.map(r => ({ intercambio_id: cab.id, direccion: 'entregado', plant_id: String(r.planta.id), plant_name: r.planta.name, quantity: r.qty, ...(intConfOk ? { confirmado: r.ok } : {}), ...(intTipoOk ? { tipo: r.tipo } : {}) }))
      for (const r of recibidos) {
        let pl = r.planta
        if (!pl) { // planta nueva: se crea oculta y con stock 0
          const fotoUrl = r.file ? await uploadImage(r.file) : null
          const { data: nueva, error: e3 } = await supabase.from('plants').insert({ name: r.name, category_id: r.categoria || null, price: 0, stock: 0, image_url: fotoUrl, active: false, flagged: false }).select().single()
          if (e3 || !nueva) throw new Error(`No se pudo crear "${r.name}": ${e3 ? e3.message : ''}`)
          pl = nueva
        }
        filas.push({ intercambio_id: cab.id, direccion: 'recibido', plant_id: String(pl.id), plant_name: pl.name, quantity: r.qty, estado: 'cuarentena', estado_fecha: new Date().toISOString(), ...(intConfOk ? { confirmado: r.ok } : {}), ...(intTipoOk ? { tipo: r.tipo } : {}) })
      }
      if (filas.length) {
        const { error: e2 } = await supabase.from('intercambio_items').insert(filas)
        if (e2) throw new Error(e2.message)
      }
      for (const [id, qty] of salida) { // lo entregado sale del inventario
        const pl = plants.find(x => x.id === id)
        const nuevoStock = Math.max(0, (Number(pl.stock) || 0) - qty)
        const patch = { stock: nuevoStock }
        if (pl.stock_disponible != null) patch.stock_disponible = Math.min(Number(pl.stock_disponible) || 0, nuevoStock)
        const { error: e4 } = await supabase.from('plants').update(patch).eq('id', id)
        if (e4) throw new Error(`No se pudo descontar "${pl.name}": ${e4.message}`)
      }
      await aplicarSemillasIntercambio(cab, entSem, recSem, [], contacto)
      setIntFormOpen(false)
      alert(`Intercambio ${folioInt(cab)} guardado.` + (recibidos.length ? ' Lo recibido quedó en cuarentena y no suma al stock hasta que pase a "Establecida".' : ''))
    } catch (err) {
      if (cabecera) await supabase.from('intercambios').delete().eq('id', cabecera.id) // se borra con sus líneas
      const msg = err instanceof Error ? err.message : String(err)
      if (/intercambio/i.test(msg) && /(does not exist|schema cache|relation)/i.test(msg)) setIntercambiosOk(false)
      alert('No se pudo guardar el intercambio: ' + msg)
    } finally {
      setIntSaving(false)
      await loadData()
    }
  }

  // Cambia el estado de una planta recibida. Solo "Establecida" cuenta en el stock.
  async function cambiarEstadoIntercambio(item, nuevo) {
    if (item.estado === nuevo) return
    const delta = (nuevo === 'establecida' ? item.quantity : 0) - (item.estado === 'establecida' ? item.quantity : 0)
    if (item.estado === 'establecida' && !confirm(`Esta planta ya estaba en tu inventario. Se descontarán ${item.quantity} del stock de "${item.plant_name}". ¿Continuar?`)) return
    const { error } = await supabase.from('intercambio_items').update({ estado: nuevo, estado_fecha: new Date().toISOString() }).eq('id', item.id)
    if (error) { alert('No se pudo cambiar el estado: ' + error.message); return }
    const pl = plants.find(x => String(x.id) === String(item.plant_id))
    if (pl && delta !== 0) await supabase.from('plants').update({ stock: Math.max(0, (Number(pl.stock) || 0) + delta) }).eq('id', pl.id)
    await loadData()
  }

  // Renombrar una planta también la renombra en sus intercambios (que guardan una copia del nombre).
  async function renombrarPlantaEverywhere(id, name) {
    await syncPlantName(id, name)
    const { error } = await supabase.from('intercambio_items').update({ plant_name: name }).eq('plant_id', String(id))
    if (!error) setIntercambioItems(prev => prev.map(x => (String(x.plant_id) === String(id) ? { ...x, plant_name: name } : x)))
  }

  // Casilla de visto de una línea (entregada / recibida). Solo es un control: no mueve el stock.
  async function marcarItemIntercambio(item, valor) {
    const { error } = await supabase.from('intercambio_items').update({ confirmado: valor }).eq('id', item.id)
    if (error) { alert('No se pudo marcar: ' + error.message); return }
    setIntercambioItems(prev => prev.map(x => (x.id === item.id ? { ...x, confirmado: valor } : x)))
  }

  // Quita UNA planta de un intercambio ya guardado (la ✕ de la tabla), devolviendo o descontando el stock que movió.
  async function eliminarItemIntercambio(item) {
    const esSem = !!item.seed_batch_id
    const d = item.direccion === 'entregado' ? item.quantity : ((esSem || item.estado === 'establecida') ? -item.quantity : 0)
    const efecto = d > 0 ? `Vuelven ${d} al stock de \"${item.plant_name}\".` : d < 0 ? `Se descuentan ${-d} del stock de \"${item.plant_name}\".` : 'No cambia el stock.'
    if (!confirm(`¿Quitar \"${item.plant_name}\" (× ${item.quantity}) de este intercambio?\n\n${efecto}`)) return
    const { error } = await supabase.from('intercambio_items').delete().eq('id', item.id)
    if (error) { alert('No se pudo quitar: ' + error.message); return }
    if (esSem) {
      const sb = seedBatches.find(x => String(x.id) === String(item.seed_batch_id))
      if (sb && d !== 0) await supabase.from('seed_batches').update({ stock: Math.max(0, (Number(sb.stock) || 0) + d) }).eq('id', sb.id)
    } else {
      const pl = plants.find(x => String(x.id) === String(item.plant_id))
      if (pl && d !== 0) await supabase.from('plants').update({ stock: Math.max(0, (Number(pl.stock) || 0) + d) }).eq('id', pl.id)
    }
    await loadData()
  }

  async function eliminarIntercambio(i) {
    const its = intercambioItems.filter(x => x.intercambio_id === i.id)
    if (!confirm(`¿Borrar ${folioInt(i)}?\n\nLo que entregaste vuelve al inventario y lo recibido que ya estaba "Establecida" se descuenta.`)) return
    const { error } = await supabase.from('intercambios').delete().eq('id', i.id)
    if (error) { alert('No se pudo borrar: ' + error.message); return }
    const delta = new Map()
    const deltaSem = new Map()
    its.forEach(x => {
      if (x.seed_batch_id) { // semillas: el lote recupera lo entregado y pierde lo recibido
        const ds = x.direccion === 'entregado' ? x.quantity : -x.quantity
        deltaSem.set(String(x.seed_batch_id), (deltaSem.get(String(x.seed_batch_id)) || 0) + ds)
        return
      }
      const d = x.direccion === 'entregado' ? x.quantity : (x.estado === 'establecida' ? -x.quantity : 0)
      if (d) delta.set(String(x.plant_id), (delta.get(String(x.plant_id)) || 0) + d)
    })
    for (const [bid, d] of deltaSem) {
      const sb = seedBatches.find(x => String(x.id) === bid)
      if (sb) await supabase.from('seed_batches').update({ stock: Math.max(0, (Number(sb.stock) || 0) + d) }).eq('id', sb.id)
    }
    for (const [pid, d] of delta) {
      const pl = plants.find(x => String(x.id) === pid)
      if (pl) await supabase.from('plants').update({ stock: Math.max(0, (Number(pl.stock) || 0) + d) }).eq('id', pl.id)
    }
    await loadData()
  }

  // Foto que muestra el carrusel de la tienda para una planta (null = la portada, Foto 1)
  async function setCarouselPhoto(id, url) {
    const plant = plants.find(x => x.id === id)
    if (!plant) return
    const value = url && url !== plant.image_url ? url : null
    const { error } = await supabase.from('plants').update({ carousel_image_url: value }).eq('id', id)
    if (error) {
      alert(/carousel_image_url/i.test(error.message)
        ? 'Falta crear una columna en la base de datos. Pega esto en Supabase (SQL Editor) y vuelve a intentar:\n\nalter table plants add column if not exists carousel_image_url text;'
        : 'No se pudo guardar la foto del carrusel: ' + error.message)
      return
    }
    setCarouselPickFor(null)
    await loadData()
  }

  // Descuento escrito en la pantalla Tienda (0 lo quita). Solo plantas, no semillas.
  async function applyDiscountPercent(ids, value) {
    if (ids.length === 0) { alert('El descuento es solo para plantas. Las semillas seleccionadas se ignoran.'); return }
    if (String(value).trim() === '') { alert('Escribe el % de descuento (0 para quitarlo).'); return }
    const percent = Math.max(0, Math.min(100, Number(value) || 0))
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from('plants').update({ discount_percent: percent, on_sale: percent > 0 }).in('id', ids.slice(i, i + 50))
      if (error) { alert('No se pudo aplicar el descuento: ' + error.message); break }
    }
    await loadData()
  }

  // Carrusel de la tienda ("🔜 Próximamente"): pone o quita a varias plantas a la vez
  async function setComingSoonBulk(ids, value) {
    if (ids.length === 0) { alert('El carrusel es solo para plantas. Las semillas seleccionadas se ignoran.'); return }
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from('plants').update({ coming_soon: value }).in('id', ids.slice(i, i + 50))
      if (error) { alert('No se pudo actualizar el carrusel: ' + error.message); break }
    }
    await loadData()
  }

  // Mensajes listos para clientes nuevos (Marketplace, Messenger, WhatsApp). Cada uno se envía por separado:
  // así el catálogo y el WhatsApp salen como tarjeta con el logo, y no como una dirección larga.
  async function compartirParaCliente(tipo) {
    const catalogo = `${CLIENT_URL}/?shared=1`
    const waLink = `https://wa.me/${WHATSAPP_NEGOCIO}`
    const saludo = '¡Hola! 🌿 Gracias por escribirnos.\nSomos Diamantev 💎, vivero de plantas ornamentales en Quito.\n\n🚚 Hacemos envíos a todo el país.\nCada planta es una joya viva 💎'
    const textos = {
      presentacion: `${saludo}\n\n📖 Te dejo nuestro catálogo con fotos, precios y disponibilidad 👇`,
      catalogo,
      whatsapp: `💬 Para pedidos o dudas, escríbenos por WhatsApp 👇\n${waLink}`,
      // Todo en un solo mensaje: la imagen (banner, saludo y logo con "Catálogo") y, debajo, solo estos enlaces
      todo: `📖 Catálogo 👇\n${catalogo}\n\n💬 Para pedidos o dudas, escríbenos por WhatsApp 👇\n${waLink}`,
    }
    const texto = textos[tipo]
    if (!texto) return
    try {
      if (tipo === 'todo') {
        // Se comparte la imagen con el texto como pie de foto. Si este celular o app no acepta imagen + texto, se envía solo el texto.
        try {
          // Por si la app (por ejemplo Messenger) no incluye el texto con la imagen, queda copiado para pegarlo
          try { await navigator.clipboard.writeText(texto) } catch (errCopia) { /* si no se puede copiar, no pasa nada */ }
          const resp = await fetch('/saludo-diamantev.jpg')
          const blob = await resp.blob()
          const file = new File([blob], 'diamantev.jpg', { type: 'image/jpeg' })
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text: texto })
            return
          }
        } catch (errImg) {
          if (errImg && errImg.name === 'AbortError') return
        }
      }
      if (navigator.share) await navigator.share({ text: texto })
      else window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
    } catch (err) {
      if (!(err && err.name === 'AbortError')) alert('No se pudo compartir. Intenta de nuevo.')
    }
  }

  // Link de la tienda (es el mismo catálogo que ve el cliente): no marca nada, solo lo envía
  async function sendStoreLink() {
    const link = `${CLIENT_URL}/?shared=1`
    const shareText = `🌿 Catálogo Diamantev:\n${link}`
    try {
      if (navigator.share) await navigator.share({ title: 'Plantas Diamantev', text: shareText })
      else window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')
    } catch (err) {
      if (!(err && err.name === 'AbortError')) alert('No se pudo compartir. Intenta de nuevo.')
    }
  }

  async function applyBulkDiscount(ids) {
    if (ids.length === 0) return
    const input = prompt(`¿Qué % de descuento querés aplicar a las ${ids.length} planta(s) seleccionada(s)? (0 para quitar el descuento)`)
    if (input === null) return
    const percent = Math.max(0, Math.min(100, Number(input) || 0))
    await supabase.from('plants').update({ discount_percent: percent, on_sale: percent > 0 }).in('id', ids)
    loadData()
  }

  async function updatePlantHeight(id, height) {
    await supabase.from('plants').update({ height: height.trim() }).eq('id', id)
    loadData()
  }

  async function updatePlantName(id, newName) {
    const name = newName.trim()
    if (!name) return
    await renombrarPlantaEverywhere(id, name)
    loadData()
  }

  // Crea la categoría en la BD y la deja elegida en el borrador (se asigna a la planta al Guardar cambios)
  async function createCategoryForPlantInv() {
    const name = inlineNewCategoryName.trim()
    if (!name) { alert('Ponle un nombre a la categoría'); return }
    const { data, error } = await supabase.from('categories').insert({ name, emoji: inlineNewCategoryEmoji || '🌿' }).select().single()
    if (error) { alert('Error al crear la categoría: ' + error.message); return }
    setCategories(prev => [...prev, data].sort((a, b) => String(a.name).localeCompare(String(b.name))))
    setPlantInvDraft(d => (d ? { ...d, categoryId: data.id } : d))
    setShowInlineNewCategory(false)
    setInlineNewCategoryName('')
    setInlineNewCategoryEmoji('🌿')
  }

  // Guarda de una vez todo el panel "Compra e inventario" de la planta abierta
  // ---------- Marca de agua: sube hasta 10 fotos, compártelas con la marca DIAMANTEV y bórralas ----------
  async function abrirMarcaAgua() {
    setMarcaAguaOpen(true)
    try {
      const todos = (await mwGetAll()).sort((a, b) => (a.creado || 0) - (b.creado || 0))
      setMarcaAguaItems(prev => { prev.forEach(x => URL.revokeObjectURL(x.url)); return todos.map(t => ({ ...t, url: URL.createObjectURL(t.blob) })) })
      setMarcaAguaSel(new Set())
    } catch (err) { console.error('Marca de agua: no se pudo leer', err) }
  }

  async function agregarFotosMarcaAgua(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    const cupo = MW_MAX - marcaAguaItems.length
    if (cupo <= 0) { alert(`Ya tienes ${MW_MAX} fotos. Borra alguna para subir más.`); return }
    if (files.length > cupo) alert(`Solo caben ${cupo} más (máximo ${MW_MAX}). Agrego las primeras ${cupo}.`)
    setMarcaAguaBusy(true)
    try {
      const nuevos = []
      for (const f of files.slice(0, cupo)) {
        const blob = await mwReducir(f)
        if (!blob) continue
        const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, blob, creado: Date.now() }
        await mwPut(item)
        nuevos.push({ ...item, url: URL.createObjectURL(blob) })
      }
      setMarcaAguaItems(prev => [...prev, ...nuevos])
    } catch (err) { alert('No se pudieron guardar las fotos: ' + (err && err.message ? err.message : err)) }
    setMarcaAguaBusy(false)
  }

  async function borrarFotosMarcaAgua(ids) {
    for (const id of ids) { try { await mwDelete(id) } catch (err) { console.error(err) } }
    setMarcaAguaItems(prev => { prev.filter(x => ids.includes(x.id)).forEach(x => URL.revokeObjectURL(x.url)); return prev.filter(x => !ids.includes(x.id)) })
    setMarcaAguaSel(prev => { const n = new Set(prev); ids.forEach(id => n.delete(id)); return n })
  }

  async function compartirFotosMarcaAgua(items) {
    if (items.length === 0) return
    setMarcaAguaBusy(true)
    try {
      const files = []
      for (const it of items) {
        const marcada = await watermarkBlob(it.blob)
        if (marcada) files.push(new File([marcada], `diamantev-${files.length + 1}.jpg`, { type: 'image/jpeg' }))
      }
      if (files.length === 0) { alert('No se pudo poner la marca de agua en las fotos.') }
      else if (navigator.share && navigator.canShare && navigator.canShare({ files })) { await navigator.share({ title: 'Diamantev', files }) }
      else {
        files.forEach(f => { const u = URL.createObjectURL(f); const a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); URL.revokeObjectURL(u) })
      }
    } catch (err) { if (err && err.name !== 'AbortError') alert('No se pudo compartir: ' + (err.message || err)) }
    setMarcaAguaBusy(false)
  }

  // Botón "Google Fotos" de la ficha: abre el álbum de la planta; si aún no tiene enlace, lo pide y lo guarda.
  async function abrirAlbumPlanta(plantId) {
    const plant = plants.find(pl => pl.id === plantId)
    const norm = s => { const u = String(s || '').trim(); if (!u) return ''; return /^https?:\/\//i.test(u) ? u : 'https://' + u }
    const guardado = norm(plantInvDraft && plantInvDraft.plantId === plantId ? plantInvDraft.albumUrl : plant?.album_url)
    if (guardado) { window.open(guardado, '_blank', 'noopener,noreferrer'); return }
    const pegado = window.prompt('Esta planta aún no tiene álbum.\nPega aquí el enlace del álbum de Google Fotos:')
    const u = norm(pegado)
    if (!u) return
    const { error } = await supabase.from('plants').update({ album_url: u }).eq('id', plantId)
    if (error) { alert(`No se pudo guardar el enlace: ${error.message}`); return }
    setPlants(prev => prev.map(pl => (pl.id === plantId ? { ...pl, album_url: u } : pl)))
    setPlantInvDraft(d => (d && d.plantId === plantId ? { ...d, albumUrl: u } : d))
    setPlantInvBase(d => (d && d.plantId === plantId ? { ...d, albumUrl: u } : d))
  }

  async function savePlantInv() {
    const d = plantInvDraft
    if (!d || !plantInv || savingPlantInv) return
    const plantId = d.plantId
    const stock = Math.max(0, parseInt(d.stock, 10) || 0)
    const stockDisponible = Math.max(0, Math.min(stock, parseInt(d.stockDisponible, 10) || 0))
    const placed = Math.max(0, parseInt(d.placed, 10) || 0)
    const printed = Math.max(0, parseInt(d.printed, 10) || 0) + placed // total = disponibles + colocadas
    const namePlaced = Math.max(0, parseInt(d.namePlaced, 10) || 0)
    const namePrinted = Math.max(0, parseInt(d.namePrinted, 10) || 0) + namePlaced
    const compra = plantInv.compras.find(c => String(c.id) === String(d.compraId)) || null
    const lote = compra && compra.lote_id ? plantInv.lotes.find(l => l.id === compra.lote_id) : null
    const proveedor = d.proveedor.trim() || null
    const fechaISO = d.fecha ? new Date(d.fecha + 'T12:00:00').toISOString() : null

    // Validaciones antes de escribir nada
    let numero = null
    if (lote && String(d.numero).trim() !== '') {
      numero = Number(d.numero)
      if (!Number.isInteger(numero) || numero < 1) { alert('El N.° de compra debe ser un número entero mayor que 0'); return }
      if (numero !== lote.numero && lotes.some(l => l.id !== lote.id && l.numero === numero)) {
        alert(`Ya existe la compra #${numero}. Elige otro número.`)
        return
      }
    }

    const stockCambiado = !!plantInvBase && String(parseInt(plantInvBase.stock, 10) || 0) !== String(stock)
    const motivoStock = stockCambiado ? prompt(`Cambiaste el stock total de ${parseInt(plantInvBase.stock, 10) || 0} a ${stock}.\n¿Motivo? (opcional, ej. vinieron 51 en vez de 50)`) : null
    setSavingPlantInv(true)
    const errores = []

    // 1) Planta: categoría, stock y etiquetas
    const plantUpdates = { category_id: d.categoryId || null, stock, stock_disponible: stockDisponible, label_printed_count: printed, label_placed_count: placed, label_name_printed_count: namePrinted, label_name_placed_count: namePlaced, album_url: (() => { const u = String(d.albumUrl || '').trim(); if (!u) return null; return /^https?:\/\//i.test(u) ? u : 'https://' + u })() }
    const { error: pErr } = await supabase.from('plants').update(plantUpdates).eq('id', plantId)
    if (pErr) errores.push('inventario: ' + pErr.message)
    else {
      setPlants(prev => prev.map(pl => (pl.id === plantId ? { ...pl, ...plantUpdates } : pl)))
      if (stockCambiado) await anotarUltimoMovimiento(plantId, (motivoStock && motivoStock.trim()) || 'Cambio manual del stock total')
    }

    // 2) Compra: N.°, fecha y proveedor
    if (compra) {
      if (lote) {
        const updates = { proveedor }
        if (fechaISO) updates.created_at = fechaISO
        if (numero != null && numero !== lote.numero) updates.numero = numero
        const { error: lErr } = await supabase.from('compra_lotes').update(updates).eq('id', lote.id)
        if (lErr) {
          errores.push('compra: ' + lErr.message)
        } else {
          setLotes(prev => prev.map(l => (l.id === lote.id ? { ...l, ...updates } : l)))
          setPlantInv(prev => (prev ? { ...prev, lotes: prev.lotes.map(l => (l.id === lote.id ? { ...l, ...updates } : l)) } : prev))
          // Las líneas de la compra llevan una copia del proveedor: se mantiene igual que el lote
          if ((lote.proveedor || null) !== proveedor) {
            const { error: e2 } = await supabase.from('compras').update({ proveedor }).eq('lote_id', lote.id)
            if (e2) {
              errores.push('proveedor de las líneas: ' + e2.message)
            } else {
              setCompras(prev => prev.map(c => (c.lote_id === lote.id ? { ...c, proveedor } : c)))
              setPlantInv(prev => (prev ? { ...prev, compras: prev.compras.map(c => (c.lote_id === lote.id ? { ...c, proveedor } : c)) } : prev))
            }
          }
          if (updates.numero != null) loadData() // reordena las compras por su nuevo número (en segundo plano)
        }
      } else {
        const updates = { proveedor }
        if (fechaISO) updates.created_at = fechaISO
        const { error: cErr } = await supabase.from('compras').update(updates).eq('id', compra.id)
        if (cErr) {
          errores.push('compra: ' + cErr.message)
        } else {
          setCompras(prev => prev.map(c => (c.id === compra.id ? { ...c, ...updates } : c)))
          setPlantInv(prev => (prev ? { ...prev, compras: prev.compras.map(c => (c.id === compra.id ? { ...c, ...updates } : c)) } : prev))
        }
      }
    }

    setSavingPlantInv(false)
    if (errores.length > 0) {
      alert('Algunos cambios no se pudieron guardar:\n- ' + errores.join('\n- '))
      return
    }
    const saved = {
      ...d,
      stock: String(stock),
      printed: String(printed - placed),
      placed: String(placed),
      proveedor: proveedor || '',
      numero: numero != null ? String(numero) : d.numero,
    }
    setPlantInvDraft(saved)
    setPlantInvBase(saved)
    setPlantInvMsg('✔ Cambios guardados')
    setTimeout(() => setPlantInvMsg(''), 2500)
  }

  async function updateStock(id, newStock) {
    await supabase.from('plants').update({ stock: newStock }).eq('id', id)
    loadData()
  }

  // Corregir el stock directo desde la Tabla (sin abrir la planta). Mantiene lo que ya estaba apartado: disponible = nuevo stock - apartado.
  async function updateStockRapido(row, texto) {
    const nuevo = Math.max(0, Math.floor(Number(texto)))
    if (!Number.isFinite(nuevo) || String(texto).trim() === '') return
    if (nuevo === Number(row.stock)) return
    if (row.isSeed) {
      const undo = patchLocal(setSeedBatches, seedBatches, [row.seedBatchId], { stock: nuevo })
      const { error } = await supabase.from('seed_batches').update({ stock: nuevo }).eq('id', row.seedBatchId)
      if (error) { undo(); alert('No se pudo guardar el stock: ' + error.message) }
      return
    }
    const pl = plants.find(x => x.id === row.id)
    if (!pl) return
    const patch = { stock: nuevo }
    if (pl.stock_disponible != null) {
      const apartado = Math.max(0, (Number(pl.stock) || 0) - (Number(pl.stock_disponible) || 0))
      patch.stock_disponible = Math.max(0, nuevo - apartado)
    }
    const undo = patchLocal(setPlants, plants, [pl.id], patch)
    const { error } = await supabase.from('plants').update(patch).eq('id', pl.id)
    if (error) { undo(); alert('No se pudo guardar el stock: ' + error.message) }
  }

  // Precio de venta directo desde la Tabla.
  async function updatePrecioRapido(row, texto) {
    if (String(texto).trim() === '') return
    const nuevo = Math.max(0, Math.round(Number(texto) * 100) / 100)
    if (!Number.isFinite(nuevo) || nuevo === Number(row.price)) return
    const pl = plants.find(x => x.id === row.id)
    if (!pl) return
    const undo = patchLocal(setPlants, plants, [pl.id], { price: nuevo })
    const { error } = await supabase.from('plants').update({ price: nuevo }).eq('id', pl.id)
    if (error) { undo(); alert('No se pudo guardar el precio: ' + error.message) }
  }

  // Presentación (planta / bulbo / esqueje / semilla) directo desde el panel Tienda.
  const PRESENTACIONES_ADMIN = [['planta', '🪴 Planta'], ['bulbo', '🧅 Bulbo'], ['esqueje', '✂️ Esqueje'], ['semilla', '🌰 Semilla']]
  async function updatePresentacionRapido(plantId, valor) {
    const nuevo = valor || null
    const pl = plants.find(x => x.id === plantId)
    if (!pl || (pl.presentacion || null) === nuevo) return
    const undo = patchLocal(setPlants, plants, [plantId], { presentacion: nuevo })
    const { error } = await supabase.from('plants').update({ presentacion: nuevo }).eq('id', plantId)
    if (error) {
      undo()
      alert(/presentacion/i.test(error.message)
        ? 'Falta crear la columna "presentacion" en Supabase. Ejecuta en el SQL Editor:\n\nalter table plants add column if not exists presentacion text;'
        : 'No se pudo guardar la presentación: ' + error.message)
    }
  }
  // Venta mínima (cantidad mínima por pedido en el catálogo): solo plantas.
  async function updateMinimoRapido(x, texto) {
    if (x.isSeed) return
    const nuevo = Math.max(1, Math.floor(Number(texto) || 1))
    if (nuevo === (Number(x.venta_minima) || 1)) return
    const undo = patchLocal(setPlants, plants, [x.id], { venta_minima: nuevo })
    const { error } = await supabase.from('plants').update({ venta_minima: nuevo }).eq('id', x.id)
    if (error) {
      undo()
      alert(/venta_minima/i.test(error.message)
        ? 'Falta crear la columna "venta_minima" en Supabase. Ejecuta en el SQL Editor:\n\nalter table plants add column if not exists venta_minima integer not null default 1;'
        : 'No se pudo guardar la venta mínima: ' + error.message)
    }
  }
  // Precio desde el panel Tienda: plantas y lotes de semillas.
  async function updatePrecioTienda(x, texto) {
    if (String(texto).trim() === '') return
    const nuevo = Math.max(0, Math.round(Number(texto) * 100) / 100)
    if (!Number.isFinite(nuevo) || nuevo === Number(x.price)) return
    if (x.isSeed) { await updateSeedBatchField(x.seedBatchId, 'price', nuevo); return }
    await updatePrecioRapido({ id: x.id, price: x.price }, texto)
  }

  // Descuento (%) directo desde la Tabla. Vacío o 0 = sin descuento.
  async function updateDescuentoRapido(row, texto) {
    const nuevo = String(texto).trim() === '' ? 0 : Math.max(0, Math.min(100, Math.round(Number(texto) || 0)))
    if (nuevo === (Number(row.discountPercent) || 0)) return
    const pl = plants.find(x => x.id === row.id)
    if (!pl) return
    const patch = { discount_percent: nuevo, on_sale: nuevo > 0 }
    const undo = patchLocal(setPlants, plants, [pl.id], patch)
    const { error } = await supabase.from('plants').update(patch).eq('id', pl.id)
    if (error) { undo(); alert('No se pudo guardar el descuento: ' + error.message) }
  }

  // Disponible = lo que se puede vender ahora (nunca más que el stock).
  async function updateDisponibleRapido(row, texto) {
    if (String(texto).trim() === '') return
    const nuevo = Math.min(Math.max(0, Math.floor(Number(texto))), Number(row.stock) || 0)
    if (!Number.isFinite(nuevo) || nuevo === Number(row.stockDisponible)) return
    const pl = plants.find(x => x.id === row.id)
    if (!pl) return
    const undo = patchLocal(setPlants, plants, [pl.id], { stock_disponible: nuevo })
    const { error } = await supabase.from('plants').update({ stock_disponible: nuevo }).eq('id', pl.id)
    if (error) { undo(); alert('No se pudo guardar el disponible: ' + error.message) }
  }

  async function updatePrice(id, newPrice) {
    await supabase.from('plants').update({ price: newPrice }).eq('id', id)
    loadData()
  }

  async function copySharedLink() {
    const link = `${CLIENT_URL}/?shared=1`
    await navigator.clipboard.writeText(link)
    alert('Link copiado. Muestra las plantas que están en la tienda. Pégalo en WhatsApp para enviarlo.')
  }

  async function markSelectedShared(idsSet, value) {
    const ids = Array.from(idsSet)
    if (ids.length === 0) return
    await supabase.from('plants').update({ shared_visible: value }).in('id', ids)
    loadData()
  }

  // Color puesto a mano (una o varias plantas): queda protegido, la detección automática no lo pisa.
  async function setPlantsColor(ids, color) {
    if (!ids || ids.length === 0) return
    const patch = { color, color_manual: true }
    const undo = patchLocal(setPlants, plants, ids, patch)
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from('plants').update(patch).in('id', ids.slice(i, i + 50))
      if (error) { undo(); alertColorError(error); return }
    }
  }

  // Detecta el color con la foto y lo guarda (color_manual = false).
  async function runColorDetection(targets, silent = false) {
    const list = targets.filter(p => p.image_url)
    if (list.length === 0 || colorRunning.current) return
    colorRunning.current = true
    setColorScan({ done: 0, total: list.length })
    let done = 0, failed = 0
    try {
      for (const p of list) {
        colorTried.current.add(p.id)
        try {
          const color = await detectColorFromUrl(p.image_url)
          if (color) {
            const patch = { color, color_manual: false }
            const { error } = await supabase.from('plants').update(patch).eq('id', p.id)
            if (error) { if (silent) console.error(error); else alertColorError(error); break }
            setPlants(prev => prev.map(r => (r.id === p.id ? { ...r, ...patch } : r)))
          } else failed++
        } catch (e) { console.error('Color:', e); failed++ }
        done++
        setColorScan({ done, total: list.length })
      }
    } finally {
      colorRunning.current = false
      setColorScan(null)
    }
    if (failed > 0 && !silent) alert(`No se pudo detectar el color de ${failed} planta(s) (foto sin flor clara o que no cargó). Asígnalas a mano tocando 🎨 en su tarjeta.`)
  }

  async function redetectColors(ids) {
    const targets = plants.filter(p => ids.includes(p.id) && p.image_url)
    if (targets.length === 0) { alert('Estas plantas no tienen foto para detectar el color.'); return }
    for (let i = 0; i < ids.length; i += 50) {
      await supabase.from('plants').update({ color_manual: false }).in('id', ids.slice(i, i + 50))
    }
    setPlants(prev => prev.map(r => (ids.includes(r.id) ? { ...r, color_manual: false } : r)))
    runColorDetection(targets)
  }

  async function toggleMarcadoCliente(id, current) {
    const next = !current
    const undo = patchLocal(setPlants, plants, [id], { marcado_cliente: next }) // se ve al instante
    const { error } = await supabase.from('plants').update({ marcado_cliente: next }).eq('id', id)
    if (error) { undo(); alertMarcadoClienteError(error) }
  }

  async function markSelectedCliente(idsSet, value) {
    const ids = Array.from(idsSet)
    if (ids.length === 0) return
    const undo = patchLocal(setPlants, plants, ids, { marcado_cliente: value })
    // Por lotes de 50: con cientos de ids, una sola consulta .in() puede exceder el largo de URL permitido.
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from('plants').update({ marcado_cliente: value }).in('id', ids.slice(i, i + 50))
      if (error) { undo(); alertMarcadoClienteError(error); loadData(); return }
    }
  }

  // Orden natural por nombre (Epidendrum 2 antes que 10); los nombres-código al final.
  function labelItemsList() {
    return [...plants, ...seedBatchesAsItems()].sort((a, b) => {
      const ca = esNombreCodigo(a.name), cb = esNombreCodigo(b.name)
      if (ca !== cb) return ca ? 1 : -1
      return naturalCollator.compare(a.name || '', b.name || '')
    })
  }
  // Pantalla Tienda: muestra TODAS las que ya están en la tienda (las que ve el cliente) más las que marques con casillas para agregar.
  function tiendaListaItems() {
    return labelItemsList().filter(x => modeSets.tienda.has(x.id) || (x.marcado_cliente && !x.coming_soon))
  }
  function selectedRealPlantIds() { return Array.from(selectedLabels).filter(id => !isSeedId(id)) }
  function requireRealPlantIds() {
    const ids = selectedRealPlantIds()
    if (ids.length === 0) { alert('Esta acción es solo para plantas. Las semillas seleccionadas se ignoran.') }
    return ids
  }
  function markSelectedClienteAll(set, value) {
    const ids = Array.from(set)
    markSelectedCliente(new Set(ids.filter(id => !isSeedId(id))), value)
    markSeedBatchesCliente(ids.filter(isSeedId).map(id => id.slice(5)), value)
  }
  // La tienda queda solo con la lista seleccionada: se quitan las demás que estuvieran visibles al cliente.
  function dejarSoloEstasEnTienda() {
    const sel = new Set(selectedLabels)
    if (sel.size === 0) return
    const otros = labelItemsList().filter(x => x.marcado_cliente && !x.coming_soon && !sel.has(x.id)).map(x => x.id) // las del carrusel se respetan
    if (!window.confirm(`En la tienda quedarán solo estas ${sel.size}.${otros.length ? ` Se quitarán otras ${otros.length} que hoy están visibles para el cliente.` : ''} ¿Continuar?`)) return
    if (otros.length) markSelectedClienteAll(new Set(otros), false)
    markSelectedClienteAll(sel, true)
  }

  async function markPlantsAction(ids, field) {
    ids = ids.filter(id => !isSeedId(id))
    if (ids.length === 0) return
    await supabase.from('plants').update({ [field]: new Date().toISOString() }).in('id', ids)
    loadData()
  }

  async function addPrintedLabels(idsWithQty) {
    for (const { id, qty } of idsWithQty) {
      if (!qty || qty <= 0 || isSeedId(id)) continue
      const plant = plants.find(p => p.id === id)
      const current = Number(plant?.label_printed_count) || 0
      await supabase.from('plants').update({ label_printed_count: current + qty }).eq('id', id)
    }
    await loadData()
  }

  async function addPrintedNameLabels(idsWithQty) {
    for (const { id, qty } of idsWithQty) {
      if (!qty || qty <= 0 || isSeedId(id)) continue
      const plant = plants.find(p => p.id === id)
      const current = Number(plant?.label_name_printed_count) || 0
      await supabase.from('plants').update({ label_name_printed_count: current + qty }).eq('id', id)
    }
    await loadData()
  }

  // Guarda los 4 números desde la tarjeta de la galería. "Tengo" = disponibles (aún sin colocar) y "Colocadas" = ya puestas.
  // En la base de datos el total impreso = disponibles + colocadas. Se guarda solo al terminar de llenar cada casilla.
  async function saveLabelSheet(draft = labelSheetFor, cerrar = true) {
    const d = draft
    if (!d) return
    const n = v => Math.max(0, parseInt(v, 10) || 0)
    const patch = {
      label_printed_count: n(d.idP) + n(d.idC), label_placed_count: n(d.idC),
      label_name_printed_count: n(d.nameP) + n(d.nameC), label_name_placed_count: n(d.nameC),
    }
    const actual = plants.find(pl => pl.id === d.id)
    const igual = actual && Object.keys(patch).every(k => (Number(actual[k]) || 0) === patch[k])
    if (!igual) {
      const { error } = await supabase.from('plants').update(patch).eq('id', d.id)
      if (error) { alert('No se pudo guardar: ' + error.message); return }
      setPlants(prev => prev.map(pl => (pl.id === d.id ? { ...pl, ...patch } : pl)))
    }
    if (cerrar) setLabelSheetFor(null)
  }

  async function incrementLabelPlaced(id) {
    const plant = plants.find(p => p.id === id)
    if (!plant) return
    const printed = Number(plant.label_printed_count) || 0
    const placed = Number(plant.label_placed_count) || 0
    if (placed >= printed) return
    await supabase.from('plants').update({ label_placed_count: placed + 1 }).eq('id', id)
    loadData()
  }

  async function updateLabelCounts(id, printed, placed) {
    const p = Math.max(0, Number(printed) || 0)
    const c = Math.max(0, Math.min(p, Number(placed) || 0))
    await supabase.from('plants').update({ label_printed_count: p, label_placed_count: c }).eq('id', id)
    loadData()
  }

  async function markAllPlacedForSelected(ids) {
    for (const id of ids) {
      const plant = plants.find(p => p.id === id)
      const printed = Number(plant?.label_printed_count) || 0
      await supabase.from('plants').update({ label_placed_count: printed }).eq('id', id)
    }
    await loadData()
  }

  async function toggleIsNew(id, current) {
    await supabase.from('plants').update({ is_new: !current }).eq('id', id)
    loadData()
  }

  async function updatePlantCategory(id, categoryId) {
    await supabase.from('plants').update({ category_id: categoryId || null }).eq('id', id)
    loadData()
  }

  async function toggleOnSale(id, current) {
    await supabase.from('plants').update({ on_sale: !current }).eq('id', id)
    loadData()
  }

  async function toggleComingSoon(id, current) {
    await supabase.from('plants').update({ coming_soon: !current }).eq('id', id)
    loadData()
  }

  async function updatePlantImage(id, file) {
    if (!file) return
    const url = await uploadImage(file)
    if (url) {
      await supabase.from('plants').update({ image_url: url }).eq('id', id)
      loadData()
    }
  }

  async function updatePlantExtraImage(id, field, file) {
    if (!file) return
    const url = await uploadImage(file)
    if (url) {
      await supabase.from('plants').update({ [field]: url }).eq('id', id)
      loadData()
    }
  }

  // Intercambia la foto elegida con la Foto 1 (portada de galería, catálogo, etiquetas y fotos compartidas)
  async function swapPlantCover(id, field) {
    const plant = plants.find(x => x.id === id)
    if (!plant || !plant[field]) return
    const { error } = await supabase.from('plants').update({ image_url: plant[field], [field]: plant.image_url || null }).eq('id', id)
    if (error) { alert('No se pudo cambiar la portada: ' + error.message); return }
    setPhotoModalIndex(0)
    loadData()
  }

  async function updatePlantVideo(id, file) {
    if (!file) return
    const url = typeof file === 'string' ? file : await uploadImage(file, 'plant-photos')
    if (url) {
      await supabase.from('plants').update({ video_url: url }).eq('id', id)
      loadData()
    }
  }

  async function updatePlantDescription(id, description) {
    await supabase.from('plants').update({ description }).eq('id', id)
    loadData()
  }

  async function toggleFlag(id, current) {
    await supabase.from('plants').update({ flagged: !current, flag_comment: !current ? '' : null }).eq('id', id)
    loadData()
  }

  async function updateFlagComment(id, comment) {
    await supabase.from('plants').update({ flag_comment: comment }).eq('id', id)
    loadData()
  }

  async function repairPendingPlantLinks() {
    // Antes solo agarraba compras con categoría asignada; esto dejaba afuera líneas viejas
    // (ej. de "Escanear factura") que quedaron sin categoría Y sin planta creada.
    // También cuenta las líneas cuyo plant_id apunta a una planta que ya no existe (borrada), no solo las que quedaron en blanco.
    const existe = id => plants.some(p => p.id === id) || trashedPlants.some(p => p.id === id)
    const pendientes = compras.filter(c => c.plant_name && (!c.plant_id || !existe(c.plant_id)))
    if (pendientes.length === 0) { alert('No hay compras pendientes por vincular. Todo está en orden.'); return }
    if (!confirm(`Se encontraron ${pendientes.length} línea(s) de compra sin planta creada (nunca llegaron a "Recibido"). Se creará una planta para cada una (con stock 0) y quedará enlazada. ¿Continuar?`)) return
    let fixed = 0
    const recreadas = new Map() // misma planta borrada con varias líneas de compra -> se recrea una sola vez
    for (const c of pendientes) {
      if (c.plant_id && recreadas.has(c.plant_id)) {
        await supabase.from('compras').update({ plant_id: recreadas.get(c.plant_id) }).eq('id', c.id)
        continue
      }
      const { data: newPlant, error } = await supabase.from('plants').insert({
        name: c.plant_name,
        category_id: c.new_plant_category || null,
        price: c.sale_price || 0,
        stock: 0,
        image_url: c.image_url || null,
        active: false,
        flagged: !c.new_plant_category,
      }).select().single()
      if (!error && newPlant) {
        await supabase.from('compras').update({ plant_id: newPlant.id }).eq('id', c.id)
        if (c.plant_id) recreadas.set(c.plant_id, newPlant.id)
        fixed++
      }
    }
    await loadData()
    alert(`Listo, se crearon y enlazaron ${fixed} planta(s). Ya deberían aparecer en Galería (con stock 0) y ser encontrables por sus filtros de compra. Las que quedaron sin categoría están marcadas "🚩 Para revisar".`)
  }

  async function createCategoryAndAssign(plantId, name, emoji) {
    if (!name.trim()) { alert('Ponle un nombre a la categoría'); return }
    const { data, error } = await supabase.from('categories').insert({ name: name.trim(), emoji: emoji || '🌿' }).select().single()
    if (error) { alert('Error al crear la categoría: ' + error.message); return }
    await supabase.from('plants').update({ category_id: data.id }).eq('id', plantId)
    setShowInlineNewCategory(false)
    setInlineNewCategoryName('')
    setInlineNewCategoryEmoji('🌿')
    loadData()
  }

  // Crea una categoría desde el formulario de Intercambios y la deja elegida en esa fila
  async function crearCategoriaParaIntercambio(lado, idx) {
    const nombre = (prompt('Nombre de la nueva categoría:') || '').trim()
    if (!nombre) return
    const elegir = id => setIntForm(f => ({ ...f, [lado]: f[lado].map((x, j) => (j === idx ? { ...x, category_id: String(id) } : x)) }))
    const existente = categories.find(c => normalizarBusqueda(c.name) === normalizarBusqueda(nombre))
    if (existente) { elegir(existente.id); alert(`Ya existía la categoría "${existente.name}"; la dejé elegida.`); return }
    const { data, error } = await supabase.from('categories').insert({ name: nombre, emoji: '🌿' }).select().single()
    if (error || !data) { alert('Error al crear la categoría: ' + (error ? error.message : '')); return }
    setCategories(prev => [...prev, data].sort((a, b) => String(a.name).localeCompare(String(b.name))))
    elegir(data.id)
  }

  // ---------- Papelera de plantas ----------
  // "Borrar" ya no elimina nada: pregunta primero y manda la planta a la Papelera (columna deleted_at).
  // Sus compras, ventas y notas se conservan. Desde la Papelera se puede restaurar o borrar definitivamente.
  function deletePlant(id, onSuccess) {
    const plant = plants.find(x => x.id === id)
    if (!plant) return
    setConfirmTrash({ mode: 'trash', plant, onSuccess })
  }

  async function trashPlantNow(plant, onSuccess) {
    const { error } = await supabase.from('plants').update({
      deleted_at: new Date().toISOString(),
      marcado_cliente: false, // desaparece de la tienda del cliente al instante
      shared_visible: false,  // y del link compartido
    }).eq('id', plant.id)
    if (error) { alert(errorPapelera(error, 'mover la planta a la papelera')); return }
    await loadData()
    if (onSuccess) onSuccess()
  }

  async function restorePlant(id) {
    const { error } = await supabase.from('plants').update({ deleted_at: null }).eq('id', id)
    if (error) { alert(errorPapelera(error, 'restaurar la planta')); return }
    await loadData()
  }

  async function purgePlantNow(plant) {
    const { error } = await supabase.from('plants').delete().eq('id', plant.id)
    if (error) {
      if (error.code === '23503') {
        alert('Esta planta no se puede borrar definitivamente porque todavía tiene historial relacionado (compras, ventas, notas, floraciones, etc.). Déjala en la papelera.')
      } else {
        alert('Error al borrar la planta: ' + error.message)
      }
      return
    }
    await loadData()
  }

  // ---------- Notas libres por planta ----------
  function openNewPlantNote(plantId) {
    setCurrentNotePlantId(plantId)
    setEditingPlantNoteId(null)
    setPlantNoteBlocks([])
    setPlantNoteCurrentText('')
    setPlantNoteEditIndex(null)
    setPlantNoteModalOpen(true)
  }

  function openEditPlantNote(note) {
    setCurrentNotePlantId(note.plant_id)
    setEditingPlantNoteId(note.id)
    setPlantNoteBlocks(note.content_blocks || [])
    setPlantNoteCurrentText('')
    setPlantNoteEditIndex(null)
    setPlantNoteModalOpen(true)
  }

  function commitPlantNoteText() {
    if (!plantNoteCurrentText.trim()) return
    setPlantNoteBlocks(prev => [...prev, { type: 'text', content: plantNoteCurrentText.trim(), at: new Date().toISOString() }])
    setPlantNoteCurrentText('')
  }
  function startEditPlantNoteBlock(i) {
    setPlantNoteEditIndex(i)
    setPlantNoteEditText(plantNoteBlocks[i].content)
  }
  function cancelEditPlantNoteBlock() {
    setPlantNoteEditIndex(null)
    setPlantNoteEditText('')
  }
  function saveEditPlantNoteBlock() {
    setPlantNoteBlocks(prev => prev.map((b, i) => (i === plantNoteEditIndex ? { ...b, content: plantNoteEditText, editedAt: new Date().toISOString() } : b)))
    cancelEditPlantNoteBlock()
  }
  function deletePlantNoteBlock(i) {
    if (!confirm('¿Borrar esta entrada de la nota?')) return
    setPlantNoteBlocks(prev => prev.filter((_, idx) => idx !== i))
    if (plantNoteEditIndex === i) cancelEditPlantNoteBlock()
  }

  function insertPhotoBlockToPlantNote(files) {
    const list = files instanceof FileList || Array.isArray(files) ? Array.from(files) : (files ? [files] : [])
    if (list.length === 0) return
    setPlantNoteBlocks(prev => {
      const next = [...prev]
      if (plantNoteCurrentText.trim()) next.push({ type: 'text', content: plantNoteCurrentText.trim(), at: new Date().toISOString() })
      list.forEach(file => next.push({ type: 'photo', file, at: new Date().toISOString() }))
      return next
    })
    setPlantNoteCurrentText('')
  }

  function insertVideoBlockToPlantNote(file) {
    if (!file) return
    setPlantNoteBlocks(prev => {
      const next = [...prev]
      if (plantNoteCurrentText.trim()) next.push({ type: 'text', content: plantNoteCurrentText.trim(), at: new Date().toISOString() })
      next.push(bloqueVideo(file))
      return next
    })
    setPlantNoteCurrentText('')
  }

  function removeLastPlantNoteBlock() {
    setPlantNoteBlocks(prev => prev.slice(0, -1))
  }

  function togglePlantNoteDictation() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('El dictado por este botón no está disponible en este navegador (funciona en Chrome para Android). En iPhone, usa el micrófono del teclado para dictar directo en el cuadro de texto.')
      return
    }
    if (isDictatingPlantNote) {
      plantNoteWantDictationRef.current = false
      plantNoteRecognitionRef.current?.stop()
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'es-ES'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = event => {
      let finalText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalText += event.results[i][0].transcript
      }
      if (finalText.trim()) {
        setPlantNoteCurrentText(prev => (prev.trim() ? prev.trim() + ' ' : '') + finalText.trim())
      }
    }
    recognition.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') plantNoteWantDictationRef.current = false }
    // El navegador corta el dictado tras unos segundos de silencio; si la persona no lo detuvo
    // a propósito (con el botón ⏹️), lo volvemos a iniciar para que sienta que "no dejó de escuchar".
    recognition.onend = () => {
      if (plantNoteWantDictationRef.current) { try { recognition.start(); return } catch { /* seguir y apagar */ } }
      setIsDictatingPlantNote(false)
    }
    plantNoteWantDictationRef.current = true
    recognition.start()
    plantNoteRecognitionRef.current = recognition
    setIsDictatingPlantNote(true)
  }

  async function savePlantNote() {
    if (!currentNotePlantId) return
    const blocks = [...plantNoteBlocks]
    if (plantNoteCurrentText.trim()) blocks.push({ type: 'text', content: plantNoteCurrentText.trim(), at: new Date().toISOString() })
    if (blocks.length === 0) return
    setSavingPlantNote(true)

    if (!isOnline()) {
      await addToQueue('plant_note', { plantId: currentNotePlantId, editingNoteId: editingPlantNoteId, blocks })
      setPlantNoteBlocks([])
      setPlantNoteCurrentText('')
      setEditingPlantNoteId(null)
      setSavingPlantNote(false)
      setPlantNoteModalOpen(false)
      setPendingCount(await queueLength())
      alert('Sin conexión: la nota se guardó en el celular y se subirá sola cuando vuelva la señal.')
      return
    }

    const finalBlocks = []
    for (const b of blocks) {
      if (b.type === 'text') {
        finalBlocks.push(b)
      } else if (b.url) {
        finalBlocks.push(b)
      } else {
        const url = await uploadImage(b.file, 'category-notes')
        if (url) { const { file, ...rest } = b; finalBlocks.push({ ...rest, url }) }
      }
    }
    const { error } = editingPlantNoteId
      ? await supabase.from('plant_notes').update({ content_blocks: finalBlocks }).eq('id', editingPlantNoteId)
      : await supabase.from('plant_notes').insert({ plant_id: currentNotePlantId, content_blocks: finalBlocks })
    if (error) { alert('Error al guardar la nota: ' + error.message); setSavingPlantNote(false); return }
    setPlantNoteBlocks([])
    setPlantNoteCurrentText('')
    setEditingPlantNoteId(null)
    setSavingPlantNote(false)
    setPlantNoteModalOpen(false)
    loadData()
  }

  async function deletePlantNote(id) {
    if (!confirm('¿Borrar esta nota permanentemente?')) return
    await supabase.from('plant_notes').delete().eq('id', id)
    loadData()
  }

  // ---------- Historial: floraciones por planta ----------
  async function addFloracion(plantId, fecha) {
    const { error } = await supabase.from('floraciones').insert({ plant_id: plantId, fecha })
    if (error) { alert('Error al registrar la floración: ' + error.message); return }
    setShowCustomFloracionDate(false)
    setCustomFloracionDate('')
    loadData()
  }

  async function deleteFloracion(id) {
    if (!confirm('¿Borrar este registro de floración?')) return
    await supabase.from('floraciones').delete().eq('id', id)
    loadData()
  }

  // ---------- Historial: hijos (propágulos) por planta ----------
  function hijosEnDesarrollo(plantId) {
    return pups
      .filter(x => x.plant_id === plantId)
      .reduce((sum, x) => x.tipo === 'movido' ? sum - x.cantidad : sum + x.cantidad, 0)
  }

  async function addPupRegistro(plantId, fecha, cantidad) {
    const cant = Number(cantidad)
    if (!cant || cant <= 0) { alert('Ingresa una cantidad válida'); return }
    const { error } = await supabase.from('plant_pups').insert({ plant_id: plantId, fecha, cantidad: cant, tipo: 'registro' })
    if (error) { alert('Error al registrar los hijos: ' + error.message); return }
    setShowCustomPupDate(false)
    setCustomPupDate('')
    setNewPupCantidad('')
    loadData()
  }

  // ---------- Separar un "mix" en variedades ----------
  // Crea (o suma a) una planta por cada variedad, descuenta del mix y reparte el costo de la compra
  // por unidad: las unidades que salen del mix se llevan su costo (y su parte del envío, porque las filas
  // nuevas quedan en la misma compra). Las plantas nuevas quedan ocultas hasta que les pongas foto.
  async function splitMix(mix, rows) {
    if (splittingMix) return
    const items = rows
      .map(r => ({ name: String(r.name || '').trim(), qty: Math.floor(Number(r.qty) || 0) }))
      .filter(r => r.name || r.qty)
    if (items.length === 0) { alert('Escribe al menos una variedad con su cantidad.'); return }
    if (items.some(r => !r.name || r.qty <= 0)) { alert('Cada variedad necesita un nombre y una cantidad mayor a 0.'); return }
    const keys = items.map(r => r.name.toLowerCase())
    if (new Set(keys).size !== keys.length) { alert('Hay nombres repetidos en la lista. Junta esas cantidades en una sola fila.'); return }
    if (keys.includes(String(mix.name).trim().toLowerCase())) { alert('Una variedad no puede llamarse igual que el mix. Cámbiale el nombre.'); return }
    const total = items.reduce((sum, r) => sum + r.qty, 0)
    const stockMix = Number(mix.stock) || 0
    if (total > stockMix) { alert(`Sumas ${total}, pero el mix solo tiene ${stockMix} en stock.`); return }
    const existentes = items.map(r => plants.find(p => p.id !== mix.id && String(p.name).trim().toLowerCase() === r.name.toLowerCase()))
    const nuevas = existentes.filter(x => !x).length
    const resumen = items.map((r, i) => `• ${r.name}: ${r.qty}${existentes[i] ? ' (se suma a la planta que ya existe)' : ' (planta nueva)'}`).join('\n')
    if (!confirm(`Separar ${total} de "${mix.name}":\n${resumen}\n\nEn el mix quedan ${stockMix - total}.`)) return

    setSplittingMix(true)
    try {
      // Compras ya recibidas del mix, de la más antigua a la más nueva: de ahí salen las unidades y su costo.
      const fuentes = compras
        .filter(c => c.plant_id === mix.id && recibidoDe(c) && Number(c.quantity) > 0)
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .map(c => ({ c, restante: Number(c.quantity) }))
      const salen = new Map() // id de compra -> unidades que salen del mix

      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        let planta = existentes[i]
        if (planta) {
          const { error } = await supabase.from('plants').update({ stock: (Number(planta.stock) || 0) + it.qty }).eq('id', planta.id)
          if (error) throw new Error(`No se pudo sumar stock a "${planta.name}": ${error.message}`)
        } else {
          const { data, error } = await supabase.from('plants').insert({
            name: it.name,
            category_id: mix.category_id || null,
            price: mix.price || 0,
            stock: it.qty,
            image_url: null,
            active: false,
            flagged: !mix.category_id,
          }).select().single()
          if (error || !data) throw new Error(`No se pudo crear "${it.name}": ${error ? error.message : 'sin respuesta'}`)
          planta = data
        }
        let faltan = it.qty
        for (const f of fuentes) {
          if (faltan <= 0) break
          if (f.restante <= 0) continue
          const take = Math.min(faltan, f.restante)
          const unit = Number(f.c.unit_cost) || 0
          const cantOriginal = Number(f.c.quantity) || 1
          const { id: _id, numero: _numero, plant_id: _pid, plant_name: _pn, quantity: _q, total: _t, image_url: _img, new_plant_category: _npc, ...resto } = f.c
          const fila = { ...resto, plant_id: planta.id, plant_name: planta.name, quantity: take, total: take * unit, image_url: null }
          if (resto.anticipo != null) fila.anticipo = Number(resto.anticipo) * take / cantOriginal // el abono se reparte igual
          const { error } = await supabase.from('compras').insert(fila)
          if (error) throw new Error(`No se pudo repartir el costo de "${it.name}": ${error.message}`)
          f.restante -= take
          faltan -= take
          salen.set(f.c.id, (salen.get(f.c.id) || 0) + take)
        }
      }

      // Las compras originales del mix bajan (o se borran si quedaron en 0)
      for (const f of fuentes) {
        const sale = salen.get(f.c.id) || 0
        if (sale <= 0) continue
        const cantOriginal = Number(f.c.quantity) || 0
        const nueva = cantOriginal - sale
        if (nueva > 0) {
          const patch = { quantity: nueva, total: nueva * (Number(f.c.unit_cost) || 0) }
          if (f.c.anticipo != null) patch.anticipo = Number(f.c.anticipo) * nueva / cantOriginal
          await supabase.from('compras').update(patch).eq('id', f.c.id)
        } else {
          await supabase.from('compras').delete().eq('id', f.c.id)
        }
      }

      const nuevoStock = stockMix - total
      const patchMix = { stock: nuevoStock }
      if (mix.stock_disponible != null) patchMix.stock_disponible = Math.min(Number(mix.stock_disponible) || 0, nuevoStock)
      const { error: eMix } = await supabase.from('plants').update(patchMix).eq('id', mix.id)
      if (eMix) throw new Error('No se pudo descontar el stock del mix: ' + eMix.message)

      setMixRows([{ name: '', qty: '' }, { name: '', qty: '' }])
      alert(`Listo: se separaron ${total} de "${mix.name}".` + (nuevas ? ` Las ${nuevas} planta(s) nueva(s) quedaron ocultas hasta que les pongas foto y las actives.` : ''))
    } catch (err) {
      alert('Algo falló al separar el mix: ' + (err instanceof Error ? err.message : String(err)) + '\n\nRevisa la Galería y las compras por si quedó algo a medias.')
    } finally {
      setSplittingMix(false)
      loadData()
    }
  }

  async function moverPupsAStock(plant, cantidad) {
    const cant = Number(cantidad)
    const disponibles = hijosEnDesarrollo(plant.id)
    if (!cant || cant <= 0) { alert('Ingresa una cantidad válida'); return }
    if (cant > disponibles) { alert(`Solo tienes ${disponibles} hijo(s) en desarrollo`); return }
    const fecha = localDateISO()
    const { error } = await supabase.from('plant_pups').insert({ plant_id: plant.id, fecha, cantidad: cant, tipo: 'movido' })
    if (error) { alert('Error al pasar a stock: ' + error.message); return }
    const patchStock = { stock: (Number(plant.stock) || 0) + cant }
    if (plant.stock_disponible != null) patchStock.stock_disponible = (Number(plant.stock_disponible) || 0) + cant
    await supabase.from('plants').update(patchStock).eq('id', plant.id)
    syncInvStock(plant.id, patchStock.stock, patchStock.stock_disponible)
    setShowMoverPupsForm(false)
    setMoverPupsCantidad('')
    loadData()
  }

  // ---------- Sembré hoy / Se perdió: descuentan del stock y quedan en un historial ----------
  // Refresca el borrador del panel "Compra e inventario" para que no quede mostrando el stock viejo
  // (si no, al tocar Guardar ahí se volvería a escribir el número anterior).
  function syncInvStock(plantId, stock, stockDisponible) {
    const fix = d => (d && d.plantId === plantId)
      ? { ...d, stock: String(stock), ...(stockDisponible != null ? { stockDisponible: String(stockDisponible) } : {}) }
      : d
    setPlantInvDraft(fix)
    setPlantInvBase(fix)
  }

  async function addStockLog(plant, tipo, cantidad, motivo) {
    const cant = Math.floor(Number(cantidad))
    const stockActual = Number(plant.stock) || 0
    if (!cant || cant <= 0) { alert('Ingresa una cantidad válida'); return }
    if (cant > stockActual) { alert(`Solo tienes ${stockActual} en stock`); return }
    if (tipo === 'perdido' && !String(motivo || '').trim()) { alert('Escribe por qué se perdió (ej. se pudrió, helada, plaga)'); return }
    const nuevoStock = stockActual - cant
    const patchStock = { stock: nuevoStock }
    if (plant.stock_disponible != null) patchStock.stock_disponible = Math.min(Number(plant.stock_disponible) || 0, nuevoStock)
    const { error } = await supabase.from('plant_stock_log').insert({ plant_id: plant.id, fecha: localDateISO(), tipo, cantidad: cant, motivo: tipo === 'perdido' ? String(motivo).trim() : null })
    if (error) { alert('Error al guardar el registro: ' + error.message); return }
    const { error: eStock } = await supabase.from('plants').update(patchStock).eq('id', plant.id)
    if (eStock) { alert('Se guardó el registro pero no se pudo descontar el stock: ' + eStock.message) }
    else {
      syncInvStock(plant.id, nuevoStock, patchStock.stock_disponible)
      await anotarUltimoMovimiento(plant.id, tipo === 'sembrado' ? 'Sembré hoy' : `Se perdió: ${String(motivo).trim()}`)
    }
    setStockLogCantidad('')
    setStockLogMotivo('')
    setStockLogShowPerdida(false)
    loadData()
  }

  async function editarMotivoMovimiento(m) {
    const t = prompt('Motivo de este cambio de stock (ej. vinieron 51 en vez de 50):', m.motivo || '')
    if (t === null) return
    const { error } = await supabase.from('plant_stock_history').update({ motivo: t.trim() || null }).eq('id', m.id)
    if (error) { alert('No se pudo guardar el motivo: ' + error.message + '\n\n¿Ya corriste plant_stock_history_motivo.sql en Supabase?'); return }
    abrirHistorialStock(m.plant_id)
  }

  // Si cambias la cantidad de una compra YA recibida, el stock de la planta sube o baja la diferencia (y queda el motivo)
  async function ajustarStockPorCantidadCompra(compra, cantidadNueva) {
    if (!compra || !compra.plant_id || !recibidoDe(compra)) return
    const diff = (Number(cantidadNueva) || 0) - (Number(compra.quantity) || 0)
    if (!diff) return
    const plant = plants.find(p => p.id === compra.plant_id)
    if (!plant) return
    const nuevo = Math.max(0, (Number(plant.stock) || 0) + diff)
    const upd = { stock: nuevo }
    if (diff < 0 && plant.stock_disponible != null) upd.stock_disponible = Math.min(Number(plant.stock_disponible) || 0, nuevo)
    const { error } = await supabase.from('plants').update(upd).eq('id', plant.id)
    if (error) { alert('Se guardó la cantidad de la compra, pero no se pudo ajustar el stock: ' + error.message); return }
    const motivo = prompt(`Cambiaste la compra de "${plant.name}" de ${compra.quantity} a ${cantidadNueva} unidades, y el stock ${diff > 0 ? 'sube' : 'baja'} ${Math.abs(diff)}.\n¿Motivo? (opcional, ej. vinieron 51 en vez de 50)`)
    await anotarUltimoMovimiento(plant.id, (motivo && motivo.trim()) || `Cantidad de la compra cambiada de ${compra.quantity} a ${cantidadNueva}`)
  }

  async function abrirHistorialStock(plantId) {
    setStockHist({ plantId, rows: null, error: null })
    const { data, error } = await supabase.from('plant_stock_history').select('*').eq('plant_id', plantId).order('created_at', { ascending: false }).limit(100)
    setStockHist({ plantId, rows: data || [], error: error ? error.message : null })
  }

  // Intenta explicar de dónde vino un cambio de stock, cruzándolo con compras, ventas, siembras y pedidos
  function causaMovimiento(mov) {
    const cerca = (a, b) => a && b && Math.abs(new Date(a) - new Date(b)) < 120000
    const d = Number(mov.delta) || 0
    const plantId = mov.plant_id
    if (Number(mov.stock_antes) === 0 && d > 0 && !compras.some(c => c.plant_id === plantId && cerca(c.fecha_recibido, mov.created_at))) {
      const rec = stockHist && stockHist.rows && stockHist.rows.length > 0 ? stockHist.rows[stockHist.rows.length - 1] : null
      if (rec && rec.id === mov.id) return '🆕 Stock inicial de la planta'
    }
    const c = compras.find(x => x.plant_id === plantId && d > 0 && Number(x.quantity) === d && cerca(x.fecha_recibido, mov.created_at))
    if (c) { const lc = lotes.find(l => l.id === c.lote_id); return `📦 Compra${lc ? ` #${lc.numero}` : ''} recibida` }
    const dec = decrementos.find(x => x.plant_id === plantId && d < 0 && Number(x.quantity) === -d && cerca(x.created_at, mov.created_at))
    if (dec) return `🧾 ${dec.motivo || 'Venta/decremento'}`
    const sl = stockLog.find(x => x.plant_id === plantId && d < 0 && Number(x.cantidad) === -d && cerca(x.created_at, mov.created_at))
    if (sl) return sl.tipo === 'sembrado' ? '🌱 Sembré hoy' : `💀 Se perdió${sl.motivo ? ` (${sl.motivo})` : ''}`
    const pu = pups.find(x => x.plant_id === plantId && x.tipo === 'movido' && d > 0 && Number(x.cantidad) === d && cerca(x.created_at, mov.created_at))
    if (pu) return '➡️ Hijos pasados a stock'
    const o = orders.find(x => d < 0 && cerca(x.created_at, mov.created_at) && (x.order_items || []).some(it => it.plant_id === plantId && Number(it.quantity) === -d))
    if (o) return '🛒 Pedido de la tienda'
    const cdes = compras.find(x => x.plant_id === plantId && d < 0 && Number(x.quantity) === -d)
    if (cdes) return '❓ Sin origen claro (¿se desmarcó una compra como recibida, o se cambió a mano?)'
    return '❓ Sin origen claro (¿ajuste manual del Stock total, una venta cancelada u otra cosa?)'
  }

  function ignorarRepetida(a, b) {
    const key = [String(a.id), String(b.id)].sort().join('|')
    setDupIgnorados(prev => {
      const next = prev.includes(key) ? prev : [...prev, key]
      try { localStorage.setItem('dup_ignorados', JSON.stringify(next)) } catch (e) { /* sin almacenamiento */ }
      return next
    })
  }

  // Corrige el stock al número que sale del cuadre (compradas + hijos − salidas − sembradas − perdidas)
  async function corregirStockAlCuadre(plant, deberian) {
    const nuevo = Math.max(0, Math.floor(Number(deberian) || 0))
    if (!confirm(`Cambiar el stock de "${plant.name}" de ${Number(plant.stock) || 0} a ${nuevo}?`)) return
    const patch = { stock: nuevo }
    if (plant.stock_disponible != null) patch.stock_disponible = Math.min(Number(plant.stock_disponible) || 0, nuevo)
    const { error } = await supabase.from('plants').update(patch).eq('id', plant.id)
    if (error) { alert('No se pudo corregir el stock: ' + error.message); return }
    syncInvStock(plant.id, nuevo, patch.stock_disponible)
    await anotarUltimoMovimiento(plant.id, 'Corrección al cuadre (compradas − salidas − sembradas − perdidas)')
    loadData()
  }

  // Une una planta repetida (dup) dentro de otra (target): mueve compras, ventas, notas, hijos, floraciones,
  // siembras e intercambios, suma el stock y manda la repetida a la papelera.
  async function unirPlantaRepetida(target, dup) {
    if (mergeBusy || !target || !dup || target.id === dup.id) return
    const mismoNombre = (c) => !c.plant_id && c.plant_name && c.plant_name.trim().toLowerCase() === String(dup.name).trim().toLowerCase()
    const nCompras = compras.filter(c => c.plant_id === dup.id || mismoNombre(c)).length
    const nVentas = decrementos.filter(d => d.plant_id === dup.id).length + orders.reduce((sum, o) => sum + (o.order_items || []).filter(it => it.plant_id === dup.id).length, 0)
    const nOtros = plantNotes.filter(x => x.plant_id === dup.id).length + pups.filter(x => x.plant_id === dup.id).length + floraciones.filter(x => x.plant_id === dup.id).length + stockLog.filter(x => x.plant_id === dup.id).length
    const stockSuma = (Number(target.stock) || 0) + (Number(dup.stock) || 0)
    const msg = `Unir "${dup.name}" dentro de "${target.name}"?\n\n` +
      `• Compras que pasan: ${nCompras}\n• Ventas que pasan: ${nVentas}\n• Notas, hijos, floraciones y siembras que pasan: ${nOtros}\n` +
      `• Stock: ${Number(target.stock) || 0} + ${Number(dup.stock) || 0} = ${stockSuma}\n\n` +
      `"${dup.name}" se manda a la papelera. Después puedes ajustar el stock con el botón del cuadre.`
    if (!confirm(msg)) return
    setMergeBusy(true)
    try {
      const paso = async (nombre, promesa) => { const { error } = await promesa; if (error) throw new Error(`${nombre}: ${error.message}`) }
      await paso('compras', supabase.from('compras').update({ plant_id: target.id, plant_name: target.name }).eq('plant_id', dup.id))
      await paso('compras sin vincular', supabase.from('compras').update({ plant_id: target.id, plant_name: target.name }).is('plant_id', null).eq('plant_name', dup.name))
      await paso('ventas manuales', supabase.from('decrementos').update({ plant_id: target.id, plant_name: target.name }).eq('plant_id', dup.id))
      await paso('pedidos de la tienda', supabase.from('order_items').update({ plant_id: target.id }).eq('plant_id', dup.id))
      await paso('notas', supabase.from('plant_notes').update({ plant_id: target.id }).eq('plant_id', dup.id))
      await paso('hijos', supabase.from('plant_pups').update({ plant_id: target.id }).eq('plant_id', dup.id))
      await paso('floraciones', supabase.from('floraciones').update({ plant_id: target.id }).eq('plant_id', dup.id))
      await paso('siembras y pérdidas', supabase.from('plant_stock_log').update({ plant_id: target.id }).eq('plant_id', dup.id))
      await paso('intercambios', supabase.from('intercambio_items').update({ plant_id: String(target.id), plant_name: target.name }).eq('plant_id', String(dup.id)))
      const patchT = { stock: stockSuma }
      if (target.stock_disponible != null || dup.stock_disponible != null) {
        patchT.stock_disponible = (Number(target.stock_disponible ?? target.stock) || 0) + (Number(dup.stock_disponible ?? dup.stock) || 0)
      }
      await paso('stock de la planta', supabase.from('plants').update(patchT).eq('id', target.id))
      const patchD = { stock: 0, deleted_at: new Date().toISOString() }
      if (dup.stock_disponible != null) patchD.stock_disponible = 0
      await paso('papelera', supabase.from('plants').update(patchD).eq('id', dup.id))
      await anotarUltimoMovimiento(target.id, `Unión con «${dup.name}»: se sumó su stock`)
      await anotarUltimoMovimiento(dup.id, `Unida a «${target.name}»`)
      syncInvStock(target.id, patchT.stock, patchT.stock_disponible)
      alert(`Listo: "${dup.name}" quedó unida a "${target.name}".`)
    } catch (err) {
      alert('Algo falló al unir las plantas: ' + (err instanceof Error ? err.message : String(err)) + '\n\nRevisa las compras y ventas de las dos plantas por si quedó algo a medias.')
    } finally {
      setMergeBusy(false)
      loadData()
    }
  }

  async function deleteStockLog(entry) {
    const plant = plants.find(p => p.id === entry.plant_id)
    const devolver = plant && confirm(`¿Borrar este registro y devolver ${entry.cantidad} al stock?\n\nAceptar = borra y devuelve al stock\nCancelar = no hace nada`)
    if (!devolver) return
    await supabase.from('plant_stock_log').delete().eq('id', entry.id)
    const stockNuevo = (Number(plant.stock) || 0) + Number(entry.cantidad)
    await supabase.from('plants').update({ stock: stockNuevo }).eq('id', plant.id)
    syncInvStock(plant.id, stockNuevo, null)
    loadData()
  }

  async function deletePup(id) {
    if (!confirm('¿Borrar este registro?')) return
    await supabase.from('plant_pups').delete().eq('id', id)
    loadData()
  }

  // ---------- Ingreso de Semillas (lotes independientes, con o sin planta identificada) ----------
  function openSbNote(batch) {
    setCurrentNoteSeedBatchId(batch.id)
    setSbNoteBlocks(batch.content_blocks || [])
    setSbNoteCurrentText('')
    setSbNoteEditIndex(null)
    setSbNoteModalOpen(true)
  }

  function commitSbNoteText() {
    if (!sbNoteCurrentText.trim()) return
    setSbNoteBlocks(prev => [...prev, { type: 'text', content: sbNoteCurrentText.trim(), at: new Date().toISOString() }])
    setSbNoteCurrentText('')
  }
  function startEditSbNoteBlock(i) {
    setSbNoteEditIndex(i)
    setSbNoteEditText(sbNoteBlocks[i].content)
  }
  function cancelEditSbNoteBlock() {
    setSbNoteEditIndex(null)
    setSbNoteEditText('')
  }
  function saveEditSbNoteBlock() {
    setSbNoteBlocks(prev => prev.map((b, i) => (i === sbNoteEditIndex ? { ...b, content: sbNoteEditText, editedAt: new Date().toISOString() } : b)))
    cancelEditSbNoteBlock()
  }
  function deleteSbNoteBlock(i) {
    if (!confirm('¿Borrar esta entrada de la nota?')) return
    setSbNoteBlocks(prev => prev.filter((_, idx) => idx !== i))
    if (sbNoteEditIndex === i) cancelEditSbNoteBlock()
  }

  function insertPhotoBlockToSbNote(file) {
    if (!file) return
    setSbNoteBlocks(prev => {
      const next = [...prev]
      if (sbNoteCurrentText.trim()) next.push({ type: 'text', content: sbNoteCurrentText.trim(), at: new Date().toISOString() })
      next.push({ type: 'photo', file, at: new Date().toISOString() })
      return next
    })
    setSbNoteCurrentText('')
  }

  function insertVideoBlockToSbNote(file) {
    if (!file) return
    setSbNoteBlocks(prev => {
      const next = [...prev]
      if (sbNoteCurrentText.trim()) next.push({ type: 'text', content: sbNoteCurrentText.trim(), at: new Date().toISOString() })
      next.push(bloqueVideo(file))
      return next
    })
    setSbNoteCurrentText('')
  }

  function removeLastSbNoteBlock() {
    setSbNoteBlocks(prev => prev.slice(0, -1))
  }

  async function saveSbNote() {
    if (!currentNoteSeedBatchId) return
    const blocks = [...sbNoteBlocks]
    if (sbNoteCurrentText.trim()) blocks.push({ type: 'text', content: sbNoteCurrentText.trim(), at: new Date().toISOString() })
    setSavingSbNote(true)
    const finalBlocks = []
    for (const b of blocks) {
      if (b.type === 'text') {
        finalBlocks.push(b)
      } else if (b.url) {
        finalBlocks.push(b)
      } else {
        const url = await uploadImage(b.file, 'category-notes')
        if (url) { const { file, ...rest } = b; finalBlocks.push({ ...rest, url }) }
      }
    }
    const { error } = await supabase.from('seed_batches').update({ content_blocks: finalBlocks }).eq('id', currentNoteSeedBatchId)
    if (error) { alert('Error al guardar la nota: ' + error.message); setSavingSbNote(false); return }
    setSbNoteBlocks([])
    setSbNoteCurrentText('')
    setSavingSbNote(false)
    setSbNoteModalOpen(false)
    loadData()
  }

  function resetSbForm() {
    setSbForm({ origen: 'cosecha', plant_id: '', category_id: '', nombre: '', es_noid: false, proveedor: '', cantidad_semillas: '', fecha: '', price: '' })
    setSbFormFile(null)
  }

  // Foto del lote de semillas: se guarda como bloque de foto en las notas del lote (sin columnas nuevas);
  // la primera foto es la que se ve en Galería y Tabla.
  async function addSeedBatchPhoto(batch, file, comoPrincipal = true) {
    if (!file) return
    const url = await uploadImage(file, 'category-notes')
    if (!url) return
    const actuales = Array.isArray(batch.content_blocks) ? batch.content_blocks : []
    const nuevo = { type: 'photo', url, at: new Date().toISOString() }
    const bloques = comoPrincipal ? [nuevo, ...actuales] : [...actuales, nuevo]
    const { error } = await supabase.from('seed_batches').update({ content_blocks: bloques }).eq('id', batch.id)
    if (error) { alert('No se pudo guardar la foto: ' + error.message); return }
    loadData()
  }

  async function saveReplanteo() {
    const f = replanteoForm
    if (!f) return
    const sb = seedBatches.find(b => b.id === f.batchId)
    if (!sb) return
    if (!f.texto.trim() && !f.file) { alert('Escribe qué está pasando con el replanteo (o agrega una foto)'); return }
    setSavingReplanteo(true)
    const at = new Date((f.fecha || localDateISO()) + 'T12:00:00').toISOString()
    const nuevos = []
    nuevos.push({ type: 'text', kind: 'replanteo', content: `🪴 Replanteo — ${f.texto.trim() || '(sin detalle)'}`, at })
    if (f.file) {
      const url = await uploadImage(f.file, 'category-notes')
      if (url) nuevos.push({ type: 'photo', url, at })
    }
    const bloques = [...(Array.isArray(sb.content_blocks) ? sb.content_blocks : []), ...nuevos]
    const patch = { content_blocks: bloques }
    if (sb.estado === 'semillas' || sb.estado === 'sembrado') patch.estado = 'en_crecimiento'
    const { error } = await supabase.from('seed_batches').update(patch).eq('id', sb.id)
    setSavingReplanteo(false)
    if (error) { alert('No se pudo guardar el replanteo: ' + error.message); return }
    setReplanteoForm(null)
    loadData()
  }

  function onSbFormPlantChange(plantId) {
    const plant = plants.find(pp => pp.id === plantId)
    // Nombre automático: "Semillas <planta>"; si ya hay lotes de esa planta, se numera (… 2, … 3) para distinguir cada cosecha
    let nombre = null
    if (plant) {
      const base = `Semillas ${plant.name}`
      const baseN = normalizarBusqueda(base)
      const existentes = seedBatches.filter(sb => normalizarBusqueda(seedBatchRawName(sb)).startsWith(baseN)).length
      nombre = existentes === 0 ? base : `${base} ${existentes + 1}`
    }
    setSbForm(f => ({ ...f, plant_id: plantId, nombre: plant ? nombre : (plantId ? f.nombre : ''), category_id: plant ? (plant.category_id || '') : (plantId ? f.category_id : '') }))
  }

  async function saveSeedBatch() {
    const cant = Number(sbForm.cantidad_semillas)
    if (!cant || cant <= 0) { alert('Ingresa la cantidad de semillas'); return }
    if (sbForm.origen === 'cosecha' && !sbForm.plant_id) { alert('Elige de qué planta cosechaste'); return }
    if (!sbForm.es_noid && !sbForm.category_id && sbForm.origen !== 'cosecha') { alert('Elige una categoría o marca como NOID'); return }
    let content_blocks = []
    if (sbFormFile) {
      const url = await uploadImage(sbFormFile, 'category-notes')
      if (url) content_blocks = [{ type: 'photo', url, at: new Date().toISOString() }]
    }
    const { error } = await supabase.from('seed_batches').insert({
      content_blocks,
      origen: sbForm.origen,
      plant_id: sbForm.origen === 'cosecha' ? sbForm.plant_id : null,
      category_id: sbForm.es_noid ? null : (sbForm.category_id || null),
      nombre: sbForm.es_noid ? (sbForm.nombre || 'NOID') : (sbForm.nombre || null),
      es_noid: sbForm.es_noid,
      proveedor: sbForm.origen === 'compra' ? (sbForm.proveedor || null) : null,
      cantidad_semillas: cant,
      fecha: sbForm.fecha || localDateISO(),
      price: sbForm.price ? Number(sbForm.price) : null,
      stock: cant,
      estado: 'semillas',
      costo: 0,
      envio1: 0,
      envio2: 0,
      varios: 0,
    })
    if (error) { alert('Error al guardar: ' + error.message); return }
    resetSbForm()
    setSbFormOpen(false)
    loadData()
  }

  async function updateSeedBatchField(id, field, value) {
    await supabase.from('seed_batches').update({ [field]: value }).eq('id', id)
    loadData()
  }

  async function deleteSeedBatch(id) {
    if (!confirm('¿Borrar este lote de semillas y todo su historial?')) return
    await supabase.from('seed_batches').delete().eq('id', id)
    loadData()
  }

  function openConvertSeedBatch(batch) {
    setSbConvertId(batch.id)
    setSbConvertForm({
      nombre: batch.nombre && batch.nombre !== 'NOID' ? batch.nombre : '',
      category_id: batch.category_id || '',
      price: batch.price || '',
      stock: '',
    })
  }

  async function confirmConvertSeedBatch(batch) {
    if (!sbConvertForm.nombre.trim()) { alert('Ponle un nombre a la planta'); return }
    if (!sbConvertForm.category_id) { alert('Elige una categoría'); return }
    const stock = Number(sbConvertForm.stock) || 0
    const { data: newPlant, error } = await supabase.from('plants').insert({
      name: sbConvertForm.nombre.trim(),
      category_id: sbConvertForm.category_id,
      price: sbConvertForm.price ? Number(sbConvertForm.price) : 0,
      stock,
      active: true,
    }).select().single()
    if (error) { alert('Error al crear la planta: ' + error.message); return }
    await supabase.from('seed_batches').update({ estado: 'catalogado', converted_plant_id: newPlant.id }).eq('id', batch.id)
    await traerSeguimientoSemillas(batch, newPlant.id, false)
    // La planta pertenece a la compra de semillas: se registra su compra con el costo del lote repartido entre las plantas.
    const totalSemillas = (Number(batch.costo) || 0) + (Number(batch.envio1) || 0) + (Number(batch.envio2) || 0) + (Number(batch.varios) || 0)
    const cantCompra = Math.max(stock, 1)
    const unitCost = totalSemillas > 0 ? totalSemillas / cantCompra : 0
    const filaCompra = {
      plant_id: newPlant.id,
      plant_name: newPlant.name,
      quantity: cantCompra,
      unit_cost: unitCost,
      sale_price: null,
      image_url: null,
      total: unitCost * cantCompra,
      proveedor: batch.origen === 'compra' ? (batch.proveedor || null) : null,
      status: 'recibido',
      lote_id: null,
    }
    if (batch.fecha) filaCompra.created_at = batch.fecha
    await supabase.from('compras').insert(filaCompra)
    setSbConvertId(null)
    loadData()
    alert(`Listo, "${sbConvertForm.nombre}" ya está catalogada en Galería.`)
  }

  async function addRetroCompra(plant, form) {
    if (!form.quantity) { alert('Completa al menos la cantidad'); return }
    const quantity = Number(form.quantity) || 0
    const unit_cost = Number(form.unit_cost) || 0
    const row = {
      plant_id: plant.id,
      plant_name: plant.name,
      quantity,
      unit_cost,
      sale_price: null,
      image_url: null,
      total: quantity * unit_cost,
      proveedor: form.proveedor || null,
      status: 'recibido',
      lote_id: null,
    }
    if (form.fecha) row.created_at = form.fecha
    const { error } = await supabase.from('compras').insert(row)
    if (error) { alert('Error al agregar el dato de compra: ' + error.message); return }
    setShowRetroCompraForm(false)
    setRetroCompraForm({ proveedor: '', fecha: '', quantity: '', unit_cost: '' })
    loadData()
  }

  // ---------- Categorías ----------
  async function uploadCategoryImage(catId, file) {
    const url = await uploadImage(file)
    if (url) {
      await supabase.from('categories').update({ image_url: url }).eq('id', catId)
      loadData()
    }
  }

  async function updateCategoryEmoji(catId, emoji) {
    await supabase.from('categories').update({ emoji }).eq('id', catId)
    loadData()
  }

  async function updateCategoryName(catId, name) {
    if (!name.trim()) return
    await supabase.from('categories').update({ name }).eq('id', catId)
    loadData()
  }

  async function addCategory(e) {
    e.preventDefault()
    if (!newCatName.trim()) return
    await supabase.from('categories').insert({ name: newCatName, emoji: newCatEmoji, parent_id: newCatParentId || null })
    setNewCatName('')
    setNewCatEmoji('🌿')
    setNewCatParentId('')
    loadData()
  }

  async function updateCategoryParent(id, parentId) {
    await supabase.from('categories').update({ parent_id: parentId || null }).eq('id', id)
    loadData()
  }

  async function deleteCategory(id) {
    const hasChildren = categories.some(c => c.parent_id === id)
    if (hasChildren) { alert('Esta categoría agrupa otras — primero cambiales el "Grupo" a otra cosa (o "Sin agrupar") antes de borrar esta.'); return }
    const plantsUsingIt = plants.filter(p => p.category_id === id).length
    if (plantsUsingIt > 0) { alert(`Hay ${plantsUsingIt} planta(s) con esta categoría — cambiales la categoría antes de borrarla.`); return }
    if (!confirm('¿Borrar esta categoría permanentemente?')) return
    const { error } = await supabase.from('categories').delete().eq('id', id)
    if (error) { alert('Error al borrar la categoría: ' + error.message); return }
    loadData()
  }

  // Categorías que tienen al menos una hija: son "carpetas" agrupadoras y no se le
  // pueden asignar directo a una planta (solo sirven para organizar/filtrar).
  function isParentCategory(categoryId) {
    return categories.some(c => c.parent_id === categoryId)
  }

  // Lista de categorías asignables a una planta (deja afuera las que son solo agrupadoras)
  function assignableCategories() {
    return categories.filter(c => !isParentCategory(c.id))
  }

  // ---------- Etiquetas para imprimir ----------
  function toggleLabelSelect(id) {
    setSelectedLabels(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function openSelector(type) {
    setActiveSelector(type)
    setCatFilterSearch('')
    setProvFilterSearch('')
    setLoteFilterSearch('')
    setVentaLoteFilterSearch('')
  }

  // Selección directa: aplica el filtro al tocar la opción y cierra el selector,
  // sin paso intermedio de "Confirmar selección".
  function selectAndClose(type, value) {
    if (type === 'categoria') setGalleryFilter(value)
    if (type === 'proveedor') setGalleryProveedor(value)
    if (type === 'compra') setGalleryLoteNumero(value)
    if (type === 'ventaLote') setGalleryVentaLoteNumero(value)
    setActiveSelector(null)
  }

  function toggleGalleryMissingFilter(key) {
    setGalleryMissingFilters(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function setGalleryTriState(hasKey, noKey, value) {
    setGalleryMissingFilters(prev => {
      const next = new Set(prev)
      next.delete(hasKey)
      next.delete(noKey)
      if (value === 'has') next.add(hasKey)
      if (value === 'no') next.add(noKey)
      return next
    })
  }

  function getGalleryTriState(hasKey, noKey) {
    if (galleryMissingFilters.has(hasKey)) return 'has'
    if (galleryMissingFilters.has(noKey)) return 'no'
    return 'all'
  }

  // ---------- Fila de íconos de filtro: flechas para deslizarla ----------
  function updateIconEdge() {
    const el = iconRowRef.current
    if (!el) return
    const start = el.scrollLeft <= 2
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
    setIconRowEdge(prev => (prev.start === start && prev.end === end ? prev : { start, end }))
  }
  function scrollIconRow(dir) {
    const el = iconRowRef.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.7), behavior: 'smooth' })
  }

  function closeLabelModal() {
    setLabelQtyModalOpen(false)
    setLabelBulk({ id: null, name: null })
  }

  function selectAllLabels(list) {
    setSelectedLabels(new Set(list.map(p => p.id)))
  }

  function clearLabels() {
    setSelectedLabels(new Set())
  }

  function printLabels() {
    const ids = Array.from(selectedLabels)
    markPlantsAction(ids, 'printed_at')
    addPrintedLabels(ids.map(id => ({ id, qty: Math.max(1, Number(labelQuantities[id]) || 1) })))
    window.print()
  }

  async function downloadFullBackup() {
    if (backupInProgress) return
    setBackupInProgress(true)
    setBackupProgress('Preparando...')
    try {
      const zip = new JSZip()

      // 1) Volcado de todos los datos (tablas) en un solo JSON
      const dataDump = {
        exported_at: new Date().toISOString(),
        categories,
        plants,
        orders,
        compras,
        compra_lotes: lotes,
        venta_lotes: ventaLotes,
        decrementos,
        plant_notes: plantNotes,
        floraciones,
        plant_pups: pups,
        plant_stock_log: stockLog,
        seed_batches: seedBatches,
        seed_batch_events: seedBatchEvents,
      }
      zip.file('datos.json', JSON.stringify(dataDump, null, 2))

      // 2) Reunir todas las fotos/videos referenciados en toda la app
      const mediaJobs = []
      categories.forEach(c => {
        if (c.image_url) mediaJobs.push({ url: c.image_url, path: `categorias/${safeFileName(c.name, c.id)}.${extFromUrl(c.image_url)}` })
      })
      plants.forEach(p => {
        const folder = `plantas/${safeFileName(p.name, p.id)}`
        if (p.image_url) mediaJobs.push({ url: p.image_url, path: `${folder}/foto1.${extFromUrl(p.image_url)}` })
        if (p.extra_image_1) mediaJobs.push({ url: p.extra_image_1, path: `${folder}/foto2.${extFromUrl(p.extra_image_1)}` })
        if (p.extra_image_2) mediaJobs.push({ url: p.extra_image_2, path: `${folder}/foto3.${extFromUrl(p.extra_image_2)}` })
        if (p.extra_image_3) mediaJobs.push({ url: p.extra_image_3, path: `${folder}/foto4.${extFromUrl(p.extra_image_3)}` })
        if (p.video_url) mediaJobs.push({ url: p.video_url, path: `${folder}/video.${extFromUrl(p.video_url)}` })
      })
      plantNotes.forEach(n => {
        const plant = plants.find(p => p.id === n.plant_id)
        const folder = `notas-plantas/${safeFileName(plant?.name, n.plant_id)}`
        ;(n.content_blocks || []).forEach((b, i) => {
          if ((b.type === 'photo' || (b.type === 'video' && !b.link)) && b.url) {
            mediaJobs.push({ url: b.url, path: `${folder}/nota-${n.id}-${i}.${extFromUrl(b.url)}` })
          }
        })
      })
      compras.forEach(c => {
        if (c.image_url) mediaJobs.push({ url: c.image_url, path: `compras/${safeFileName(compraNombre(c), c.id)}.${extFromUrl(c.image_url)}` })
      })
      lotes.forEach(l => {
        ;(l.content_blocks || []).forEach((b, i) => {
          if ((b.type === 'photo' || (b.type === 'video' && !b.link)) && b.url) {
            mediaJobs.push({ url: b.url, path: `notas-compras/lote-${l.numero || l.id}-${i}.${extFromUrl(b.url)}` })
          }
        })
      })
      seedBatchEvents.forEach(x => {
        if (x.photo_url) {
          const batch = seedBatches.find(sb => sb.id === x.seed_batch_id)
          mediaJobs.push({ url: x.photo_url, path: `semillas/${safeFileName(batch?.nombre, x.seed_batch_id)}/registro-${x.id}.${extFromUrl(x.photo_url)}` })
        }
      })
      seedBatches.forEach(batch => {
        ;(batch.content_blocks || []).forEach((b, i) => {
          if ((b.type === 'photo' || (b.type === 'video' && !b.link)) && b.url) {
            mediaJobs.push({ url: b.url, path: `notas-semillas/${safeFileName(batch.nombre, batch.id)}-${i}.${extFromUrl(b.url)}` })
          }
        })
      })

      // 3) Descargar cada archivo y agregarlo al zip
      const failed = []
      for (let i = 0; i < mediaJobs.length; i++) {
        const job = mediaJobs[i]
        setBackupProgress(`Descargando fotos... ${i + 1}/${mediaJobs.length}`)
        try {
          const res = await fetch(job.url)
          const blob = await res.blob()
          zip.file(job.path, blob)
        } catch (err) {
          failed.push(job.path)
        }
      }
      if (failed.length > 0) {
        zip.file('archivos-no-descargados.txt', failed.join('\n'))
      }

      // 4) Comprimir y compartir/descargar
      setBackupProgress('Comprimiendo...')
      const content = await zip.generateAsync({ type: 'blob' }, meta => {
        setBackupProgress(`Comprimiendo... ${Math.round(meta.percent)}%`)
      })
      const today = localDateISO()
      const fileName = `diamantev-respaldo-${today}.zip`
      const file = new File([content], fileName, { type: 'application/zip' })

      let shared = false
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Respaldo Diamantev', text: `Respaldo del ${today}` })
          shared = true
        } catch (shareErr) {
          // el usuario canceló el panel de compartir, o no se pudo: cae al método de descarga normal
          shared = false
        }
      }

      if (!shared) {
        const url = URL.createObjectURL(content)
        const a = document.createElement('a')
        a.href = url
        a.download = fileName
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }

      const resumen = `Respaldo listo (${mediaJobs.length - failed.length} de ${mediaJobs.length} archivos incluidos)${failed.length ? `. ${failed.length} no se pudieron descargar, quedaron listados en "archivos-no-descargados.txt" dentro del zip.` : '.'}`
      alert(shared ? resumen : `${resumen}\n\nSe descargó a tu celular. Para guardarlo en Google Drive u otra app: abre el archivo desde las notificaciones o el gestor de archivos, toca "Compartir" y elige la app que quieras.`)
    } catch (err) {
      alert('Error al generar el respaldo: ' + err.message)
    } finally {
      setBackupInProgress(false)
      setBackupProgress('')
    }
  }

  function expandByQuantity(list) {
    return list.flatMap(p => Array(Math.max(1, Number(labelQuantities[p.id]) || 1)).fill(p))
  }

  async function downloadLabelsPPTX(list) {
    const uniqueSelected = list.filter(p => selectedLabels.has(p.id))
    const selected = expandByQuantity(uniqueSelected)
    if (selected.length === 0) return
    setSharingNotes(true)
    try {
      const pptx = new pptxgen()
      pptx.defineLayout({ name: 'HOJA_A4', width: 11.69, height: 8.27 })
      pptx.layout = 'HOJA_A4'

      // Mismas proporciones que la etiqueta en PDF (50mm x 60mm), convertidas a pulgadas.
      const labelW = 1.9685, labelH = 2.3622, marginX = 0.3937, marginY = 0.3937, gapX = 0.1969, gapY = 0.1969
      const cols = Math.max(1, Math.floor((pptx.width - marginX * 2 + gapX) / (labelW + gapX)))
      const rows = Math.max(1, Math.floor((pptx.height - marginY * 2 + gapY) / (labelH + gapY)))
      const perSlide = cols * rows
      const bannerH = 0.42

      let slide = null
      for (let i = 0; i < selected.length; i++) {
        const p = selected[i]
        const idxInSlide = i % perSlide
        if (idxInSlide === 0) slide = pptx.addSlide()
        const col = idxInSlide % cols
        const row = Math.floor(idxInSlide / cols)
        const x = marginX + col * (labelW + gapX)
        const y = marginY + row * (labelH + gapY)

        slide.addShape('rect', { x, y, w: labelW, h: labelH, fill: { color: 'FFFFFF' }, line: { color: '000000', width: 1 } })

        if (p.image_url) {
          try {
            const dataUrl = await urlToJpegDataURL(p.image_url)
            slide.addImage({ data: dataUrl, x, y: y + bannerH, w: labelW, h: labelH - bannerH })
          } catch (e) { /* si falla la foto, se deja el recuadro vacío */ }
        }

        slide.addShape('rect', { x, y, w: labelW, h: bannerH, fill: { color: '1A2E4A' } })
        slide.addText(String(p.codigo || p.name).toUpperCase(), {
          x, y, w: labelW, h: bannerH,
          align: 'center', valign: 'middle',
          color: 'FFFFFF', bold: true, fontSize: p.codigo ? 14 : 11, fontFace: 'Arial',
        })
      }

      await pptx.writeFile({ fileName: 'etiquetas-diamantev.pptx' })
    } catch (err) {
      console.error('PPTX error', err)
      alert('No se pudo generar el PowerPoint. Intenta de nuevo.\n\nDetalle: ' + (err && err.message ? err.message : String(err)))
      setSharingNotes(false)
      return
    }
    // El archivo ya se generó: si fallan los contadores, no se cuenta como error del PowerPoint
    try {
      await markPlantsAction(uniqueSelected.map(p => p.id), 'pdf_generated_at')
      await addPrintedLabels(uniqueSelected.map(p => ({ id: p.id, qty: Math.max(1, Number(labelQuantities[p.id]) || 1) })))
    } catch (err) {
      console.error('Contadores tras PPTX', err)
      alert('El PowerPoint se generó, pero no se pudieron actualizar los contadores de etiquetas impresas.\n\nDetalle: ' + (err && err.message ? err.message : String(err)))
    }
    setSharingNotes(false)
  }

  // ---------- Último PDF de etiquetas guardado ----------
  function openLastLabelsPdf() {
    if (!lastLabelsPdf) return
    const url = URL.createObjectURL(lastLabelsPdf.blob)
    const a = document.createElement('a')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener'
    a.download = 'etiquetas-diamantev.pdf'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  async function shareLastLabelsPdf() {
    if (!lastLabelsPdf) return
    try {
      const file = new File([lastLabelsPdf.blob], 'etiquetas-diamantev.pdf', { type: 'application/pdf' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Etiquetas Diamantev' })
      } else {
        openLastLabelsPdf()
      }
    } catch (err) {
      if (!(err && err.name === 'AbortError')) alert('No se pudo compartir el PDF.')
    }
  }

  async function markLastLabelsPrinted() {
    if (!lastLabelsPdf) return
    if (!confirm('¿Ya se imprimieron estas etiquetas? Se marcarán como impresas, se borrará el PDF guardado y se quitarán de la lista de Etiquetas (la numeración vuelve a empezar en 1 cuando la lista quede vacía).')) return
    const impresas = new Set(lastLabelsPdf.ids || [])
    setModeSets(prev => ({ ...prev, etiquetas: new Set([...prev.etiquetas].filter(id => !impresas.has(id))) }))
    await markPlantsAction(lastLabelsPdf.ids || [], 'printed_at')
    try { await clearLastLabelsPDF() } catch (e) { /* nada */ }
    setLastLabelsPdf(null)
  }

  async function discardLastLabelsPdf() {
    if (!lastLabelsPdf) return
    if (!confirm('¿Borrar el PDF guardado SIN marcarlo como impreso?')) return
    try { await clearLastLabelsPDF() } catch (e) { /* nada */ }
    setLastLabelsPdf(null)
  }

  // PDF único: "Identificación" (foto grande 5x6 cm) y/o "Etiqueta" (mini foto + nombre 6,5x1 cm
  // para grapar en la hoja), según las cantidades elegidas para cada planta (0 = ese tipo no se imprime). Primero van las identificaciones y
  // las etiquetas empiezan en una hoja nueva.
  async function downloadLabelsPDF(list) {
    // Cantidad de cada tipo por planta (0 = no se imprime ese tipo; si no se tocó, 1)
    const qtyOf = (map, id) => { const n = Number(map[id] ?? 1); return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 1 }
    const uniqueSelected = list.filter(p => selectedLabels.has(p.id))
    const idUnique = uniqueSelected.filter(p => qtyOf(labelQuantities, p.id) > 0)
    const nameUnique = uniqueSelected.filter(p => qtyOf(labelNameQuantities, p.id) > 0)
    const idItems = idUnique.flatMap(p => Array(qtyOf(labelQuantities, p.id)).fill(p))
    const nameItems = nameUnique.flatMap(p => Array(qtyOf(labelNameQuantities, p.id)).fill(p))
    if (idItems.length + nameItems.length === 0) return
    setSharingNotes(true)
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a4' })
      let hasContent = false

      // ---------- Identificaciones (foto grande) ----------
      if (idItems.length > 0) {
        const labelW = 50, labelH = 60, marginX = 3, marginY = 3, gapX = 5, gapY = 5 // margen mínimo de hoja (3 mm)
        const cols = Math.max(1, Math.floor((210 - marginX * 2 + gapX) / (labelW + gapX)))
        const rows = Math.max(1, Math.floor((297 - marginY * 2 + gapY) / (labelH + gapY)))
        const perPage = cols * rows
        const bannerH = 10

        for (let i = 0; i < idItems.length; i++) {
          const p = idItems[i]
          const idxInPage = i % perPage
          if (i > 0 && idxInPage === 0) doc.addPage()
          const col = idxInPage % cols
          const row = Math.floor(idxInPage / cols)
          const x = marginX + col * (labelW + gapX)
          const y = marginY + row * (labelH + gapY)

          doc.setDrawColor(0, 0, 0)
          doc.setLineWidth(0.8)
          doc.rect(x, y, labelW, labelH)

          if (p.image_url) {
            try {
              const dataUrl = await urlToDataURL(p.image_url)
              const mime = (dataUrl.match(/data:image\/(\w+);/) || [])[1] || 'jpeg'
              const format = mime.toUpperCase() === 'JPG' ? 'JPEG' : mime.toUpperCase()
              doc.addImage(dataUrl, format, x, y + bannerH, labelW, labelH - bannerH)
            } catch (e) { /* si falla la foto, se deja el recuadro vacío */ }
          }

          doc.setFillColor(26, 46, 74)
          doc.rect(x, y, labelW, bannerH, 'F')
          doc.setTextColor(255, 255, 255)
          doc.setFont(undefined, 'bold')
          // La identificación lleva solo el código (si la planta no tiene código, se usa el nombre)
          doc.setFontSize(p.codigo ? 18 : 13)
          doc.text(String(p.codigo || p.name).toUpperCase(), x + labelW / 2, y + bannerH / 2 + (p.codigo ? 3.2 : 3), { align: 'center', maxWidth: labelW - 4 })
          doc.setFont(undefined, 'normal')
        }
        hasContent = true
      }

      // ---------- Etiquetas (mini foto + nombre, 6,5 x 1 cm) ----------
      if (nameItems.length > 0) {
        if (hasContent) doc.addPage()
        const labelW = 65, labelH = 10, gapX = 1.5, gapY = 2, marginY = 3 // margen mínimo de hoja (3 mm)
        const photoW = labelH // mini foto cuadrada, del alto de la etiqueta
        const PT = 0.3528 // 1 pt en mm
        const marginX = 3
        const cols = Math.max(1, Math.floor((210 - marginX * 2 + gapX) / (labelW + gapX)))
        const rows = Math.max(1, Math.floor((297 - marginY * 2 + gapY) / (labelH + gapY)))
        const perPage = cols * rows

        // Recorta la foto a cuadrado y la reduce (así el PDF pesa poco aunque haya muchas etiquetas).
        async function squareThumb(url) {
          try {
            const img = await loadImageEl(url)
            if (!img) return null
            const S = 160
            const canvas = document.createElement('canvas')
            canvas.width = S
            canvas.height = S
            const ctx = canvas.getContext('2d')
            const side = Math.min(img.width, img.height)
            ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S)
            return canvas.toDataURL('image/jpeg', 0.8)
          } catch { return null }
        }
        const thumbs = new Map() // una sola descarga por planta, aunque pidas varias copias

        doc.setDrawColor(130, 130, 130)
        doc.setLineWidth(0.2)
        doc.setTextColor(0, 0, 0)

        for (let i = 0; i < nameItems.length; i++) {
          const p = nameItems[i]
          const idxInPage = i % perPage
          if (i > 0 && idxInPage === 0) doc.addPage()
          const col = idxInPage % cols
          const row = Math.floor(idxInPage / cols)
          const x = marginX + col * (labelW + gapX)
          const y = marginY + row * (labelH + gapY)

          if (!thumbs.has(p.id)) thumbs.set(p.id, p.image_url ? await squareThumb(p.image_url) : null)
          const thumb = thumbs.get(p.id)
          if (thumb) {
            try { doc.addImage(thumb, 'JPEG', x, y, photoW, labelH, `th-${p.id}`) } catch (e) { /* sin foto */ }
          }
          doc.rect(x, y, labelW, labelH)

          // Zona del texto: a la derecha de la foto (o toda la etiqueta si no hay foto)
          const textX0 = thumb ? x + photoW : x
          const textW = labelW - (thumb ? photoW : 0)
          const maxW = textW - 3
          const cx = textX0 + textW / 2

          const codigoTxt = p.codigo ? String(p.codigo) : ''
          const name = String(p.name || '').toUpperCase()
          const nameCy = codigoTxt ? y + labelH * 0.4 : y + labelH / 2 // con código, el nombre sube un poco
          doc.setFont(undefined, 'bold')
          // Una sola línea: baja el tamaño de letra hasta que el nombre entre.
          let size = codigoTxt ? 12 : 14
          doc.setFontSize(size)
          while (size > 6 && doc.getTextWidth(name) > maxW) {
            size -= 0.5
            doc.setFontSize(size)
          }
          if (doc.getTextWidth(name) <= maxW) {
            doc.text(name, cx, nameCy + size * PT * 0.35, { align: 'center' })
          } else {
            // Nombre muy largo (o código): lo parte en dos líneas.
            size = 7
            doc.setFontSize(size)
            const lines = doc.splitTextToSize(name, maxW).slice(0, 2)
            const lineH = size * PT * 1.15
            const firstBaseline = nameCy - ((lines.length - 1) * lineH) / 2 + size * PT * 0.35
            lines.forEach((ln, k) => doc.text(ln, cx, firstBaseline + k * lineH, { align: 'center' }))
          }
          if (codigoTxt) {
            // Pie de la etiqueta: código pequeño centrado
            doc.setFontSize(6.5)
            doc.setTextColor(70, 70, 70)
            doc.text(codigoTxt, cx, y + labelH - 1.3, { align: 'center' })
            doc.setTextColor(0, 0, 0)
          }
          doc.setFont(undefined, 'normal')
        }
        hasContent = true
      }

      // Se guarda una copia en este navegador para poder abrirla otra vez hasta marcarla como impresa
      try {
        const blob = doc.output('blob')
        const meta = { createdAt: new Date().toISOString(), ids: idUnique.map(p => p.id), idCount: idItems.length, nameCount: nameItems.length }
        await saveLastLabelsPDF(blob, meta)
        setLastLabelsPdf({ blob, ...meta })
      } catch (e) { /* si el navegador no deja guardar, el PDF igual se descarga */ }
      doc.save('etiquetas-diamantev.pdf')
      // Identificaciones y etiquetas con nombre suman cada una a su propio contador ("tengo").
      if (idUnique.length > 0) {
        await markPlantsAction(idUnique.map(p => p.id), 'pdf_generated_at')
        await addPrintedLabels(idUnique.map(p => ({ id: p.id, qty: qtyOf(labelQuantities, p.id) })))
      }
      if (nameUnique.length > 0) {
        await addPrintedNameLabels(nameUnique.map(p => ({ id: p.id, qty: qtyOf(labelNameQuantities, p.id) })))
      }
    } catch (err) {
      alert('No se pudo generar el PDF. Intenta de nuevo.')
    }
    setSharingNotes(false)
  }

  async function shareSelectedPhotos(plantsList) {
    let selected = plantsList.filter(p => selectedLabels.has(p.id))
    if (shareOnlyStock) selected = selected.filter(p => p.stock > 0)
    if (selected.length === 0) return
    setSharingNotes(true)
    try {
      await markSelectedShared(new Set(selected.map(p => p.id)), true)
      const link = `${CLIENT_URL}/?shared=1`
      const shareText = `🌿 Catálogo Diamantev:\n${link}`

      if (navigator.share) {
        await navigator.share({ title: 'Plantas Diamantev', text: shareText })
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')
      }
      setShareModalOpen(false)
    } catch (err) {
      if (err.name !== 'AbortError') alert('No se pudo compartir. Intenta de nuevo.')
    }
    setSharingNotes(false)
  }

  // Chrome en Android deja compartir máximo 10 archivos: se envían por grupos, un toque por grupo.
  async function enviarGrupoFotos(i) {
    const grupo = gruposFotos[i]
    try {
      await navigator.share({ title: 'Plantas Diamantev', files: grupo.files })
      setGruposFotos(gs => gs && gs.map((g, j) => j === i ? { ...g, enviado: true } : g))
      await markPlantsAction(grupo.ids, 'whatsapp_shared_at')
    } catch (err) {
      if (err.name !== 'AbortError') alert('No se pudo enviar este grupo. Toca el botón otra vez.')
    }
  }

  async function shareSelectedPhotosDirect(plantsList) {
    const selected = plantsList.filter(p => selectedLabels.has(p.id))
    if (selected.length === 0) return
    setSharingNotes(true)
    try {
      const files = []
      const ids = []
      for (const p of selected) {
        if (!p.image_url) continue
        const tipoTxt = (PRESENTACIONES_ADMIN.find(([v]) => v === p.presentacion) || [])[1] || ''
        const subtitulo = [tipoTxt.replace(/^\S+\s/, ''), Number(p.price) > 0 ? `$${Number(p.price).toFixed(2)}` : '', Number(p.venta_minima) > 1 ? `de ${p.venta_minima} en ${p.venta_minima}` : ''].filter(Boolean).join(' · ')
        const blob = await buildCaptionedPhoto(p.image_url, p.name, subtitulo)
        if (blob) { files.push(new File([blob], `${p.name.replace(/[^a-z0-9-_ ]/gi, '')}.jpg`, { type: 'image/jpeg' })); ids.push(p.id) }
      }
      if (files.length === 0) {
        alert('No se pudieron generar las imágenes (revisa que tengan foto).')
        setSharingNotes(false)
        return
      }

      const grupos = []
      for (let i = 0; i < files.length; i += 10) grupos.push({ files: files.slice(i, i + 10), ids: ids.slice(i, i + 10), enviado: false })

      if (navigator.share && navigator.canShare && navigator.canShare({ files: grupos[0].files })) {
        if (grupos.length > 1) {
          setGruposFotos(grupos)
        } else {
          try {
            await navigator.share({ title: 'Plantas Diamantev', files })
            await markPlantsAction(ids, 'whatsapp_shared_at')
          } catch (err) {
            // Si prepararlas tardó demasiado, el navegador pide un toque nuevo: se muestra el botón.
            if (err.name !== 'NotAllowedError') throw err
            setGruposFotos(grupos)
          }
        }
      } else {
        files.forEach(f => {
          const url = URL.createObjectURL(f)
          const a = document.createElement('a')
          a.href = url
          a.download = f.name
          a.click()
          URL.revokeObjectURL(url)
        })
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert('No se pudo compartir. Puede que las fotos no permitan generarse (CORS). Intenta de nuevo.')
    }
    setSharingNotes(false)
  }

  async function shareLoteNote(lote) {
    setSharingNotes(true)
    try {
      const header = `🧺 Compra #${lote.numero}${lote.proveedor ? ` — ${lote.proveedor}` : ''}`
      const blocks = lote.content_blocks || []
      const textBlocks = blocks.filter(b => b.type === 'text').map(b => b.content).join('\n')
      const shareText = textBlocks ? `${header}:\n${textBlocks}` : header
      const fileUrls = blocks.filter(b => (b.type === 'photo' || (b.type === 'video' && !b.link)) && b.url).map(b => b.url)
      const files = (await Promise.all(fileUrls.map(urlToFile))).filter(Boolean)

      if (navigator.share && files.length > 0 && navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ title: 'Nota de compra Diamantev', text: shareText, files })
      } else if (navigator.share) {
        await navigator.share({ title: 'Nota de compra Diamantev', text: shareText })
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert('No se pudo compartir. Intenta de nuevo.')
    }
    setSharingNotes(false)
  }

  async function shareSbNote(batch) {
    setSharingNotes(true)
    try {
      const header = `🌰 ${batch.es_noid ? 'NOID' : (batch.nombre || 'Lote de semillas')}`
      const blocks = batch.content_blocks || []
      const textBlocks = blocks.filter(b => b.type === 'text').map(b => b.content).join('\n')
      const shareText = textBlocks ? `${header}:\n${textBlocks}` : header
      const fileUrls = blocks.filter(b => (b.type === 'photo' || (b.type === 'video' && !b.link)) && b.url).map(b => b.url)
      const files = (await Promise.all(fileUrls.map(urlToFile))).filter(Boolean)

      if (navigator.share && files.length > 0 && navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ title: 'Nota de semillas Diamantev', text: shareText, files })
      } else if (navigator.share) {
        await navigator.share({ title: 'Nota de semillas Diamantev', text: shareText })
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert('No se pudo compartir. Intenta de nuevo.')
    }
    setSharingNotes(false)
  }

  async function sharePlantNote(n) {
    setSharingNotes(true)
    try {
      const plant = plants.find(p => p.id === n.plant_id)
      const header = `🪴 ${plant ? plant.name : 'Planta'} (${new Date(n.created_at).toLocaleDateString()})`
      const textBlocks = (n.content_blocks || []).filter(b => b.type === 'text').map(b => b.content).join('\n')
      const shareText = textBlocks ? `${header}:\n${textBlocks}` : header
      const fileUrls = (n.content_blocks || []).filter(b => (b.type === 'photo' || (b.type === 'video' && !b.link)) && b.url).map(b => b.url)
      const files = (await Promise.all(fileUrls.map(urlToFile))).filter(Boolean)

      if (navigator.share && files.length > 0 && navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ title: 'Nota de planta Diamantev', text: shareText, files })
      } else if (navigator.share) {
        await navigator.share({ title: 'Nota de planta Diamantev', text: shareText })
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert('No se pudo compartir. Intenta de nuevo.')
    }
    setSharingNotes(false)
  }

  if (checkingSession) {
    return <p className="status-msg">Cargando...</p>
  }

  if (recoveryMode) {
    return (
      <div className="admin-login">
        <h2>Crear nueva contraseña</h2>
        <form onSubmit={handleUpdatePassword}>
          <input
            type="password"
            placeholder="Nueva contraseña"
            value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />
          <button type="submit" disabled={updatingPassword}>{updatingPassword ? 'Guardando...' : 'Guardar contraseña'}</button>
        </form>
      </div>
    )
  }

  if (!authed) {
    if (resetMode) {
      return (
        <div className="admin-login">
          <h2>Recuperar contraseña</h2>
          {resetSent ? (
            <p style={{ fontSize: '0.9rem', marginTop: 10 }}>
              Te enviamos un correo a <strong>{resetEmail}</strong> con un enlace para crear una nueva contraseña. Revisa también la carpeta de spam.
            </p>
          ) : (
            <form onSubmit={handleForgotPassword}>
              <input
                type="email"
                placeholder="Tu correo electrónico"
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
                autoComplete="username"
              />
              <button type="submit" disabled={sendingReset}>{sendingReset ? 'Enviando...' : 'Enviar enlace de recuperación'}</button>
            </form>
          )}
          <button
            type="button"
            onClick={() => { setResetMode(false); setResetSent(false) }}
            style={{ background: 'none', border: 'none', color: 'var(--dark)', textDecoration: 'underline', marginTop: 14, cursor: 'pointer' }}
          >
            ← Volver a iniciar sesión
          </button>
        </div>
      )
    }
    return (
      <div className="admin-login">
        <h2>Panel de administrador</h2>
        <form onSubmit={handleLogin}>
          <input
            type="email"
            placeholder="Correo electrónico"
            value={email}
            onChange={e => setEmail(e.target.value)}
            autoComplete="username"
          />
          <input
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <button type="submit" disabled={loggingIn}>{loggingIn ? 'Entrando...' : 'Entrar'}</button>
        </form>
        <button
          type="button"
          onClick={() => setResetMode(true)}
          style={{ background: 'none', border: 'none', color: 'var(--dark)', textDecoration: 'underline', marginTop: 14, cursor: 'pointer' }}
        >
          ¿Olvidaste tu contraseña?
        </button>
        {failed && (
          <p style={{ color: '#b03434', fontSize: '0.85rem', marginTop: 10 }}>
            Correo o contraseña incorrectos.
          </p>
        )}
      </div>
    )
  }

  // Una línea "sin cobrar" = no está marcada como Pagada y tiene precio (los pedidos web siempre cuentan).
  const sinCobrar = m => !pagadoDe(m) && (m._type === 'venta' || Number(m.unit_price) > 0)

  // Lista unificada de ventas + decrementos manuales, para "Ventas y Decrementos"
  const movimientos = [
    ...orders.map(o => ({ ...o, _type: 'venta' })),
    ...decrementos.map(d => ({ ...d, _type: 'decremento' })),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  const movimientosFiltrados = movimientos
    .filter(m => movTypeFilter === 'all' || m._type === movTypeFilter)
    .filter(m => movStatusFilter === 'all' || (movStatusFilter === 'por_entregar' ? !entregadoDe(m) : movStatusFilter === 'por_cobrar' ? sinCobrar(m) : estadoDeMovimiento(m) === movStatusFilter))
    .filter(m => {
      const term = movSearch.toLowerCase()
      if (!term) return true
      if (m._type === 'venta') return (m.customer_name || '').toLowerCase().includes(term)
      return (m.plant_name || '').toLowerCase().includes(term) || (m.motivo || '').toLowerCase().includes(term)
    })

  // "Por entregar": cualquier línea (venta manual, de un lote, o pedido web) que aún no esté marcada
  // como Entregada, sin importar si ya se pagó o no.
  const porEntregarCount =
    ventaLotes.filter(lote => lote.status !== 'cancelada' && decrementos.some(d => d.lote_id === lote.id && !entregadoDe(d))).length +
    decrementos.filter(d => !d.lote_id && !entregadoDe(d)).length +
    orders.filter(o => !entregadoDe(o)).length

  // "Por cobrar": ventas (de lote, manuales o pedidos web) que aún no están marcadas como Pagadas.
  // Las líneas de $0 (regalos, etc.) no cuentan.
  const porCobrarCount =
    ventaLotes.filter(lote => lote.status !== 'cancelada' && decrementos.some(d => d.lote_id === lote.id && sinCobrar(d))).length +
    decrementos.filter(d => !d.lote_id && sinCobrar(d)).length +
    orders.filter(o => !pagadoDe(o)).length

  const ventaLotesFiltrados = ventaLotes.filter(lote => {
    const lineas = decrementos.filter(d => d.lote_id === lote.id)
    if (lineas.length === 0) return false
    if (movTypeFilter === 'decremento') return false
    if (movStatusFilter === 'por_entregar') {
      if (lote.status === 'cancelada') return false
      if (!lineas.some(l => !entregadoDe(l))) return false
    } else if (movStatusFilter === 'por_cobrar') {
      if (lote.status === 'cancelada') return false
      if (!lineas.some(l => sinCobrar(l))) return false
    } else if (movStatusFilter !== 'all') {
      if (lote.status === 'cancelada') return false
      if (estadoDeVentaLote(lineas) !== movStatusFilter) return false
    }
    const term = movSearch.trim().toLowerCase()
    if (term) {
      const coincide = (lote.cliente || '').toLowerCase().includes(term)
        || lineas.some(l => (l.plant_name || '').toLowerCase().includes(term) || (l.motivo || '').toLowerCase().includes(term))
      if (!coincide) return false
    }
    return true
  })

  // Números resumen para las tarjetas de inicio
  const pedidosPendientes = orders.filter(o => o.status === 'pedido').length
  const ingresosEnCurso = compras.filter(c => c.status !== 'recibido').length

  const CLIENT_URL = window.location.origin // la tienda y el admin comparten dirección: así no hay que cambiarla si cambias de hosting

  function shareClientLink() {
    const message = encodeURIComponent(`🌿 Visita nuestro catálogo de plantas Diamantev: ${CLIENT_URL}`)
    window.open(`https://wa.me/?text=${message}`, '_blank')
  }

  const cards = [
    { key: 'galeria', label: 'Galería', icon: '🪴', count: plants.length },
    { key: 'categorias', label: 'Categorías', icon: '🏷️', count: categories.length },
    { key: 'pedidos', label: 'Ventas y Decrementos', icon: '🧾', count: pedidosPendientes },
    { key: 'ingresos', label: 'Ingresos', icon: '📦', count: ingresosEnCurso },
    { key: 'tabla', label: 'Tabla completa', icon: '📊', count: 0 },
    { key: 'reporte', label: 'Reporte mensual', icon: '📈', count: 0 },
    { key: 'intercambios', label: 'Intercambios', icon: '🔄', count: intercambioItems.filter(x => x.direccion === 'recibido' && x.estado === 'cuarentena').length },
    { key: 'notas', label: 'Notas', icon: '📝', count: categoryNotes.length },
  ]

  const sideMenuItemStyle = {
    display: 'flex', alignItems: 'center', gap: 10,
    width: '100%', textAlign: 'left', padding: '12px 16px',
    background: PILL_BG, border: `2px solid ${PILL_BORDER}`, borderRadius: 999, boxShadow: PILL_SHADOW,
    color: '#4a3a2a', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit',
  }

  const sheetTitles = {
    galeria: '🪴 Galería',
    categorias: '🏷️ Categorías',
    pedidos: '🧾 Ventas y Decrementos',
    ingresos: '📦 Ingresos',
    tabla: '📊 Tabla completa',
    reporte: '📈 Reporte mensual',
    intercambios: '🔄 Intercambios',
    notas: '📝 Notas',
  }

  return (
    <>
    <div className="admin" style={{
      minHeight: '100vh', width: '100vw', marginLeft: 'calc(50% - 50vw)',
      overflowX: 'clip', boxSizing: 'border-box',
      display: isWideScreen ? 'flex' : 'block', alignItems: 'flex-start',
    }}>
      <style>{`
        .collapsible-card[data-open="false"] > :not(.admin-item-info):not(.card-title-row) { display: none !important; }
        .collapsible-card[data-open="false"] .admin-item-info > :not(.card-title-row) { display: none !important; }
        .collapsible-card[data-open="false"] .card-title-row button { display: none !important; }
        .collapsible-card[data-open="false"] { padding-top: 10px; padding-bottom: 10px; }
      `}</style>
      {(homeMenuOpen || isWideScreen) && (
        <>
          {!isWideScreen && (
            <div
              onClick={() => setHomeMenuOpen(false)}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 2000 }}
            />
          )}
          <div style={{
            position: isWideScreen ? 'sticky' : 'fixed',
            top: 0, left: 0, alignSelf: 'flex-start', height: '100vh', width: 280, maxWidth: '82vw', flexShrink: 0,
            background: PARCHMENT_BG,
            boxShadow: isWideScreen ? 'none' : '2px 0 16px rgba(0,0,0,0.2)',
            borderRight: isWideScreen ? `1px solid ${PILL_BORDER}` : 'none',
            zIndex: 2001,
            padding: '20px 14px', boxSizing: 'border-box', overflowY: 'auto',
            display: 'flex', flexDirection: 'column', gap: 8,
          }}>
            <h3 style={{ margin: '0 0 4px 6px', color: '#4a3a2a', fontSize: '1.15rem', fontFamily: "'Playfair Display', Georgia, serif", textTransform: 'uppercase', letterSpacing: '0.02em', fontWeight: 800 }}>Menú</h3>
            <hr style={{ border: 'none', borderTop: `1px solid ${PILL_BORDER}`, margin: '0 0 6px' }} />
            {/* Orden del menú: Galería, Notas, Ingresos, Ventas, Intercambios, Tabla, Ver tienda y lo demás */}
            {['galeria', 'notas', 'ingresos', 'pedidos', 'intercambios', 'tabla', 'reporte'].map(k => cards.find(c => c.key === k)).filter(Boolean).map(c => (
              <button key={c.key} type="button" onClick={() => { setHomeMenuOpen(false); setView(c.key) }} style={sideMenuItemStyle}>
                <span style={{ fontSize: 18 }}>{c.icon}</span> {c.label}{c.count ? ` (${c.count})` : ''}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setHomeMenuOpen(false)
                localStorage.setItem('diamantev_view_store', '1')
                window.location.href = CLIENT_URL
              }}
              style={sideMenuItemStyle}
            >
              <span style={{ fontSize: 18 }}>🌿</span> Ver tienda
            </button>
            <button type="button" onClick={() => { setHomeMenuOpen(false); abrirMarcaAgua() }} style={sideMenuItemStyle}>
              <span style={{ fontSize: 18 }}>💧</span> Marca de agua
            </button>
            {cards.filter(c => !['galeria', 'notas', 'ingresos', 'pedidos', 'intercambios', 'tabla', 'reporte'].includes(c.key)).map(c => (
              <button key={c.key} type="button" onClick={() => { setHomeMenuOpen(false); setView(c.key) }} style={sideMenuItemStyle}>
                <span style={{ fontSize: 18 }}>{c.icon}</span> {c.label}{c.count ? ` (${c.count})` : ''}
              </button>
            ))}
            <button type="button" onClick={() => setCompartirClienteOpen(v => !v)} style={sideMenuItemStyle}>
              <span style={{ fontSize: 18 }}>💬</span> Compartir catálogo con un cliente {compartirClienteOpen ? '▴' : '▾'}
            </button>
            {compartirClienteOpen && (
              <div style={{ margin: '0 0 10px 6px', padding: '10px 10px 12px', background: '#fff', border: '1px solid #E3D3C8', borderRadius: 16 }}>
                <button type="button" onClick={() => compartirParaCliente('todo')} style={sideMenuItemStyle}>
                  <span style={{ fontSize: 18 }}>✨</span> Todo en un solo mensaje
                </button>
                <p style={{ margin: '4px 2px 0', fontSize: 11.5, color: '#7a7060' }}>Manda una imagen con tu banner, el saludo y el logo, y debajo el enlace del catálogo y tu WhatsApp. El texto de los enlaces queda copiado por si Messenger no lo incluye: mantén pulsado el cuadro de mensaje y pega.</p>
                <p style={{ margin: '12px 2px 8px', fontSize: 12.5, color: '#5a5040', fontWeight: 600 }}>O por partes, cada una en un mensaje aparte (el catálogo sale como tarjeta):</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button type="button" onClick={() => compartirParaCliente('presentacion')} style={sideMenuItemStyle}>
                    <span style={{ fontSize: 18 }}>👋</span> 1. Presentación
                  </button>
                  <button type="button" onClick={() => compartirParaCliente('catalogo')} style={sideMenuItemStyle}>
                    <span style={{ fontSize: 18 }}>📖</span> 2. Catálogo
                  </button>
                  <button type="button" onClick={() => compartirParaCliente('whatsapp')} style={sideMenuItemStyle}>
                    <span style={{ fontSize: 18 }}>💬</span> 3. Mi WhatsApp
                  </button>
                </div>
              </div>
            )}
            <hr style={{ border: 'none', borderTop: '1px solid #E8DFC8', margin: '6px 0' }} />
            <button type="button" onClick={() => { setHomeMenuOpen(false); downloadFullBackup() }} disabled={backupInProgress} style={sideMenuItemStyle}>
              <span style={{ fontSize: 18 }}>💾</span> {backupInProgress ? backupProgress : 'Respaldo completo'}
            </button>
            <button type="button" onClick={() => { setHomeMenuOpen(false); repairPendingPlantLinks() }} style={sideMenuItemStyle}>
              <span style={{ fontSize: 18 }}>🔧</span> Vincular pendientes
            </button>
            <button type="button" onClick={() => { setHomeMenuOpen(false); setTrashOpen(true) }} style={sideMenuItemStyle}>
              <span style={{ fontSize: 18 }}>🗑️</span> Papelera{trashedPlants.length ? ` (${trashedPlants.length})` : ''}
            </button>
            <div style={{ flex: 1 }} />
            <hr style={{ border: 'none', borderTop: '1px solid #E8DFC8', margin: '6px 0' }} />
            <button type="button" onClick={() => setModoOscuro(v => !v)} style={sideMenuItemStyle}>
              {modoOscuro ? '☀️ Modo claro' : '🌙 Modo oscuro'}
            </button>
            <button type="button" onClick={() => { setHomeMenuOpen(false); handleLogout() }} style={{ ...sideMenuItemStyle, color: '#b03434', fontWeight: 700 }}>
              <span style={{ fontSize: 18 }}>🚪</span> Cerrar sesión
            </button>
          </div>
        </>
      )}

      <div style={{ flex: 1, minWidth: 0, maxWidth: '100%', overflowX: 'clip' }}>
      <div className="admin-header" style={isWideScreen ? { flexWrap: 'nowrap', overflow: 'hidden', justifyContent: 'flex-start', textAlign: 'left' } : undefined}>
        <div style={{ flex: isWideScreen ? '0 1 720px' : '0 0 100%', width: '100%', maxWidth: isWideScreen ? 720 : undefined }}>
          {/* Banner con el botón de menú (☰) dentro, a la izquierda (solo en celular; en PC el menú ya está a un lado) */}
          <div
            role="img"
            aria-label="Diamantev — Diamantes verdes"
            style={{ position: 'relative', width: '100%', aspectRatio: '1730 / 475', backgroundColor: '#EAF5F5', backgroundImage: 'url(/banner-diamantev.jpg)', backgroundSize: 'cover', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', borderRadius: 14, border: '1px solid #E8DFC8', overflow: 'hidden', boxSizing: 'border-box' }}
          >
            {!isWideScreen && (
              <button
                type="button"
                aria-label="Abrir menú"
                onClick={() => setHomeMenuOpen(!homeMenuOpen)}
                style={{ position: 'absolute', top: '57%', left: '10.5%', transform: 'translateY(-50%)', width: 36, height: 36, minHeight: 0, padding: 0, borderRadius: 8, background: 'transparent', backgroundImage: 'none', border: 'none', boxShadow: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, cursor: 'pointer' }}
              >
                {/* Tres rayas dibujadas con CSS: quedan exactamente centradas */}
                {[0, 1, 2].map(i => (
                  <span key={i} style={{ display: 'block', width: 24, height: 3, borderRadius: 2, background: '#6b5233', boxShadow: '0 0 3px rgba(255,255,255,0.9)' }} />
                ))}
              </button>
            )}
          </div>
          {/* Franja blanca entre dos líneas */}
          <div style={{ marginTop: 8, background: '#fff', borderTop: '1px solid #C8B58A', borderBottom: '1px solid #C8B58A', padding: '6px 0', textAlign: 'center', fontSize: '0.95rem', fontWeight: 600, letterSpacing: '0.04em', color: '#5a5040' }}>
            Panel de administrador
          </div>
        </div>
        {!isWideScreen && (
          <>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('diamantev_view_store', '1')
                window.location.href = CLIENT_URL
              }}
              className="back-to-store"
              style={{ background: '#4a6b3a', backgroundImage: 'none', border: '1px solid #36502a', color: '#fff', fontWeight: 700, textShadow: 'none' }}
            >
              🌿 Ver tienda
            </button>
            <button
              type="button"
              onClick={() => { setView('galeria'); setHomeMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              aria-label="Ir al inicio (Galería)"
              title="Inicio (Galería)"
              className="back-to-store"
              style={{ background: '#fff', backgroundImage: 'none', border: '1px solid #C8B58A', color: '#4a3a2a', fontSize: 20, lineHeight: 1, padding: '6px 14px' }}
            >
              🏠
            </button>
            <button onClick={handleLogout} className="back-to-store" style={{ background: 'transparent', border: '1px solid #b03434', color: '#b03434' }}>
              Cerrar sesión
            </button>
          </>
        )}
      </div>

      {pendingCount > 0 && (
        <p className={`offline-banner ${syncing ? 'offline-banner-syncing' : ''}`}>
          {syncing ? `Sincronizando ${pendingCount} cambio(s)...` : `${pendingCount} cambio(s) guardados sin conexión, pendientes de subir`}
        </p>
      )}

      <hr className="admin-divider" />

      {/* ---------- CONTENIDO PRINCIPAL (Galería es la pantalla de aterrizaje) ---------- */}
      <div style={{ padding: '0 16px 24px', boxSizing: 'border-box' }}>
          <div className="admin-sheet-header">
            <h2>{sheetTitles[view]}</h2>
          </div>

            <div className="admin-sheet-body" style={{ overflow: 'visible', maxHeight: 'none', height: 'auto' }}>
              {loading && <p className="status-msg">Cargando...</p>}
              {!loading && view === 'galeria' && <GaleriaView {...{
                PRESENTACIONES_ADMIN, actionMode, activeSelector, applyDiscountPercent, carouselModalOpen,
                carouselPickFor, catFilterSearch, categories, clearLabels, colorPickerFor, colorScan,
                compartirParaCliente, compras, copySharedLink, customColorText, decrementos,
                discardLastLabelsPdf, expandedCategoryGroups, filterGroup, floraciones, galleryActionFilter,
                galleryColorFilter, galleryCompraStatus, galleryFilter, galleryFiltersOpen, galleryLabelStatus,
                galleryLoteNumero, galleryMissingFilters, galleryProveedor, gallerySearch, gallerySortBy,
                galleryVentaLoteNumero, galleryVentaStatus, galleryVisibleRef, globalSearchOpen,
                globalSearchTerm, highlightPlantId, iconRowEdge, iconRowRef, intercambioItems, intercambios,
                isWideScreen, labelItemsList, labelSheetFor, lastLabelsPdf, loteFilterSearch, lotes,
                markLastLabelsPrinted, markSeedBatchesCliente, markSelectedCliente, markSelectedClienteAll,
                modeSets, openLastLabelsPdf, openSeedSheet, openSelector, orders, plantNotes, plants,
                provFilterSearch, redetectColors, runColorDetection, saveLabelSheet, scrollIconRow,
                seedBatches, seedBatchesAsItems, selectAllLabels, selectAndClose, selectedLabels,
                sendStoreLink, setActionMode, setActiveSelector, setCarouselModalOpen, setCarouselPhoto,
                setCarouselPickFor, setCatFilterSearch, setColorPickerFor, setComingSoonBulk,
                setCustomColorText, setFilterGroup, setGalleryActionFilter, setGalleryColorFilter,
                setGalleryCompraStatus, setGalleryFilter, setGalleryFiltersOpen, setGalleryLabelStatus,
                setGalleryLoteNumero, setGalleryMissingFilters, setGalleryProveedor, setGallerySearch,
                setGallerySortBy, setGalleryVentaLoteNumero, setGalleryVentaStatus, setGlobalNoteSearch,
                setGlobalSearchOpen, setGlobalSearchTerm, setHighlightPlantId, setIngresosMenuOpen,
                setIngresosSearch, setIntEstadoFilter, setIntSearch, setLabelQtyModalOpen, setLabelQuantities,
                setLabelSheetFor, setLoteFilterSearch, setModeSets, setMovMenuOpen, setMovSearch,
                setPendingLabelAction, setPhotoModalIndex, setPhotoModalMenuOpen, setPhotoModalPlantId,
                setPhotoModalSection, setPlantsColor, setProvFilterSearch, setSeedVentasFilter,
                setShareModalOpen, setStoreDiscount, setStoreEditId, setStoreListSearch, setStoreModalOpen,
                setVentaLoteFilterSearch, setView, shareLastLabelsPdf, shareModalOpen,
                shareSelectedPhotosDirect, sharingNotes, storeDiscount, storeEditId, storeListSearch,
                storeModalOpen, tiendaListaItems, toggleCategoryGroupExpanded, toggleGalleryMissingFilter,
                toggleLabelSelect, updateIconEdge, updateMinimoRapido, updatePrecioTienda,
                updatePresentacionRapido, ventaLoteFilterSearch, ventaLotes,
              }} />}

              {!loading && view === 'categorias' && <CategoriasView {...{
                addCategory, categories, categoriesSearch, deleteCategory, newCatEmoji, newCatName,
                newCatParentId, optFotos, optFotosCancel, optimizarFotosAntiguas, setCategoriesSearch,
                setNewCatEmoji, setNewCatName, setNewCatParentId, updateCategoryEmoji, updateCategoryName,
                updateCategoryParent, uploadCategoryImage,
              }} />}

              <MarcaAguaModal {...{
                agregarFotosMarcaAgua, borrarFotosMarcaAgua, compartirFotosMarcaAgua, marcaAguaBusy,
                marcaAguaItems, marcaAguaOpen, marcaAguaSel, setMarcaAguaOpen, setMarcaAguaSel,
              }} />

              <SeedSheetModal {...{
                addSeedBatchPhoto, anotarGerminacion, assignableCategories, categories, decrementos,
                intercambioItems, openSbNote, plants, renderVentasConEstado, seedBatchEvents, seedBatches, seedSheetId,
                seedSheetMenuOpen, seedSheetSection, sellSeedBatch, sembrarSemillas, setIngresosSubTab,
                setReplanteoForm, setSeedSheetId, setSeedSheetMenuOpen, setSeedSheetSection,
                setSeedVentasFilter, setView, toggleDecrementoFlag, toggleSeedBatchEnVenta,
                updateDecrementoAnticipo, updateSeedBatchField, ventaLotes,
              }} />

              {replanteoForm && createPortal(
                <div className="admin-sheet-overlay" onClick={() => setReplanteoForm(null)} style={{ position: 'fixed', inset: 0, zIndex: 3200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div className="free-note-modal" onClick={e => e.stopPropagation()} style={{ padding: 16, maxWidth: 420, width: '92%', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <h4 style={{ margin: 0 }}>🪴 Replanteo — {(() => { const b = seedBatches.find(x => x.id === replanteoForm.batchId); return b ? seedBatchRawName(b) : '' })()}</h4>
                    <label className="seed-form-field-label">
                      Fecha
                      <input type="date" value={replanteoForm.fecha} onChange={e => setReplanteoForm(f => ({ ...f, fecha: e.target.value }))} />
                    </label>
                    <textarea
                      className="note-sheet-textarea"
                      rows={4}
                      autoFocus
                      placeholder="¿Qué está pasando? (ej. pasé 20 plántulas a bandeja, 5 no sobrevivieron...)"
                      value={replanteoForm.texto}
                      onChange={e => setReplanteoForm(f => ({ ...f, texto: e.target.value }))}
                    />
                    <label className="seed-form-field-label">
                      📷 Foto (opcional)
                      <input type="file" accept="image/*" onChange={e => setReplanteoForm(f => ({ ...f, file: e.target.files[0] || null }))} />
                    </label>
                    <div className="admin-item-actions">
                      <button type="button" onClick={saveReplanteo} disabled={savingReplanteo}>{savingReplanteo ? 'Guardando…' : 'Guardar replanteo'}</button>
                      <button type="button" onClick={() => setReplanteoForm(null)}>Cancelar</button>
                    </div>
                  </div>
                </div>,
                document.body
              )}

              <PlantModal {...{
                abrirAlbumPlanta, abrirHistorialStock, addFloracion, addPupRegistro, addRetroCompra,
                addStockLog, approvingIds, assignableCategories, causaMovimiento, compras,
                corregirStockAlCuadre, createCategoryForPlantInv, customFloracionDate, customPupDate,
                decrementos, deleteFloracion, deletePlant, deletePlantNote, deletePup, deleteStockLog,
                dupIgnorados, editarMotivoMovimiento, floraciones, hijosEnDesarrollo, ignorarRepetida,
                inlineNewCategoryEmoji, inlineNewCategoryName, intercambioItems, intercambios, loadData, lotes,
                mergeBusy, mixRows, moverPupsAStock, moverPupsCantidad, newPupCantidad, openEditPlantNote,
                openNewPlantNote, orders, photoModalIndex, photoModalMenuOpen, photoModalPlantId,
                photoModalSection, photoModalSheetRef, plantInv, plantInvBase, plantInvDraft, plantInvMsg,
                plantNotes, plants, pups, renderVentasConEstado, retroCompraForm, savePlantInv, savingPlantInv,
                seedBatchEvents, seedBatches, setCustomFloracionDate, setCustomPupDate,
                setInlineNewCategoryEmoji, setInlineNewCategoryName, setIntEstadoFilter, setIntSearch,
                setMixRows, setMoverPupsCantidad, setNewPupCantidad, setPhotoEditorJob, setPhotoModalIndex,
                setPhotoModalMenuOpen, setPhotoModalPlantId, setPhotoModalSection, setPlantInvDraft,
                setRetroCompraForm, setSeedVentasFilter, setShowCustomFloracionDate, setShowCustomPupDate,
                setShowInlineNewCategory, setShowMoverPupsForm, setShowRetroCompraForm, setStockHist,
                setStockLogCantidad, setStockLogMotivo, setStockLogShowHistorial, setStockLogShowPerdida,
                setView, sharePlantNote, sharingNotes, showCustomFloracionDate, showCustomPupDate,
                showInlineNewCategory, showMoverPupsForm, showRetroCompraForm, splitMix, splittingMix,
                stockHist, stockLog, stockLogCantidad, stockLogMotivo, stockLogShowHistorial,
                stockLogShowPerdida, swapPlantCover, toggleCompraFlag, toggleDecrementoFlag, toggleOrderFlag,
                unirPlantaRepetida, updateCompraAnticipo, updateDecrementoAnticipo, updateOrderAnticipo,
                updatePlantDescription, updatePlantDiscount, updatePlantExtraImage, updatePlantHeight,
                updatePlantImage, updatePlantName, updatePlantVideo, updatePrice, ventaLotes,
              }} />

              <PlantNoteModal {...{
                cancelEditPlantNoteBlock, commitPlantNoteText, currentNotePlantId, deletePlantNoteBlock,
                editingPlantNoteId, insertPhotoBlockToPlantNote, insertVideoBlockToPlantNote,
                isDictatingPlantNote, plantNoteBlocks, plantNoteCurrentText, plantNoteEditIndex,
                plantNoteEditText, plantNoteModalOpen, plantNotes, plants, removeLastPlantNoteBlock,
                saveEditPlantNoteBlock, savePlantNote, savingPlantNote, setEditingPlantNoteId,
                setPlantNoteCurrentText, setPlantNoteEditText, setPlantNoteModalOpen, sharePlantNote,
                sharingNotes, startEditPlantNoteBlock, togglePlantNoteDictation,
              }} />

              {!loading && view === 'pedidos' && <PedidosView {...{
                addLineToVentaLote, addPlantToVentaLote, addToVentaLoteId, approvingIds, cancelVentaLote,
                categories, decPlantCategory, decPlantSearch, decrementos, deleteVentaLote, editingVentaLoteId,
                marcarVentaLote, movMenuOpen, movSearch, movStatusFilter, movTypeFilter, movimientosFiltrados,
                openCards, orderProration, plants, porCobrarCount, porEntregarCount, precioSugerido,
                quitarLineaVenta, removeVentaLoteLine, resolveVentaTarget, saveVentaLote, savingVentaLote,
                seedBatches, setAddToVentaLoteId, setDecPlantCategory, setDecPlantSearch,
                setEditingVentaLoteId, setMovMenuOpen, setMovSearch, setMovStatusFilter, setMovTypeFilter,
                setShareMenuLado, setShareOrderMenuId, setShareVentaMenuId, setVentaLineForm,
                setVentaLoteBuilderOpen, setVentaLoteCliente, setVentaLoteLines, shareMenuLado,
                shareOrderInvoiceImage, shareOrderMenuId, shareVentaInvoiceImage, shareVentaMenuId, sinCobrar,
                toggleCard, toggleDecrementoFlag, toggleOrderFlag, updateDecrementoAnticipo,
                updateDecrementoField, updateFechaPrevista, updateOrderAnticipo, updateOrderExtra,
                updateVentaLoteCliente, updateVentaLoteExtra, ventaLineForm, ventaLoteBuilderOpen,
                ventaLoteCliente, ventaLoteLines, ventaLotes, ventaLotesFiltrados,
              }} />}

              {!loading && view === 'intercambios' && <IntercambiosView {...{
                abrirEditarIntercambio, abrirNuevoIntercambio, cambiarEstadoIntercambio, eliminarIntercambio, eliminarItemIntercambio, intConfOk, intSemOk, intTipoOk, marcarItemIntercambio, resolverLoteFila, seedBatchesAsItems: semillasParaIntercambio,
                categories, crearCategoriaParaIntercambio, guardarIntercambio, intEstadoFilter, intFocus, intForm, intFormOpen, intPicker, intSaving,
                intSearch, intercambioItems, intercambios, intercambiosOk, lotes, openCards, plants,
                resolverPlantaFila, setIntEstadoFilter, setIntFocus, setIntForm, setIntFormOpen, setIntPicker,
                setIntSearch, toggleCard, ventaLotes,
              }} />}

              {!loading && view === 'notas' && <NotasView {...{
                categories, categoryNotes, daysError, daysResults, daysState, deleteCategoryNote,
                globalNoteSearch, lotes, noteFilterCategory, openCards, openEditCategoryNote, openLoteNote,
                openNewCategoryNote, openSbNote, plantNotes, plants, seedBatches, setGlobalNoteSearch,
                setIngresosSubTab, setNoteFilterCategory, setPhotoModalPlantId, setPhotoModalSection, setView,
                toggleCard,
              }} />}

              {!loading && view === 'reporte' && <ReporteView {...{
                compras, decrementos, lotes, orderProration, orders, reporteAnio, reporteMesAbierto,
                seedBatches, setReporteAnio, setReporteMesAbierto, sinCobrar, ventaLotes,
              }} />}

              {!loading && view === 'tabla' && <TablaView {...{
                categories, compras, decrementos, floraciones, gallerySearch, lotes, openSeedSheet, orders,
                plants, seedBatchesAsItems, setGallerySearch, setPhotoModalIndex, setPhotoModalPlantId,
                setPhotoModalSection, setTableFilter, setTableSort, tableFilters, tableSort, toggleComingSoon,
                toggleIsNew, toggleTableSort, updateDescuentoRapido, updateDisponibleRapido,
                updatePrecioRapido, updateStockRapido, ventaLotes,
              }} />}

              {gruposFotos && createPortal(
                <div style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                  <div style={{ background: '#fbf3e6', borderRadius: 14, padding: 16, width: '100%', maxWidth: 360, maxHeight: '80vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <strong>📲 Fotos listas para enviar</strong>
                    {gruposFotos.map((g, i) => (
                      <button key={i} type="button" onClick={() => enviarGrupoFotos(i)}>
                        {g.enviado ? '✅' : '📤'} Enviar grupo {i + 1} ({g.files.length} fotos)
                      </button>
                    ))}
                    <button type="button" onClick={() => setGruposFotos(null)}>Cerrar</button>
                  </div>
                </div>,
                document.body
              )}
              {!loading && view === 'ingresos' && <IngresosView {...{
                addBulkPhotosToExistingLote, addBulkPhotosToLoteBuilder, addFacturaItem, addLineToLote,
                addSeedBatchPhoto, addToLoteForm, addToLoteId, approvingIds, assignableCategories,
                bulkLoteBuilderPhotoInputRef, cancelEditSbNoteBlock, categories, commitSbNoteText,
                compraDrafts, compraFoto, compraNombre, compras, confirmConvertSeedBatch, currentNoteLoteId,
                currentNoteSeedBatchId, deleteLote, deleteSbNoteBlock, deleteSeedBatch, editingLoteId,
                editingSeedBatchId, facturaData, facturaScanOpen, finishEditingLote, handleAutoFillFromImage,
                handleScanFacturaFile, ingresosCategoria, ingresosDate, ingresosMenuOpen, ingresosSearch,
                ingresosStatus, ingresosSubTab, insertPhotoBlockToLoteNote, insertPhotoBlockToSbNote,
                insertVideoBlockToLoteNote, insertVideoBlockToSbNote, isAnalyzingImage, lineForm, loteAddMode,
                loteBuilderOpen, loteDrafts, loteLinePlantCategory, loteLinePlantSearch, loteLines, loteMethod,
                loteNota, loteNoteBlocks, loteNoteCurrentText, loteNoteModalOpen, loteProveedor, loteStep,
                lotes, markLotePagado, markLoteRecibido, onSbFormPlantChange, openCards, openConvertSeedBatch,
                openLoteNote, openSbNote, plants, removeFacturaItem, removeLastLoteNoteBlock,
                removeLastSbNoteBlock, removeLoteLine, resetSbForm, saveAddToLote, saveEditSbNoteBlock,
                saveFacturaCompra, saveLote, saveLoteNote, saveSbNote, saveSeedBatch, savingAddToLote,
                savingFactura, savingLote, savingLoteNote, savingSbNote, sbConvertForm, sbConvertId, sbForm,
                sbFormFile, sbFormOpen, sbNoteBlocks, sbNoteCurrentText, sbNoteEditIndex, sbNoteEditText,
                sbNoteModalOpen, scanningFactura, seedBatches, sendCompraInvoiceWhatsApp, setAddToLoteForm,
                setAddToLoteId, setBulkCategoryPickerFor, setEditingLoteId, setEditingSeedBatchId,
                setFacturaScanOpen, setIngresosCategoria, setIngresosDate, setIngresosMenuOpen,
                setIngresosSearch, setIngresosStatus, setIngresosSubTab, setLineDraft, setLineForm,
                setLoteAddMode, setLoteBuilderOpen, setLoteDraftField, setLoteLinePlantCategory,
                setLoteLinePlantSearch, setLoteLines, setLoteMethod, setLoteNota, setLoteNoteCurrentText,
                setLoteNoteModalOpen, setLoteProveedor, setLoteStep, setReplanteoForm, setSbConvertForm,
                setSbConvertId, setSbForm, setSbFormFile, setSbFormOpen, setSbNoteCurrentText,
                setSbNoteEditText, setSbNoteModalOpen, shareLoteNote, shareSbNote, sharingNotes,
                startEditSbNoteBlock, toggleCard, toggleCompraFlag, toggleSeedBatchEnVenta,
                updateCompraAnticipo, updateCompraField, updateFacturaField, updateFacturaItem,
                updateSeedBatchField, orders, decrementos, ventaLotes, stockLog,
              }} />}

            </div>
          </div>
      </div>

      {/* ---------- HOJA IMPRIMIBLE DE ETIQUETAS (solo visible al imprimir) ---------- */}
      <div className="print-labels-sheet">
        <div className="label-grid">
          {labelItemsList().filter(p => selectedLabels.has(p.id)).flatMap(p => {
            const qty = Math.max(1, Number(labelQuantities[p.id]) || 1)
            return Array.from({ length: qty }, (_, i) => (
              <div
                key={`${p.id}-${i}`}
                className="label-card"
                style={{ width: '50mm', height: '60mm', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '0.5pt solid #ccc', boxSizing: 'border-box' }}
              >
                <span
                  className="label-name"
                  style={{ background: '#1a2e4a', color: '#fff', fontWeight: 900, textAlign: 'center', padding: '2.5mm 1mm', fontSize: '14pt', lineHeight: 1.1, textTransform: 'uppercase', letterSpacing: '0.5px', textShadow: '1px 1px 0 rgba(0,0,0,0.4)' }}
                >
                  {p.codigo || p.name}
                </span>
                {p.image_url
                  ? <img src={p.image_url} alt={p.name} className="label-photo" style={{ flex: 1, width: '100%', objectFit: 'cover' }} />
                  : <div className="label-photo label-no-img" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Sin foto</div>}
              </div>
            ))
          })}
        </div>
      </div>

      {/* ---------- Revisar cantidades y construir el PDF ---------- */}
      <LabelQtyModal {...{
        clearLabels, closeLabelModal, downloadLabelsPDF, downloadLabelsPPTX, galleryVisibleRef,
        labelBulk, labelItemsList, labelNameQuantities, labelQtyModalOpen, labelQuantities,
        markAllPlacedForSelected, pendingLabelAction, printLabels, requireRealPlantIds,
        selectAllLabels, selectedLabels, setLabelBulk, setLabelNameQuantities, setLabelQtyModalOpen,
        setLabelQuantities, setPendingLabelAction, toggleLabelSelect,
      }} />

      {/* ---------- Modal de Notas (separadas de las plantas) ---------- */}
      <CategoryNoteModal {...{
        cancelEditCategoryNoteBlock, categories, categoryNoteBlocks, categoryNoteCategoryId,
        categoryNoteCurrentText, categoryNoteEditIndex, categoryNoteEditText, categoryNoteModalOpen,
        commitCategoryNoteText, deleteCategoryNoteBlock, editingCategoryNoteId,
        insertPhotoBlockToCategoryNote, insertVideoBlockToCategoryNote, isDictatingCategoryNote,
        removeLastCategoryNoteBlock, saveCategoryNote, saveEditCategoryNoteBlock, savingCategoryNote,
        setCategoryNoteCategoryId, setCategoryNoteCurrentText, setCategoryNoteEditText,
        setCategoryNoteModalOpen, startEditCategoryNoteBlock, toggleCategoryNoteDictation,
      }} />

      {/* ---------- Selector de categoría previo a una carga masiva de fotos ---------- */}
      {bulkCategoryPickerFor && createPortal(
        <div
          className="sub-sheet-overlay"
          onClick={() => { setBulkCategoryPickerFor(null); setBulkCategorySearch('') }}
          style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
        >
          <div className="sub-sheet" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480 }}>
            <div className="sub-sheet-handle" />
            <h4 className="sub-sheet-title">¿Son de una categoría en particular?</h4>
            <div className="sub-sheet-search">
              <span>🔍</span>
              <input
                placeholder="Buscar categoría..."
                value={bulkCategorySearch}
                onChange={e => setBulkCategorySearch(e.target.value)}
              />
            </div>
            <div className="sub-sheet-list" onTouchStart={() => { const a = document.activeElement; if (a && a.tagName === 'INPUT') a.blur() }}>
              <div className="sub-sheet-option" style={{ cursor: 'pointer' }} onClick={() => chooseBulkCategory(null)}>
                🚩 Sin categoría (decidir después)
              </div>
              {assignableCategories()
                .filter(c => c.name.toLowerCase().includes(bulkCategorySearch.trim().toLowerCase()))
                .map(c => (
                  <div key={c.id} className="sub-sheet-option" style={{ cursor: 'pointer' }} onClick={() => chooseBulkCategory(c.id)}>
                    {c.emoji} {c.name}
                  </div>
                ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>

    {/* ---------- Confirmación de borrado (mover a papelera / borrar definitivamente) ---------- */}
    {photoEditorJob && (
      <PhotoEditor
        file={photoEditorJob.file}
        onCancel={() => setPhotoEditorJob(null)}
        onSave={f => { const cb = photoEditorJob.cb; setPhotoEditorJob(null); cb(f) }}
      />
    )}
    {confirmTrash && createPortal(
      <div
        onClick={() => setConfirmTrash(null)}
        style={{ position: 'fixed', inset: 0, zIndex: 4000, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      >
        <div onClick={e => e.stopPropagation()} style={{ background: '#fffdf6', borderRadius: 14, padding: 20, maxWidth: 360, width: '100%', boxShadow: '0 8px 30px rgba(0,0,0,0.3)' }}>
          <h4 style={{ margin: '0 0 8px', color: '#4a3a2a' }}>
            {confirmTrash.mode === 'trash' ? '🗑️ ¿Mover a la papelera?' : '⚠️ ¿Borrar definitivamente?'}
          </h4>
          <p style={{ margin: '0 0 14px', fontSize: 14, color: '#4a3a2a' }}>
            <b>{confirmTrash.plant.name}</b>
            {confirmTrash.mode === 'trash'
              ? ' dejará de verse en la galería y en la tienda. Sus compras, ventas y notas se conservan, y podrás restaurarla desde ☰ → Papelera.'
              : ' se borrará para siempre. Esta acción no se puede deshacer.'}
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => setConfirmTrash(null)} style={{ padding: '10px 16px', borderRadius: 8, border: '1px solid #ccc', background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                const { mode, plant, onSuccess } = confirmTrash
                setConfirmTrash(null)
                if (mode === 'trash') trashPlantNow(plant, onSuccess)
                else purgePlantNow(plant)
              }}
              style={{ padding: '10px 16px', borderRadius: 8, border: 'none', background: '#b03434', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              {confirmTrash.mode === 'trash' ? 'Mover a la papelera' : 'Borrar para siempre'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}

    {/* ---------- Papelera de plantas ---------- */}
    {trashOpen && createPortal(
      <div
        onClick={() => setTrashOpen(false)}
        style={{ position: 'fixed', inset: 0, zIndex: 3500, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
      >
        <div onClick={e => e.stopPropagation()} style={{ background: '#fffdf6', width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', borderRadius: '16px 16px 0 0', padding: 16, boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <h4 style={{ margin: 0, color: '#4a3a2a' }}>🗑️ Papelera ({trashedPlants.length})</h4>
            <button type="button" className="modal-close-btn" onClick={() => setTrashOpen(false)}>✕</button>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#7a7060' }}>
            Al restaurar, la planta vuelve a la galería pero queda oculta de la tienda: vuelve a marcarla para el cliente si la quieres mostrar.
          </p>
          {trashedPlants.length === 0 && <p className="status-msg">La papelera está vacía.</p>}
          {trashedPlants.map(p => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #eee' }}>
              {p.image_url
                ? <img src={p.image_url} alt="" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                : <div style={{ width: 48, height: 48, borderRadius: 8, background: '#eef5e6', flexShrink: 0 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: '#4a3a2a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                <div style={{ fontSize: 12, color: '#7a7060' }}>Borrada el {new Date(p.deleted_at).toLocaleDateString('es')}</div>
              </div>
              <button type="button" onClick={() => restorePlant(p.id)} style={{ padding: '8px 10px', borderRadius: 8, border: 'none', background: '#4a5d3a', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                ♻️ Restaurar
              </button>
              <button type="button" aria-label="Borrar definitivamente" onClick={() => setConfirmTrash({ mode: 'purge', plant: p })} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #b03434', background: '#fff', color: '#b03434', fontWeight: 700, cursor: 'pointer' }}>
                ✕
              </button>
            </div>
          ))}
        </div>
      </div>,
      document.body
    )}

    {/* ---------- Botones flotantes: menú ☰ y volver arriba ⬆ ---------- */}
    {showFloatNav && createPortal(
      <div style={{
        position: 'fixed', right: 14, bottom: 'calc(20px + env(safe-area-inset-bottom, 0px))', zIndex: 1500,
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {!isWideScreen && (
          <button
            type="button"
            aria-label="Abrir menú"
            onClick={() => setHomeMenuOpen(o => !o)}
            style={{
              width: 48, height: 48, borderRadius: '50%', border: `2px solid ${PILL_BORDER}`, background: PILL_BG,
              color: '#4a5d3a', fontSize: 20, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.25)', padding: 0,
            }}
          >
            ☰
          </button>
        )}
        <button
          type="button"
          aria-label="Volver arriba"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' })
            document.documentElement.scrollTop = 0
            document.body.scrollTop = 0
          }}
          style={{
            width: 48, height: 48, borderRadius: '50%', border: 'none', background: '#4a5d3a',
            color: '#fff', fontSize: 22, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.3)', padding: 0,
          }}
        >
          ⬆
        </button>
      </div>,
      document.body
    )}
    </>
  )
}

export default function AdminWithErrorBoundary(props) {
  // Un enlace de tienda (?shared=1) siempre muestra el catálogo del cliente, aunque haya sesión de administrador en este celular.
  if (new URLSearchParams(window.location.search).get('shared') === '1') return <App />
  return (
    <AdminErrorBoundary>
      <Admin {...props} />
    </AdminErrorBoundary>
  )
}
