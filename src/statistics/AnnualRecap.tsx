import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, Sparkles, X } from 'lucide-react'
import type { Summary } from '../../electron/readingStats'
import { BookCover } from '../BookCover'
import { count, duration, monthNames, number } from './format'
import './recap.css'

function PageFan() {
  const colors = ['#e9dcff', '#fd816d', '#ffd771', '#e7ff99', '#9cffe0', '#76b4ff', '#b69bff', '#ffade5']
  return <svg className="page-fan" viewBox="0 0 480 380" aria-hidden="true">
    <g transform="translate(238 210)">
      {Array.from({ length: 32 }, (_, i) =>
        <g key={i} transform={'rotate(' + (i * 10 - 141) + ')'}>
          <path d="M0 0 L-12 -169 Q49 -191 116 -145 L86 31 Q42 1 0 0" fill={colors[Math.floor(i / 4)]}
            stroke="#201340" strokeWidth="2"/>
          <path d="M-11 -159 Q44 -178 114 -136" fill="none" stroke="#201340" strokeWidth="1.5"/>
        </g>)}
    </g>
    <path d="M415 40q0 37 37 37-37 0-37 37 0-37-37-37 37 0 37-37M60 210q0 23 23 23-23 0-23 23 0-23-23-23 23 0 23-23" fill="#fffae8"/>
  </svg>
}

export function RecapBanner({ year, open }: { year: number; open: () => void }) {
  return <button className="recap-banner" onClick={open} aria-label={'Ver resumen anual de ' + year}>
    <span><small><Sparkles size={15}/> RESUMEN ANUAL</small>
      <strong>Tu {year} en libros</strong></span>
    <PageFan/>
    <span className="open-recap">Ver resumen <ArrowRight size={17}/></span>
  </button>
}

const dateLabel = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {day:'numeric', month:'long'})

function slidesFor(data: Summary) {
  const { year, months, finished, pages, activeDays, ms, average, authors, genres, best, longestRead, goal } = data
  if (!activeDays && !finished) return [{
    theme: 'iris', title: 'Tu ' + year + ' en libros', value: 'Aquí empieza tu historia',
    text: 'Cuando leas en BookShelf o añadas la fecha de un libro terminado en ' + year + ', verás aquí tu resumen.'
  }]
  const slides = [{
    theme: 'iris', title: finished ? 'En ' + year + ' terminaste' : 'Tu ' + year + ' en libros',
    value: finished ? count(finished, 'libro') : count(activeDays, 'día') + ' de lectura',
    text: data.firstFinished
      ? 'El ' + dateLabel(data.firstFinished.date) + ' terminaste «' + data.firstFinished.title + '».'
      : 'Tus lecturas en curso ya suman ' + duration(ms) + '.'
  }]
  if (activeDays) {
    slides.push({
      theme: 'lime', title: 'Página a página', value: count(pages, 'página'),
      text: 'Dedicaste ' + duration(ms) + ' a leer. Tu media fue de ' + count(average, 'página') + ' por día de lectura.'
    }, {
      theme: 'pink', title: 'Tu mejor racha', value: count(best, 'día'),
      text: (best === 1 ? 'El ' + dateLabel(data.bestStart) : 'Del ' + dateLabel(data.bestStart) + ' al ' + dateLabel(data.bestEnd)) +
        '. En total, leíste ' + count(activeDays, 'día') + ' en ' + year + '.'
    })
  }
  const score = (m: Summary['months'][number]) => pages ? m.pages : finished ? m.finished : m.ms
  const peak = months.reduce((index, m, i) => score(m) > score(months[index]) ? i : index, 0)
  const month = months[peak]
  slides.push({
    theme: 'teal', title: pages ? 'Tu mes con más páginas' : 'Tu mes más activo', value: monthNames[peak],
    text: pages ? 'Leíste ' + count(month.pages, 'página') + ' en ' + duration(month.ms) + '.'
      : finished ? 'Terminaste ' + count(month.finished, 'libro') + ' ese mes.' : 'Leíste durante ' + duration(month.ms) + '.'
  })
  if (longestRead?.ms) slides.push({
    theme: 'cover', title: 'El libro al que más tiempo dedicaste', value: longestRead.book.title,
    text: longestRead.book.author + ' · ' + duration(longestRead.ms)
  })
  if (authors.length) slides.push({
    theme: 'peach', title: 'Tu autor más leído', value: authors[0].label,
    text: authors[0].pages ? 'Leíste ' + count(authors[0].pages, 'página') + ' en ' + count(authors[0].books, 'título') + '.'
      : 'Terminaste ' + count(authors[0].books, 'título') + ' de su obra.'
  })
  if (genres.length) slides.push({
    theme: 'lime', title: 'Tu género más leído', value: genres[0].label,
    text: 'Elegiste ' + count(genres[0].books, 'libro') + ' de este género en ' + year + '.'
  })
  slides.push({
    theme: 'iris', title: 'BookShelf · ' + year,
    value: goal ? (finished >= goal ? '¡Objetivo cumplido!' : number(finished) + ' de ' + count(goal, 'libro')) : 'Tu año en cifras',
    text: [count(finished, 'libro') + (finished === 1 ? ' terminado' : ' terminados'),
      count(pages, 'página'), duration(ms), count(activeDays, 'día') + ' de lectura'].join(' · ')
  })
  return slides
}

export function AnnualRecap({ data, close }: { data: Summary; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(0)
  const [slides] = useState(() => slidesFor(data))
  const slide = slides[index]
  const last = index === slides.length - 1
  const previous = () => setIndex(i => Math.max(0, i - 1))
  const next = () => setIndex(i => Math.min(slides.length - 1, i + 1))
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.querySelector<HTMLButtonElement>('.recap-next')?.focus()
    return () => element.close()
  }, [])

  return <dialog ref={dialog} aria-label={'Resumen anual de ' + data.year}
    className={'recap-dialog recap-' + slide.theme} onCancel={close} onKeyDown={event => {
      if (event.key === 'ArrowLeft') previous()
      if (event.key === 'ArrowRight') next()
    }}>
    <div className="recap-stage">
      <div className="recap-steps">
        {slides.map(({ title }, i) => <button key={i} aria-label={'Ir a ' + title}
          aria-current={index === i ? 'step' : undefined} className={index >= i ? 'seen' : ''} onClick={() => setIndex(i)}/>)}
      </div>
      <header><span><BookOpen size={22}/> BookShelf</span>
        <button aria-label="Cerrar resumen" onClick={close}><X size={21}/></button>
      </header>
      <div key={index} className="recap-scene" aria-live="polite">
        <div className="recap-copy"><p>{slide.title}</p>
          <strong className={slide.value.length > 18 ? 'long-title' : ''} title={slide.value}>{slide.value}</strong>
          <div>{slide.text}</div>
        </div>
        {slide.theme === 'cover' && data.longestRead ?
          <div className="recap-cover"><BookCover book={data.longestRead.book}/></div> :
          slide.theme === 'iris' ? <PageFan/> :
          <div className="recap-orbit" aria-hidden="true">
            {Array.from({ length: 19 }, (_, i) =>
              <i key={i} style={{transform: 'rotate(' + (i * 13 + index * 29) + 'deg) translateX(' + i * 0.6 + '%)'}}/>)}
          </div>}
      </div>
      <footer>
        <span>{index + 1} / {slides.length}</span>
        <div>
          {slides.length > 1 && <button aria-label="Anterior" disabled={!index} onClick={previous}><ArrowLeft size={20}/></button>}
          <button className="recap-next" onClick={last ? close : next}>
            {last ? <>Cerrar <Check size={18}/></> : <>Siguiente <ArrowRight size={18}/></>}
          </button>
        </div>
      </footer>
    </div>
  </dialog>
}
