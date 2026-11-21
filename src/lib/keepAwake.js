// Tiene lo schermo acceso (impedisce la modalità riposo) finché c'è almeno un motivo attivo:
// IA al lavoro, registrazione di un vocale. Usa la Screen Wake Lock API della WebView.
const reasons = new Set()
let lock = null
let wanted = false

async function acquire() {
  if (lock || typeof navigator === 'undefined' || !navigator.wakeLock) return
  try {
    const l = await navigator.wakeLock.request('screen')
    if (!wanted) {
      l.release().catch(() => {})
      return
    }
    lock = l
    l.addEventListener('release', () => {
      if (lock === l) lock = null
    })
  } catch {
    /* non disponibile o negato: si prosegue senza */
  }
}

function release() {
  const l = lock
  lock = null
  if (l) l.release().catch(() => {})
}

function sync() {
  wanted = reasons.size > 0
  if (wanted) acquire()
  else release()
}

// il sistema rilascia il blocco quando l'app va in secondo piano: lo riprendo al ritorno
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wanted) acquire()
  })
}

export function setKeepAwake(reason, on) {
  if (on) reasons.add(reason)
  else reasons.delete(reason)
  sync()
}
