import { supabaseStorage } from '../../supabaseClient'

// Las fotos que se dibujan en un canvas (factura en foto, etiquetas, detección de color) se piden con CORS.
// Si la app ya guardó esa misma foto como respuesta "opaca" (porque se mostró antes en una <img>),
// la petición con CORS falla y esa foto sale en blanco. Con un parámetro extra se pide como foto aparte.
function urlParaCanvas(url) {
  const u = String(url || '')
  if (!/^https?:\/\//i.test(u)) return url
  return u + (u.includes('?') ? '&' : '?') + 'cors=1'
}

// Reduce el tamaño de la foto antes de subirla, para que el escaneo con IA
// sea rápido y no se corte la conexión con fotos pesadas del celular.
function resizeImageForUpload(file, maxDim = 1600, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round(height * (maxDim / width))
          width = maxDim
        } else {
          width = Math.round(width * (maxDim / height))
          height = maxDim
        }
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        blob => {
          if (blob) resolve(blob)
          else reject(new Error('No se pudo comprimir la imagen'))
        },
        'image/jpeg',
        quality
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No se pudo cargar la imagen'))
    }
    img.src = url
  })
}

// Reduce las fotos antes de subirlas (ahorra el almacenamiento de Supabase): máx. 1600 px de lado, WebP (o JPG) al 82 %.
// Los videos, GIF y cualquier archivo que no sea foto se suben tal cual; si la foto comprimida no pesa menos, se sube la original.
async function comprimirImagen(file, maxLado = 1600, calidad = 0.82, mismoFormato = false) {
  try {
    if (!file || !file.type || !file.type.startsWith('image/') || /gif|svg/i.test(file.type)) return file
    let bmp = null
    try { bmp = await createImageBitmap(file) } catch (e) { bmp = null }
    let w, h, fuente
    if (bmp) { w = bmp.width; h = bmp.height; fuente = bmp } else {
      const url = URL.createObjectURL(file)
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
      w = img.naturalWidth; h = img.naturalHeight; fuente = img
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    }
    const escala = Math.min(1, maxLado / Math.max(w, h))
    const cw = Math.max(1, Math.round(w * escala)), ch = Math.max(1, Math.round(h * escala))
    const canvas = document.createElement('canvas')
    canvas.width = cw; canvas.height = ch
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, cw, ch)
    ctx.drawImage(fuente, 0, 0, cw, ch)
    if (bmp && bmp.close) bmp.close()
    let blob, ext
    if (mismoFormato) {
      // Para optimizar fotos viejas sin cambiar su formato (así nada que dependa de la extensión se rompe)
      const t = /png/i.test(file.type) ? 'image/png' : /webp/i.test(file.type) ? 'image/webp' : 'image/jpeg'
      blob = await new Promise(r => canvas.toBlob(r, t, calidad))
      ext = t === 'image/png' ? 'png' : t === 'image/webp' ? 'webp' : 'jpg'
    } else {
      blob = await new Promise(r => canvas.toBlob(r, 'image/webp', calidad))
      ext = 'webp'
      if (!blob || blob.type !== 'image/webp') {
        blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', calidad))
        ext = 'jpg'
      }
    }
    if (!blob || blob.size >= file.size) return file
    const nombre = (file.name || 'foto').replace(/\.[^.]+$/, '') + '.' + ext
    return new File([blob], nombre, { type: blob.type })
  } catch (e) {
    return file
  }
}

async function uploadImage(originalFile, bucket = 'plant-photos') {
  const file = await comprimirImagen(originalFile)
  // La extensión se limpia: algunas fotos del celular vienen sin extensión o con espacios, tildes, dos puntos, etc. en el nombre,
  // y eso hacía fallar la subida con "Invalid path specified in request URL".
  const extPorTipo = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }
  const partesNombre = String(file.name || '').split('.')
  let ext = partesNombre.length > 1 ? partesNombre.pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) : ''
  if (!ext) ext = extPorTipo[file.type] || 'jpg'
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
  const { error } = await supabaseStorage.storage.from(bucket).upload(fileName, file)
  if (error) { alert('Error al subir el archivo: ' + error.message); return null }
  const { data } = supabaseStorage.storage.from(bucket).getPublicUrl(fileName)
  return data.publicUrl
}

async function urlToDataURL(url) {
  const res = await fetch(url)
  const blob = await res.blob()
  return await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// Descarga la foto y la convierte a JPEG (máx. 900 px) para que PowerPoint la acepte siempre (webp, heic, fotos enormes...)
async function urlToJpegDataURL(url, maxSide = 900) {
  const res = await fetch(url)
  const blob = await res.blob()
  const bmp = await createImageBitmap(blob)
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  if (bmp.close) bmp.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

function safeFileName(str, fallback) {
  const clean = (str || fallback || 'archivo').toString().trim().replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '-')
  return clean || fallback || 'archivo'
}

function extFromUrl(url) {
  const match = (url || '').split('?')[0].match(/\.([a-zA-Z0-9]+)$/)
  return match ? match[1] : 'jpg'
}

export { urlParaCanvas, resizeImageForUpload, comprimirImagen, uploadImage, urlToDataURL, urlToJpegDataURL, safeFileName, extFromUrl }
