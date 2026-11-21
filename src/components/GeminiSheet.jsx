import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import PhoneShell from './PhoneShell'
import MobileTopBar from './MobileTopBar'
import Icon from './Icon'
import { useBackClose } from '../hooks/useBack'
import GeminiWait from './GeminiWait'
import VoiceRecordButton from './VoiceRecordButton'
import {
  cleanupNoteText,
  writeNoteText,
  refineText,
  describeGeminiError,
  saveGeminiCustomInstructions,
} from '../lib/gemini'
import { plainText, describeError } from '../lib/notes'
import { haptic } from '../lib/haptics'

// Dialog per le funzioni IA (Gemini) su una nota: ripulire/sintetizzare il
// testo esistente, o scrivere un nuovo contenuto da zero seguendo delle
// indicazioni. Una volta ottenuto un risultato, si può chiedere una piccola
// correzione invece di dover tornare indietro e riscrivere tutto: la
// richiesta si aggiunge alla stessa conversazione (vedi `history`,
// refineText in lib/gemini.js), che tiene il contesto di indicazioni +
// risposta precedente.
export default function GeminiSheet({
  open,
  onClose,
  apiKey,
  content,
  onReplaceContent,
  customInstructions,
}) {
  const [mode, setMode] = useState('menu') // menu | clean | write
  const [loading, setLoading] = useState(false)
  const [retry, setRetry] = useState(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  const [history, setHistory] = useState(null)
  const [instructions, setInstructions] = useState('')
  const [correction, setCorrection] = useState('')

  const [customText, setCustomText] = useState(customInstructions || '')
  const [savingCustom, setSavingCustom] = useState(false)
  const [customStatus, setCustomStatus] = useState(null)
  const [customOpen, setCustomOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setMode('menu')
    setLoading(false)
    setRetry(null)
    setError('')
    setPreview('')
    setHistory(null)
    setInstructions('')
    setCorrection('')
    setCustomText(customInstructions || '')
    setCustomStatus(null)
    setCustomOpen(false)
  }, [open, customInstructions])

  useBackClose(open, onClose)
  if (!open) return null

  const ready = Boolean(apiKey)
  const plain = plainText(content)

  async function saveCustomText() {
    setSavingCustom(true)
    setCustomStatus(null)
    try {
      await saveGeminiCustomInstructions(customText)
      setCustomStatus({ ok: true, message: 'Salvato.' })
    } catch (err) {
      setCustomStatus({ ok: false, message: describeError(err) })
    } finally {
      setSavingCustom(false)
    }
  }

  async function runClean() {
    setLoading(true)
    setRetry(null)
    setError('')
    try {
      const result = await cleanupNoteText(
        apiKey,
        plain,
        (attempt, maxAttempts, model) => setRetry({ attempt, maxAttempts, model }),
        customText,
      )
      setPreview(result.text)
      setHistory(result.history)
    } catch (err) {
      setError(describeGeminiError(err))
    } finally {
      setLoading(false)
      setRetry(null)
    }
  }

  async function runWrite() {
    if (!instructions.trim()) return
    setLoading(true)
    setRetry(null)
    setError('')
    try {
      const result = await writeNoteText(
        apiKey,
        instructions.trim(),
        customText,
        (attempt, maxAttempts, model) => setRetry({ attempt, maxAttempts, model }),
      )
      setPreview(result.text)
      setHistory(result.history)
    } catch (err) {
      setError(describeGeminiError(err))
    } finally {
      setLoading(false)
      setRetry(null)
    }
  }

  async function runCorrection() {
    if (!correction.trim() || !history) return
    setLoading(true)
    setRetry(null)
    setError('')
    try {
      const result = await refineText(
        apiKey,
        history,
        correction.trim(),
        (attempt, maxAttempts, model) => setRetry({ attempt, maxAttempts, model }),
      )
      setPreview(result.text)
      setHistory(result.history)
      setCorrection('')
    } catch (err) {
      setError(describeGeminiError(err))
    } finally {
      setLoading(false)
      setRetry(null)
    }
  }

  function applyPreview() {
    onReplaceContent(preview)
    onClose()
  }

  function goMenu() {
    setMode('menu')
    setError('')
    setPreview('')
    setHistory(null)
    setCorrection('')
  }

  const isPhone =
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches

  const titleByMode = mode === 'clean' ? 'Ripulisci' : mode === 'write' ? "Scrivi con l'IA" : 'Gemini'
  const inWriteForm = mode === 'write' && !preview
  const inPreview = (mode === 'clean' || mode === 'write') && Boolean(preview) && !loading

  // «indietro»: dal sotto-menu torna al menu, dal menu chiude
  const goBackOrClose = () => {
    haptic()
    if (mode !== 'menu') goMenu()
    else onClose()
  }

  // Foglio di carta con le due linguette di nastro, come la nota
  const paper = (children, extra = '') => (
    <div className={'ne-sheet gm-paper ' + extra}>
      <span className="ne-tape ne-tape-a" aria-hidden="true" />
      <span className="ne-tape ne-tape-b" aria-hidden="true" />
      {children}
    </div>
  )

  const customBlock = (
    <div className="gms-instructions">
      <button type="button" onClick={() => setCustomOpen((v) => !v)} className="gms-instructions-label">
        <Icon name="edit" size={13} />
        Istruzioni per le note
        <Icon
          name="chevron-right"
          size={12}
          className={'gms-instructions-chev' + (customOpen ? ' open' : '')}
        />
      </button>
      {customOpen && (
        <>
          <textarea
            rows={6}
            placeholder='Es. "scrivi in tono ironico" oppure "non menzionare mai il lavoro a meno che non sia esplicito"'
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            className="gms-field"
          />
          {customStatus && (
            <p className={'text-xs ' + (customStatus.ok ? 'text-save-dark' : 'text-delete-dark')}>
              {customStatus.message}
            </p>
          )}
          <button
            type="button"
            onClick={saveCustomText}
            disabled={savingCustom}
            className="gms-instructions-save"
          >
            {savingCustom ? 'Salvo…' : 'Salva istruzioni'}
          </button>
        </>
      )}
    </div>
  )

  let body = null
  if (!ready) {
    body = (
      <p className="gms-empty">Configura una chiave API Gemini in Profilo per usare queste funzioni.</p>
    )
  } else if (mode === 'menu') {
    body = (
      <div className="gm-opts">
        <button
          type="button"
          onClick={() => {
            haptic()
            setMode('clean')
            runClean()
          }}
          disabled={!plain.trim()}
          className="gm-opt"
        >
          <span className="gm-opt-icon">
            <Icon name="check" size={20} strokeWidth={2.6} />
          </span>
          <span className="gm-opt-text">
            <b>Ripulisci e sintetizza</b>
            <span>Corregge e rende più scorrevole il testo della nota.</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            haptic()
            setMode('write')
          }}
          className="gm-opt"
        >
          <span className="gm-opt-icon">
            <Icon name="edit" size={20} strokeWidth={2.6} />
          </span>
          <span className="gm-opt-text">
            <b>Scrivi con l'IA</b>
            <span>Genera un nuovo contenuto da delle indicazioni.</span>
          </span>
        </button>
      </div>
    )
  } else if (inWriteForm) {
    body = (
      <div className="gm-stack">
        <p className="gm-hint">Descrivi cosa scrivere: Gemini genererà il testo della nota.</p>
        {paper(
          <textarea
            autoFocus
            placeholder="Es. una giornata di mare con amici, tono leggero…"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="ne-body ngp-text"
          />,
          'gm-paper-write',
        )}
        <VoiceRecordButton
          fab={isPhone}
          apiKey={apiKey}
          disabled={loading}
          onTranscribed={(text) =>
            setInstructions((p) => (p.trim() ? `${p.trim()} ${text}` : text))
          }
        />
        {!isPhone && (
          <button
            type="button"
            disabled={!instructions.trim() || loading}
            onClick={runWrite}
            className="gm-pill primary"
          >
            <Icon name="check" size={16} strokeWidth={2.8} />
            {loading ? 'Scrivo…' : 'Genera'}
          </button>
        )}
        {customBlock}
      </div>
    )
  } else if ((mode === 'clean' || mode === 'write') && loading) {
    body = <GeminiWait big retry={retry} />
  } else if (inPreview) {
    body = (
      <div className="gm-stack">
        <p className="gm-hint">Anteprima del nuovo testo</p>
        {paper(<p className="ne-body gm-preview-text">{preview}</p>)}
        <button type="button" onClick={applyPreview} className="gm-pill primary">
          <Icon name="check" size={16} strokeWidth={2.8} />
          Sostituisci il contenuto della nota
        </button>

        <div className="gm-corr">
          <p className="gm-hint">
            Non ti convince del tutto? Chiedi una piccola correzione: Gemini la applica a questo stesso
            testo, senza ripartire da zero.
          </p>
          {paper(
            <textarea
              rows={3}
              placeholder='Es. "accorcialo" oppure "aggiungi che eravamo anche al mare"'
              value={correction}
              onChange={(e) => setCorrection(e.target.value)}
              className="ne-body ngp-text gm-corr-text"
            />,
            'gm-paper-corr',
          )}
          <button
            type="button"
            disabled={!correction.trim()}
            onClick={runCorrection}
            className="gm-pill"
          >
            <Icon name="edit" size={15} strokeWidth={2.6} />
            Correggi
          </button>
        </div>
      </div>
    )
  }

  // Telefono: pagina intera, stessa estetica della nota (barra alta di cartoncino,
  // foglio con nastri, pulsanti tondi). La spunta in alto a destra genera / sostituisce.
  if (isPhone && mode !== 'menu' && ready) {
    const canGenerate = inWriteForm && instructions.trim() && !loading
    return createPortal(
      <div className="ngp-page gm-page">
        <PhoneShell>
          <MobileTopBar className="mtop-note">
            <div className="mtop-row1">
              <button
                type="button"
                onClick={goBackOrClose}
                className="mchev"
                title={mode === 'menu' ? 'Chiudi' : 'Indietro'}
                aria-label={mode === 'menu' ? 'Chiudi' : 'Indietro'}
              >
                <Icon name={mode === 'menu' ? 'x' : 'chevron-left'} size={19} strokeWidth={2.8} />
              </button>
              <span className="mtop-year">{titleByMode}</span>
              {inWriteForm || inPreview ? (
                <button
                  type="button"
                  disabled={inWriteForm ? !canGenerate : false}
                  onClick={inWriteForm ? runWrite : applyPreview}
                  title={inWriteForm ? 'Genera' : 'Sostituisci il contenuto della nota'}
                  aria-label={inWriteForm ? 'Genera' : 'Sostituisci il contenuto della nota'}
                  className="mcircle-action save"
                >
                  <Icon name="check" size={19} strokeWidth={2.8} />
                </button>
              ) : (
                <span className="gm-top-spacer" aria-hidden="true" />
              )}
            </div>
          </MobileTopBar>
          <main className="mnote-main anim-page ngp-main flex flex-1 flex-col px-4 py-4">
            {body}
            {error && <p className="gms-error">{error}</p>}
          </main>
        </PhoneShell>
      </div>,
      document.body,
    )
  }

  return (
    <div className="ncs-backdrop" onClick={onClose}>
      <div className="ncs-sheet gms-sheet gms-readable" onClick={(e) => e.stopPropagation()}>
        <span className="ncs-tape a" aria-hidden="true" />
        <span className="ncs-tape b" aria-hidden="true" />

        <div className="ncs-head">
          <div className="flex items-center gap-2">
            {mode !== 'menu' && (
              <button type="button" onClick={() => {
                  haptic()
                  goMenu()
                }}
                className="gms-chev" title="Indietro" aria-label="Indietro">
                <Icon name="chevron-left" size={15} strokeWidth={2.8} />
              </button>
            )}
          </div>
          <button type="button" onClick={onClose} className="gms-chev" title="Chiudi" aria-label="Chiudi">
            <Icon name="x" size={15} strokeWidth={2.8} />
          </button>
        </div>

        <div className="gms-body">
          {!ready ? (
            <p className="gms-empty">
              Configura una chiave API Gemini in Profilo per usare queste
              funzioni.
            </p>
          ) : mode === 'menu' ? (
            <div className="ncs-options">
              <button
                type="button"
                onClick={() => {
                  setMode('clean')
                  runClean()
                }}
                disabled={!plain.trim()}
                className="ncs-option"
              >
                <span className="ncs-opt-icon paper">
                  <Icon name="check" size={17} />
                </span>
                <span className="ncs-opt-text">
                  <b>Ripulisci e sintetizza</b>
                  <span>Corregge e rende più scorrevole il testo della nota.</span>
                </span>
              </button>
              <button type="button" onClick={() => setMode('write')} className="ncs-option">
                <span className="ncs-opt-icon paper">
                  <Icon name="edit" size={17} />
                </span>
                <span className="ncs-opt-text">
                  <b>Scrivi con l'IA</b>
                  <span>Genera un nuovo contenuto da delle indicazioni.</span>
                </span>
              </button>
            </div>
          ) : mode === 'write' && !preview ? (
            <div className="gms-stack">
              <p className="gms-hint">
                Descrivi cosa scrivere: Gemini genererà il testo della nota.
              </p>
              <textarea
                autoFocus
                rows={7}
                placeholder="Es. una giornata di mare con amici, tono leggero…"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="gms-field gms-field-lg"
              />
              <VoiceRecordButton
                apiKey={apiKey}
                disabled={loading}
                onTranscribed={(text) =>
                  setInstructions((p) => (p.trim() ? `${p.trim()} ${text}` : text))
                }
              />
              <button
                type="button"
                disabled={!instructions.trim() || loading}
                onClick={runWrite}
                className="gms-cta"
              >
                {loading ? 'Scrivo…' : 'Genera'}
              </button>

              <div className="gms-instructions">
                <button
                  type="button"
                  onClick={() => setCustomOpen((v) => !v)}
                  className="gms-instructions-label"
                >
                  <Icon name="edit" size={13} />
                  Istruzioni per le note
                  <Icon
                    name="chevron-right"
                    size={12}
                    className={'gms-instructions-chev' + (customOpen ? ' open' : '')}
                  />
                </button>
                {customOpen && (
                  <>
                    <textarea
                      rows={6}
                      placeholder='Es. "scrivi in tono ironico" oppure "non menzionare mai il lavoro a meno che non sia esplicito"'
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      className="gms-field"
                    />
                    {customStatus && (
                      <p
                        className={
                          'text-xs ' +
                          (customStatus.ok ? 'text-save-dark' : 'text-delete-dark')
                        }
                      >
                        {customStatus.message}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={saveCustomText}
                      disabled={savingCustom}
                      className="gms-instructions-save"
                    >
                      {savingCustom ? 'Salvo…' : 'Salva istruzioni'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (mode === 'clean' || mode === 'write') && loading ? (
            <GeminiWait retry={retry} />
          ) : (mode === 'clean' || mode === 'write') && preview ? (
            <div className="gms-stack">
              <p className="gms-label">Anteprima</p>
              <p className="gms-preview">{preview}</p>
              <button type="button" onClick={applyPreview} className="gms-cta">
                Sostituisci il contenuto della nota
              </button>

              <div className="gms-correction">
                <p className="gms-hint">
                  Non ti convince del tutto? Chiedi una piccola correzione:
                  Gemini la applica a questo stesso testo, senza ripartire da
                  zero.
                </p>
                <textarea
                  rows={3}
                  placeholder='Es. "accorcialo" oppure "aggiungi che eravamo anche al mare"'
                  value={correction}
                  onChange={(e) => setCorrection(e.target.value)}
                  className="gms-field"
                />
                <button
                  type="button"
                  disabled={!correction.trim()}
                  onClick={runCorrection}
                  className="gms-cta gms-cta-secondary"
                >
                  Correggi
                </button>
              </div>
            </div>
          ) : null}

          {error && <p className="gms-error">{error}</p>}
        </div>
      </div>
    </div>
  )
}
