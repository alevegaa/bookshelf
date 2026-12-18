import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Square, X } from 'lucide-react'
import { speechChunks } from '../../electron/readerTools'
import type { ControlsRef, SpokenPage } from './model'

const speeds = [.75, 1, 1.25, 1.5, 1.75, 2]
const storageKey = 'bookshelf.narration'
function preferences() {
  try {
    const pref = JSON.parse(localStorage.getItem(storageKey) || '{}')
    return {uri: typeof pref.uri === 'string' ? pref.uri as string : '', rate:speeds.includes(pref.rate) ? Number(pref.rate) : 1}
  } catch { return {uri:'', rate:1} }
}

export function useNarration(enabled: boolean, controls: ControlsRef) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [prefs, setPrefs] = useState(preferences)
  const [status, setStatus] = useState<'idle'|'playing'|'paused'>('idle')
  const [message, setMessage] = useState('')
  const [fragment, setFragment] = useState('')
  const generation = useRef(0)
  const timer = useRef<number>()
  const speaking = useRef<SpeechSynthesisUtterance>()
  const continuation = useRef<() => void>()
  const paused = useRef(false)
  const player = useRef<HTMLAudioElement>()
  const fallbackVoice = useRef<string>()
  const generating = useRef(false)
  const releaseAudio = () => {
    const audio = player.current
    if (!audio) return
    player.current = undefined
    audio.onended = audio.onerror = null
    audio.pause()
    URL.revokeObjectURL(audio.src)
    audio.removeAttribute('src')
  }
  const engine = enabled ? window.speechSynthesis : undefined
  const voice = voices.find(voice => voice.voiceURI === prefs.uri) ?? voices[0]
  const cancel = () => {
    generation.current++
    clearTimeout(timer.current)
    continuation.current = undefined
    releaseAudio()
    if (generating.current) void window.bookshelf?.cancelVoice?.().catch(() => {})
    generating.current = false
    if (speaking.current) engine?.cancel()
    if (paused.current) engine?.resume()
    paused.current = false
    speaking.current = undefined
  }
  useEffect(() => {
    if (!engine) return
    const load = () => {
      const rank = (v: SpeechSynthesisVoice) => /^es[-_]ES$/i.test(v.lang) ? 0 : /^es/i.test(v.lang) ? 1 : v.default ? 2 : 3
      setVoices(engine.getVoices().filter(v => v.localService).sort((a,b) => rank(a) - rank(b)))
    }
    load()
    engine.addEventListener('voiceschanged', load)
    return () => { engine.removeEventListener('voiceschanged', load); cancel() }
  }, [engine])

  const stop = (feedback = '') => {
    cancel()
    setStatus('idle')
    setFragment('')
    setMessage(feedback)
  }
  const configure = (patch: Partial<typeof prefs>) => {
    const next = {...prefs, ...patch}
    setPrefs(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Optional preferences */ }
  }
  const pause = () => {
    paused.current = true
    if (speaking.current) engine?.pause()
    player.current?.pause()
    setStatus('paused')
  }
  const resume = () => {
    paused.current = false
    setStatus('playing')
    if (speaking.current) engine?.resume()
    const audio = player.current
    if (audio) void audio.play().catch(() => {
      if (player.current === audio && !paused.current) stop('No se pudo reanudar la voz.')
    })
    const next = continuation.current
    continuation.current = undefined
    next?.()
  }
  const start = (selection?: string) => {
    if (!engine || !voice) return
    cancel()
    const token = generation.current
    setMessage('')
    setStatus('playing')
    const step = (action: () => void) => {
      if (token !== generation.current) return
      if (paused.current) continuation.current = action
      else action()
    }
    const fail = () => stop('No se pudo leer con esta voz. Prueba otra voz local.')
    const speak = (chunks: string[], page?: SpokenPage, skipped = 0) => {
      if (page && controls.current.pageKey?.() !== page.key) return stop('La página ha cambiado. Puedes volver a iniciar la lectura.')
      const text = chunks.shift()
      if (!text) {
        if (!page || page.atEnd) return stop(!page ? 'Fin del fragmento.' : 'Fin del libro.')
        if (skipped >= 5) return stop('No se encontró texto en estas páginas.')
        setFragment('Pasando página…')
        controls.current.next(1)
        let attempts = 0
        const check = () => step(() => {
          const key = controls.current.pageKey?.()
          const next = key && key !== page.key ? controls.current.readPage?.() : undefined
          if (next) speak(speechChunks(next.text), next, next.text.trim() ? 0 : skipped + 1)
          else if (++attempts < 60) timer.current = window.setTimeout(check, 100)
          else stop('No se pudo avanzar. Pasa de página y vuelve a iniciar la lectura.')
        })
        timer.current = window.setTimeout(check, 100)
        return
      }
      setFragment(text)
      const advance = () => step(() => speak(chunks, page))
      const renderLocally = async () => {
        if (token !== generation.current) return
        const render = window.bookshelf?.renderVoice
        if (!render) return fail()
        generating.current = true
        try {
          const bytes = await render(text, voice.name, voice.lang)
          if (token !== generation.current) return
          generating.current = false
          fallbackVoice.current = voice.voiceURI
          step(() => {
            const audio = new Audio(URL.createObjectURL(new Blob([bytes], {type:'audio/wav'})))
            player.current = audio
            audio.playbackRate = prefs.rate
            audio.onended = () => { releaseAudio(); advance() }
            audio.onerror = () => { if (player.current === audio) fail() }
            void audio.play().catch(() => {
              if (player.current === audio && !paused.current) fail()
            })
          })
        } catch { if (token === generation.current) fail() }
      }
      if (fallbackVoice.current === voice.voiceURI) {
        void renderLocally()
        return
      }
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.voice = voice
      utterance.lang = voice.lang
      utterance.rate = prefs.rate
      utterance.onend = () => {
        if (speaking.current !== utterance) return
        speaking.current = undefined
        advance()
      }
      const fallback = () => {
        if (speaking.current !== utterance || token !== generation.current) return
        speaking.current = undefined
        void renderLocally()
      }
      utterance.onerror = fallback
      speaking.current = utterance
      try { engine.speak(utterance) } catch { fallback() }
    }
    if (selection) speak(speechChunks(selection))
    else {
      const page = controls.current.readPage?.()
      if (!page) return stop('Espera a que se cargue la página e inténtalo de nuevo.')
      speak(speechChunks(page.text), page)
    }
  }
  return {voices, voice, rate:prefs.rate, configure, status, message, fragment, start, pause, resume, stop}
}

export function NarrationPanel({audio, close, selected}: {
  audio: ReturnType<typeof useNarration>
  close: () => void
  selected?: string
}) {
  const active = audio.status !== 'idle'
  return <section className="narration-popover" role="region" aria-label="Lectura en voz alta">
    <div className="setting-heading"><h3>Lectura en voz alta</h3>
      <button aria-label="Cerrar controles de voz" onClick={close}><X size={17}/></button>
    </div>
    {!audio.voice ? <p role="status">No hay voces locales disponibles. Instala una voz en los ajustes de idioma y voz del sistema y vuelve a abrir BookShelf.</p> : <>
      <label>Voz del equipo<select disabled={active} value={audio.voice.voiceURI} onChange={e => audio.configure({uri:e.target.value})}>
        {audio.voices.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
      </select></label>
      <label>Velocidad<select disabled={active} value={audio.rate} onChange={e => audio.configure({rate:Number(e.target.value)})}>
        {speeds.map(speed => <option value={speed} key={speed}>{speed.toLocaleString('es')}×</option>)}
      </select></label>
      {active && <blockquote>{audio.fragment}</blockquote>}
      <div className="narration-actions">
        {active ? <>
          {audio.status === 'playing'
            ? <button className="reader-button" onClick={audio.pause}><Pause size={15}/> Pausar</button>
            : <button className="reader-button" onClick={audio.resume}><Play size={15}/> Reanudar</button>}
          <button className="reader-button" onClick={() => audio.stop()}><Square size={14}/> Detener</button>
        </> : <>
          <button className="reader-button" onClick={() => audio.start()}><Play size={15}/> Leer desde esta página</button>
          {selected && <button className="reader-button" onClick={() => audio.start(selected)}><Play size={15}/> Leer selección</button>}
        </>}
      </div>
      <p role="status">{audio.message || 'El texto se lee en tu equipo. Puedes cerrar este panel sin detener la voz.'}</p>
    </>}
  </section>
}
