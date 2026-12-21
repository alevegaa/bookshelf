import { useEffect, useState } from 'react'
import { ChevronRight, Crown, Feather, Orbit, PenLine, Ship, Sun, Telescope, Trophy, X } from 'lucide-react'
import { achievements, type AchievementSnapshot } from '../../electron/achievements'
import { badges, levelFor, type Profile } from '../../electron/profile'
import type { Book } from '../../electron/types'
import { BookCover } from '../BookCover'
import { Medal } from '../achievements/Achievements'
import { RewardThemes } from '../ThemePicker'
import type { useLibraryTheme } from '../libraryTheme'
import { Avatar, Editor } from './Editor'
import { Landscape } from './Landscape'

export function Milestone({text,open,dismiss}:{text:string;open:()=>void;dismiss:()=>void}) {
  useEffect(()=>{
    const timer = window.setTimeout(dismiss,6000)
    return ()=>clearTimeout(timer)
  },[text,dismiss])
  return <div className="ach-toast" data-rarity="legendary" role="status">
    <button className="ach-open" onClick={()=>{dismiss();open()}}>
      <Trophy size={30}/><div><strong>{text}</strong><small>Ver mi perfil <ChevronRight size={13}/></small></div>
    </button>
    <button className="ach-close" aria-label="Cerrar aviso" onClick={dismiss}><X size={15}/></button>
  </div>
}

const emblems = [Feather,Sun,Ship,Telescope,Orbit,Crown]
export function ProfilePage({profile,books,snapshot,appearance,save,read,showAwards,showLibrary,error}:{
  profile: Profile; books: Book[]; snapshot?:AchievementSnapshot; appearance:ReturnType<typeof useLibraryTheme>
  save:(value:Profile)=>Promise<void>; read:(book:Book)=>void; showAwards:()=>void; showLibrary:()=>void; error:string
}) {
  const [editing,setEditing] = useState(false)
  const favorites = books.filter(b=>b.favorite)
  const unlocked = snapshot?.unlocked ?? {}
  const earned = achievements.filter(item=>unlocked[item.id])
  const featured = profile.featured.length ? profile.featured.flatMap(id=>earned.filter(a=>a.id===id)) : earned.slice(-3)
  const xp = snapshot?.xp ?? 0
  const {level,progress} = levelFor(xp)
  return <>
    <header className="topbar home-topbar">
      <h1>Mi perfil</h1>
      <button className="tool-btn" onClick={()=>setEditing(true)} disabled={!snapshot}><PenLine size={15}/>Editar perfil</button>
    </header>
    <div className="content reader-profile">
      {error && <p className="library-notice error" role="alert">{error}</p>}
      <section className="profile-hero" aria-label="Progreso de lectura">
        <Landscape profile={profile} banner/>
        <Avatar profile={profile}/>
        <div>
          <div className="level-line">Nivel {level} <span>·</span> {xp.toLocaleString('es')} XP</div>
          <h2>{profile.name}</h2>
          <progress aria-label="Experiencia del nivel" value={progress} max="100"/>
          <div className="level-caption">{100-progress} XP para el nivel {level+1} · 1 XP por minuto de lectura</div>
        </div>
      </section>
      <div className="profile-heading"><h2>Mis favoritos <span>{favorites.length}</span></h2>
        <button onClick={showLibrary}>Biblioteca <ChevronRight size={16}/></button></div>
      {favorites.length ? <div className="favorite-rail">
        {favorites.map(book=><button key={book.id} title={book.title+' · '+book.author} aria-label={'Leer '+book.title}
          onClick={()=>read(book)}><BookCover book={book}/></button>)}
      </div> : <button className="profile-hint" onClick={showLibrary}>Pulsa el corazón de un libro para añadirlo a tu vitrina.</button>}
      <div className="profile-heading"><h2>Logros destacados</h2>
        <button onClick={showAwards}>Ver logros <ChevronRight size={16}/></button></div>
      {featured.length ? <div className="feature-grid">{featured.map(item=>
        <button key={item.id} data-rarity={item.rarity} onClick={showAwards}>
          <Medal item={item}/><span><strong>{item.name}</strong><small>{item.description}</small></span>
        </button>)}</div> :
        <button className="profile-hint" onClick={showAwards}><Trophy size={18}/>Termina tu primer libro para destacar aquí tu primer logro.</button>}
      <div className="profile-heading"><h2>Insignias de lectura <span>{badges.filter(b=>b.xp<=xp).length} / {badges.length}</span></h2></div>
      <div className="badge-grid">
        {badges.map(({xp:goal,title},i)=>{
          const Icon=emblems[i]
          return <div key={goal} className={xp>=goal?'earned':''}>
            <span><Icon strokeWidth={1.6} size={26}/></span>
            <strong>{title}</strong><small>{xp>=goal?'Conseguida · '+goal+' XP':xp+' / '+goal+' XP'}</small>
          </div>
        })}
      </div>
      <div className="profile-heading"><h2>Temas por logros</h2></div>
      <RewardThemes appearance={appearance}/>
      {appearance.saveError && <p role="alert">Este tema solo se aplicará durante esta sesión.</p>}
    </div>
    {editing && <Editor initial={profile} unlocked={unlocked} save={save} close={()=>setEditing(false)}/>}
  </>
}
