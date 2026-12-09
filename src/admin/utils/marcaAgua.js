import { urlParaCanvas } from './imagenes'

// Plantas que se numeran ("Epidendrum 5"): si escribes la base ("Epidendrum"), dice cuál es el último número y cuál toca.
// ---------- Marca de agua: fotos guardadas solo en este celular (IndexedDB), sin usar espacio de la app ----------
const MW_DB = 'diamantev-marca-agua'

function mwOpenDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MW_DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore('fotos', { keyPath: 'id' }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function mwGetAll() {
  const db = await mwOpenDb()
  return new Promise((resolve, reject) => {
    const r = db.transaction('fotos', 'readonly').objectStore('fotos').getAll()
    r.onsuccess = () => resolve(r.result || [])
    r.onerror = () => reject(r.error)
  })
}

async function mwPut(item) {
  const db = await mwOpenDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fotos', 'readwrite')
    tx.objectStore('fotos').put(item)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function mwDelete(id) {
  const db = await mwOpenDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fotos', 'readwrite')
    tx.objectStore('fotos').delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

// Reduce la foto (máx. 1600 px) antes de guardarla
async function mwReducir(file, max = 1600) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))
  } finally { URL.revokeObjectURL(url) }
}

const MW_MAX = 10

// Marca de agua "DIAMANTEV" grabada dentro de la imagen (diagonal y repetida, difícil de recortar)
function drawWatermark(ctx, w, h) {
  const fontSize = Math.max(18, Math.round(Math.min(w, h) / 11))
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  ctx.globalAlpha = 0.28
  ctx.font = `900 ${fontSize}px Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = Math.max(1, fontSize / 22)
  ctx.translate(w / 2, h / 2)
  ctx.rotate(-Math.PI / 6)
  const stepX = fontSize * 7
  const stepY = fontSize * 3.2
  const diag = Math.sqrt(w * w + h * h)
  let row = 0
  for (let y = -diag / 2; y <= diag / 2; y += stepY) {
    const offset = (row % 2) * (stepX / 2)
    for (let x = -diag / 2 - stepX; x <= diag / 2 + stepX; x += stepX) {
      ctx.strokeText('DIAMANTEV', x + offset, y)
      ctx.fillText('DIAMANTEV', x + offset, y)
    }
    row++
  }
  ctx.restore()
}

// Recibe una imagen (Blob) y devuelve un JPG con la marca de agua puesta (o null si falla)
async function watermarkBlob(blob) {
  try {
    const objUrl = URL.createObjectURL(blob)
    const img = await loadImageEl(objUrl)
    URL.revokeObjectURL(objUrl)
    if (!img) return null
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
    const w = Math.round(img.width * scale)
    const h = Math.round(img.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, w, h)
    drawWatermark(ctx, w, h)
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  } catch {
    return null
  }
}

async function loadImageEl(url) {
  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = urlParaCanvas(url)
  })
}

async function buildCaptionedPhoto(url, name, subtitulo = '') {
  const img = await loadImageEl(url)
  if (!img) return null
  const width = 720
  const captionH = subtitulo ? 116 : 80
  const imgH = img.height * (width / img.width)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = imgH + captionH
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, width, imgH)
  drawWatermark(ctx, width, imgH)
  ctx.fillStyle = '#1a2e4a'
  ctx.fillRect(0, imgH, width, captionH)
  ctx.fillStyle = '#fff'
  ctx.font = '900 36px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (subtitulo) {
    ctx.fillText(name.toUpperCase(), width / 2, imgH + 38)
    ctx.font = '600 28px Georgia, serif'
    ctx.fillStyle = '#e8dfc8'
    ctx.fillText(subtitulo, width / 2, imgH + 82)
  } else {
    ctx.fillText(name.toUpperCase(), width / 2, imgH + captionH / 2)
  }
  return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
}

async function urlToFile(url) {
  try {
    const res = await fetch(url)
    const blob = await res.blob()
    const name = url.split('/').pop().split('?')[0]
    if (blob.type.startsWith('image/')) {
      const marked = await watermarkBlob(blob)
      if (!marked) return null
      return new File([marked], name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
    }
    return new File([blob], name, { type: blob.type })
  } catch {
    return null
  }
}

export { MW_DB, mwOpenDb, mwGetAll, mwPut, mwDelete, mwReducir, MW_MAX, drawWatermark, watermarkBlob, loadImageEl, buildCaptionedPhoto, urlToFile }
