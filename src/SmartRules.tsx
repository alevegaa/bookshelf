import { useMemo, useRef } from 'react'
import { BookOpen, ListFilter, Plus, X } from 'lucide-react'
import { fields, matchingBooks, maxRules, numeric, operators, operatorsFor, options, validRule,
  type Field, type Operator, type Rule, type SmartFilter } from '../electron/collections'
import { bookGenres, standardGenres } from '../electron/genres'
import type { Book } from '../electron/types'
import './smartRules.css'

function newRule(field: Field): Rule {
  const value = options[field]?.[0] ?? ({rating:'4', progress:'50', pages:'300', year:String(new Date().getFullYear())} as Partial<Record<Field,string>>)[field] ?? ''
  return {field, operator:operatorsFor(field)[0], value}
}

export function SmartRules({ filter, books, change, busy }: {
  filter: SmartFilter; books: Book[]; change: (filter:SmartFilter) => void; busy:boolean
}) {
  const {rules,mode} = filter
  const list = useRef<HTMLDivElement>(null)
  function addFilter() {
    change({...filter,rules:[...rules,newRule('genre')]})
    requestAnimationFrame(()=>list.current?.lastElementChild?.querySelector('select')?.focus())
  }
  const suggestions = useMemo(() => {
    const sort = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'))
    return {
      genre: sort([...standardGenres,...books.flatMap(bookGenres)]),
      author: sort(books.map(b=>b.author)),
      publisher: sort(books.map(b=>b.publisher || '')),
    }
  },[books])
  const ready = rules.every(validRule)
  const preview = ready ? matchingBooks(books,filter) : []
  const edit = (index:number, patch:Partial<Rule>) =>
    change({...filter,rules:rules.map((r,i)=>i===index ? {...r,...patch} : r)})
  return <div className="smart-rules">
    <div className="rule-line">
      <label>Incluir libros que cumplan
        <select value={mode} aria-label="Combinar filtros" disabled={busy}
          onChange={e=>change({...filter,mode:e.target.value as SmartFilter['mode']})}>
          <option value="all">todos los filtros</option><option value="any">algún filtro</option>
        </select>
      </label>
      <button className="tool-btn" type="button" disabled={busy || rules.length >= maxRules}
        onClick={addFilter}><Plus size={14}/> Añadir filtro</button>
    </div>
    <div className="rule-list" ref={list}>
      {rules.map(({field,operator,value},i)=>{
        const values = field === 'genre' ? [...new Set([...suggestions.genre,...(value ? [value] : [])])] : options[field]
        const number = numeric[field]
        const onChange = (next:string) => edit(i,{value:next})
        return <div className="rule-row" key={i}>
          <select aria-label={'Campo '+(i+1)} value={field} disabled={busy} onChange={e=>edit(i,newRule(e.target.value as Field))}>
            {Object.entries(fields).map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>
          <select aria-label={'Condición '+(i+1)} value={operator} disabled={busy} onChange={e=>edit(i,{operator:e.target.value as Operator})}>
            {operatorsFor(field).map(op=><option key={op} value={op}>{operators[op]}</option>)}
          </select>
          {values ? <select aria-label={'Valor '+(i+1)} required disabled={busy} value={value} onChange={e=>onChange(e.target.value)}>
            {field === 'genre' && <option value="" disabled>Elegir género</option>}
            {values.map(v=><option key={v}>{v}</option>)}</select>
            : <input aria-label={'Valor '+(i+1)} required maxLength={200} disabled={busy} type={number?'number':'text'}
              {...number} list={field==='author'||field==='publisher'?'rule-'+field:undefined}
              placeholder={fields[field]} value={value} onChange={e=>onChange(e.target.value)}/>}
          <button type="button" aria-label={'Quitar filtro '+(i+1)} disabled={busy || rules.length===1}
            onClick={()=>change({...filter,rules:rules.filter((_,index)=>index!==i)})}><X size={15}/></button>
        </div>
      })}
    </div>
    {(['author','publisher'] as const).map(field=><datalist key={field} id={'rule-'+field}>
      {suggestions[field].map(name=><option key={name} value={name}/>)}</datalist>)}
    <div className="collection-select-head"><strong><ListFilter size={15}/> Vista previa</strong>
      <span role="status">{ready ? preview.length + (preview.length === 1 ? ' libro' : ' libros') : 'Completa los filtros'}</span>
    </div>
    <div className="collection-picker smart-preview">
      {preview.slice(0,40).map(b=><div key={b.id} className="collection-book-option"><BookOpen size={16}/>
        <span><strong>{b.title}</strong><small>{b.author} · {b.genre}</small></span><b>{(b.sourceFormat??b.format).toUpperCase()}</b></div>)}
      {preview.length>40 && <p>Y {preview.length-40} libros más.</p>}
      {!preview.length && <p>{ready ? 'No hay coincidencias todavía. Se añadirán automáticamente cuando las haya.' :
        'Completa cada filtro para ver los libros que se incluirán.'}</p>}
    </div>
  </div>
}
