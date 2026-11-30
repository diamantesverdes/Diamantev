import { createClient } from '@supabase/supabase-js'

// Limpia la dirección de Supabase: si quedó con "/rest/v1", "/storage/v1" o barras al final (error común al copiarla),
// se corrige sola. Con una dirección mal escrita, Supabase responde "Invalid path specified in request URL".
const limpiarUrl = u => String(u || '').trim().replace(/\/(rest|storage|auth)\/v1\/?.*$/, '').replace(/\/+$/, '')
const limpiarClave = k => String(k || '').trim()

// Proyecto 1: datos (tablas) + login
export const supabase = createClient(
  limpiarUrl(import.meta.env.VITE_SUPABASE_URL),
  limpiarClave(import.meta.env.VITE_SUPABASE_ANON_KEY)
)

// Proyecto 2: solo almacenamiento de fotos y videos
export const supabaseStorage = createClient(
  limpiarUrl(import.meta.env.VITE_SUPABASE_STORAGE_URL),
  limpiarClave(import.meta.env.VITE_SUPABASE_STORAGE_ANON_KEY)
)
