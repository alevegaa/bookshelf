import type { PageMeasure, Remaining } from '../../electron/pace'
import type { BookPatch, HighlightColor, Location, MarkLocation } from '../../electron/types'
import type { MutableRefObject } from 'react'
export type Theme = 'light'|'sepia'|'dark'
export type Texture = 'paper'|'grain'|'smooth'
export type Font = 'original'|'serif'|'sans'|'mono'
export type Fit = 'page'|'width'|'actual'
export interface ReaderSettings {
  theme:Theme; texture:Texture; epubScale:number; pdfScale:number; font:Font; lineHeight:number; margin:number; pageWidth:number; continuous:boolean; spread:boolean; fit:Fit; direction:'rtl'|'ltr'
}
export const defaults: ReaderSettings = {theme:'light',texture:'paper',epubScale:110,pdfScale:100,font:'original',lineHeight:1.55,margin:24,pageWidth:820,continuous:false,spread:false,fit:'page',direction:'rtl'}
export interface TextSelection {location:MarkLocation;text:string}
export interface SearchHit {location:Location;text:string;label:string}
export interface PageInfo extends Remaining { current:number;total:number;chapter?:boolean }
export interface ReaderPageUi { onPages:(pages:string[],info?:PageMeasure)=>void; progress:number; progressVisible:boolean; onActivity:()=>void; onPageInfo:(info:PageInfo)=>void }
export type SavePosition = (patch:BookPatch)=>void
export interface SpokenPage { key:string; text:string; atEnd:boolean }
export interface ReaderControls {
  readPage?(): SpokenPage | undefined
  pageKey?(): string | undefined
  scroll?(key:string):void
  next(direction:-1|1):void
  jump(location:Location):void
  search(query:string,signal:AbortSignal):Promise<SearchHit[]>
}
export const emptyControls: ReaderControls = {next:()=>{},jump:()=>{},search:async()=>[]}
export type ControlsRef = MutableRefObject<ReaderControls>
export const highlightColors: Record<HighlightColor,string> = {yellow:'#f5c64c',green:'#73c991',blue:'#66bdf2',pink:'#ed83b4'}
export const colorNames:Record<HighlightColor,string>={yellow:'Amarillo',green:'Verde',blue:'Azul',pink:'Rosa'}
