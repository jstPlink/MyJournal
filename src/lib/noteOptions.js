// Opzioni che si possono aggiungere alle note (persone, tag, canzoni, luogo,
// immagini): ognuno sceglie quali tenere. La scelta è salvata sull'ACCOUNT
// (campo `noteOptions` dell'utente), così il diario è uguale su ogni
// dispositivo; in più c'è una copia locale per-utente, che copre il caso in cui
// il server non abbia ancora il campo (migrazione non applicata) e rende la
// scelta immediata.
//
// Il luogo parte SPENTO: per ora è nascosto ovunque (note, diario, filtri,
// impostazioni) e Gemini non lo cerca; si riaccende da Impostazioni → Opzioni
// delle note. I dati dei luoghi già salvati nelle note non vengono toccati.
import { useSyncExternalStore } from 'react'
import { pb } from './pocketbase'

export const NOTE_OPTIONS = [
  { id: 'people', label: 'Persone', icon: 'user', hint: 'Chi c’era con te.' },
  { id: 'tags', label: 'Tag', icon: 'tag', hint: 'Etichette per ritrovare le note.' },
  { id: 'songs', label: 'Canzoni', icon: 'music', hint: 'Una canzone legata alla nota.' },
  { id: 'place', label: 'Luogo', icon: 'map-pin', hint: 'Dove eri (con mappa).' },
  { id: 'images', label: 'Immagini', icon: 'image-plus', hint: 'Foto allegate alla nota.' },
]

export const DEFAULT_NOTE_OPTIONS = {
  people: true,
  tags: true,
  songs: true,
  place: false,
  images: true,
}

const cacheKey = (userId) => `myjournal.noteOptions:${userId || 'anon'}`
const pendingKey = (userId) => `myjournal.noteOptionsPending:${userId || 'anon'}`

function normalize(raw) {
  const out = { ...DEFAULT_NOTE_OPTIONS }
  if (raw && typeof raw === 'object') {
    for (const o of NOTE_OPTIONS) if (typeof raw[o.id] === 'boolean') out[o.id] = raw[o.id]
  }
  return out
}

function readCache(userId) {
  try {
    const v = JSON.parse(localStorage.getItem(cacheKey(userId)) || 'null')
    return v && typeof v === 'object' ? v : null
  } catch {
    return null
  }
}

// Valore corrente: account → copia locale → predefiniti.
function compute() {
  const rec = pb.authStore.record
  const fromAccount = rec?.noteOptions && typeof rec.noteOptions === 'object' ? rec.noteOptions : null
  return normalize(fromAccount || readCache(rec?.id))
}

const listeners = new Set()
let snap = null
function refresh() {
  const next = compute()
  if (!snap || JSON.stringify(snap) !== JSON.stringify(next)) {
    snap = next
    listeners.forEach((fn) => fn())
  }
}
pb.authStore.onChange(refresh)

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function getSnapshot() {
  if (!snap) snap = compute()
  return snap
}

// Per i componenti React: si aggiorna da solo quando la scelta cambia.
export function useNoteOptions() {
  return useSyncExternalStore(subscribe, getSnapshot)
}

// Per il codice che non è un componente (es. Gemini).
export const getNoteOptions = () => getSnapshot()
export const isPlaceEnabled = () => getSnapshot().place

// Salva la scelta (account + copia locale). Non lancia: se il server non ha
// ancora il campo resta valida la copia locale.
export async function saveNoteOptions(next) {
  const value = normalize(next)
  const id = pb.authStore.record?.id
  try {
    localStorage.setItem(cacheKey(id), JSON.stringify(value))
  } catch {
    // niente memoria locale
  }
  snap = null
  refresh()
  listeners.forEach((fn) => fn())
  if (!id) return value
  try {
    await pb.collection('users').update(id, { noteOptions: value })
  } catch {
    // vedi sopra
  }
  return value
}

// Nuovo account: la schermata di scelta compare al primo accesso.
export function markNoteOptionsPending(userId) {
  try {
    localStorage.setItem(pendingKey(userId), '1')
  } catch {
    // niente memoria locale
  }
}
export function isNoteOptionsPending(userId) {
  try {
    return localStorage.getItem(pendingKey(userId)) === '1'
  } catch {
    return false
  }
}
export function clearNoteOptionsPending(userId) {
  try {
    localStorage.removeItem(pendingKey(userId))
  } catch {
    // niente memoria locale
  }
}
