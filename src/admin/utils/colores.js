import { urlParaCanvas } from './imagenes'

// ---------- Color de las plantas (detección automática a partir de la foto) ----------
// Orden = orden en que se muestran los chips y en que se ordena "por color".
const PLANT_COLORS = [
  { name: 'Blanca',   rgb: [245, 243, 238] },
  { name: 'Crema',    rgb: [240, 232, 190] },
  { name: 'Amarilla', rgb: [245, 205, 40] },
  { name: 'Durazno',  rgb: [248, 198, 150] },
  { name: 'Naranja',  rgb: [242, 110, 40] },
  { name: 'Coral',    rgb: [240, 100, 100] },
  { name: 'Rosada',   rgb: [243, 165, 185] },
  { name: 'Magenta',  rgb: [210, 40, 140] },
  { name: 'Roja',     rgb: [210, 30, 35] },
  { name: 'Vino',     rgb: [150, 15, 65] },
  { name: 'Lavanda',  rgb: [200, 150, 215] },
  { name: 'Morada',   rgb: [130, 40, 150] },
  { name: 'Bicolor',  rgb: null },
]

// Chips de color: los fijos + los que escribiste a mano (cualquier nombre), solo los que tienen plantas.
const chipsColor = (counts, sel) => [
  ...PLANT_COLORS,
  ...Object.keys(counts).filter(n => !PLANT_COLORS.some(c => c.name === n)).sort((a, b) => a.localeCompare(b, 'es')).map(n => ({ name: n })),
].filter(c => counts[c.name] || sel === c.name)

const colorIndex = name => { const i = PLANT_COLORS.findIndex(c => c.name === name); return i === -1 ? 999 : i }

function colorDotStyle(name, size = 12) {
  const c = PLANT_COLORS.find(x => x.name === name)
  const base = { display: 'inline-block', width: size, height: size, borderRadius: '50%', border: '1px solid rgba(0,0,0,0.25)', flexShrink: 0 }
  if (!c) return { ...base, background: '#ddd' }
  if (!c.rgb) return { ...base, background: 'linear-gradient(90deg, #fff 50%, #D2288C 50%)' }
  return { ...base, background: `rgb(${c.rgb.join(',')})` }
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return [h, max === 0 ? 0 : d / max, max]
}

function rgbToLab(r, g, b) {
  const lin = c => { c /= 255; return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92 }
  const R = lin(r), G = lin(g), B = lin(b)
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const fx = f(x), fy = f(y), fz = f(z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

const COLOR_PROTOS = PLANT_COLORS.filter(c => c.rgb).map(c => ({ name: c.name, lab: rgbToLab(...c.rgb) }))

function loadImageForColor(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo cargar la foto'))
    img.src = urlParaCanvas(url)
  })
}

// Mira el centro de la foto (donde está la flor), ignora hojas / tierra / sombras y
// asigna cada píxel al color más cercano de la lista. Devuelve el color dominante,
// o null si no encuentra flor clara.
async function detectColorFromUrl(url) {
  const img = await loadImageForColor(url)
  const S = 64
  const canvas = document.createElement('canvas')
  canvas.width = S; canvas.height = S
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const w = img.naturalWidth, h = img.naturalHeight
  const side = Math.min(w, h) * 0.6
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, S, S)
  const data = ctx.getImageData(0, 0, S, S).data
  return classifyColorPixels(data, S)
}

// Parte pura (sin DOM): recibe los píxeles RGBA de la zona central y devuelve el color.
function classifyColorPixels(data, S) {
  const votes = {}
  let valid = 0
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const [hh, sat, val] = rgbToHsv(r, g, b)
    if (val < 0.18) continue                                            // sombras muy oscuras
    if (hh > 65 && hh < 170 && sat > 0.18) continue                     // hojas
    if (hh >= 10 && hh <= 45 && sat >= 0.25 && sat <= 0.8 && val < 0.5) continue // tierra
    if (sat < 0.1 && val < 0.6) continue                                // gris/sombra
    const lab = rgbToLab(r, g, b)
    let best = null, bestD = Infinity
    for (const p of COLOR_PROTOS) {
      const dL = lab[0] - p.lab[0], da = lab[1] - p.lab[1], db = lab[2] - p.lab[2]
      const d = dL * dL * 0.5 + da * da + db * db // la luz pesa menos: las fotos varían de exposición
      if (d < bestD) { bestD = d; best = p.name }
    }
    votes[best] = (votes[best] || 0) + 1
    valid++
  }
  if (valid < S * S * 0.04) return null
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1])
  const [topName] = ranked[0]
  // Bicolor: parte blanca/crema + parte de color intenso (el amarillo de la garganta no cuenta).
  const share = n => (votes[n] || 0) / valid
  const neutralShare = share('Blanca') + share('Crema')
  const intenseShare = ['Magenta', 'Vino', 'Roja', 'Morada', 'Naranja', 'Coral'].reduce((a, n) => a + share(n), 0)
  if (topName !== 'Amarilla' && neutralShare >= 0.12 && intenseShare >= 0.15) return 'Bicolor'
  // Casi todo blanco/crema (con sombras que lo tiñen de durazno/rosa): se queda en el neutro que más pesa.
  if (neutralShare >= 0.4 && intenseShare < 0.15) return share('Crema') > share('Blanca') ? 'Crema' : 'Blanca'
  return topName
}

export { PLANT_COLORS, chipsColor, colorIndex, colorDotStyle, rgbToHsv, rgbToLab, COLOR_PROTOS, loadImageForColor, detectColorFromUrl, classifyColorPixels }
