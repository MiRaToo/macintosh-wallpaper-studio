import { useCallback, useEffect, useRef, useState } from 'react'
import type { Focus } from './art/timeline'
import { upgrade } from './art/playlist'
import { START, preset, usedDesign, validDesign, type Design } from './art/design'
import type { Artwork } from './art/document'
import { artworkName } from './art/artworkName'

const DRAFT_KEY = 'mac-studio.1.draft'
const SAVED_KEY = 'mac-studio.1.collection'
export type Saved = Artwork & { id:string; name:string }
export type Edit = (patch:Partial<Design>, group?:string) => void

function read<T>(key:string, fallback:T) {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}
export function storeFavorites(saved: Saved[]) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved))
    return true
  } catch { return false }
}
export function getFavorites() {
  const items=read<Saved[]>(SAVED_KEY,[])
  return Array.isArray(items) ? items.map(i=>({...i,design:upgrade(i?.design) as Design})).filter(i => i && validDesign(i.design) && typeof i.id === 'string' &&
    typeof i.name==='string' && Number.isFinite(i.elapsed) && i.elapsed>=0).map(i=>({...i,design:usedDesign(i.design)})) : []
}
type Draft = {design:Design; name?:string}
function first():Draft {
  const raw=read<(Design & {draftName?:string})|null>(DRAFT_KEY,null)
  const stored=upgrade(raw)
  if(!validDesign(stored)||JSON.stringify(stored)===JSON.stringify(preset(0)))return {design:preset(START)}
  const {draftName,...design}=stored as Design & {draftName?:string}
  return {design,name:artworkName(draftName??raw?.draftName)||undefined}
}
type Selection={time:number;index:number;focus:Focus;keyframe?:boolean}
type Step=Draft & {selection?:Selection}
type History = { back: Step[]; current: Draft; forward: Step[]; last?:string; changed?:number }
export function useDesign() {
  const [state,set] = useState<History>(()=>({back:[],current:first(),forward:[]}))
  // A numeric scrub is a single undo step, even if the user pauses or
  // changes direction. Cancellation also restores the original redo stack.
  const gesture=useRef<{before:History;selection:Selection}|undefined>(undefined)
  function beginNumericEdit(selection:Selection){
    const before=state
    gesture.current={before,selection}
    return (cancel:boolean)=>{
      gesture.current=undefined
      if(cancel)set(before)
    }
  }
  const edit: Edit = useCallback((patch,group)=>{
    const scrub=gesture.current
    const time=Date.now()
    set(s=>{
      if(Object.entries(patch).every(([k,v])=>s.current.design[k as keyof Design]===v)) return s
      if(scrub){
        const {before,selection}=scrub
        return {
          back:[...before.back.slice(-59),{...before.current,selection}],
          current:{...before.current,design:{...before.current.design,...patch}},forward:[]
        }
      }
      const coalesce = group && group===s.last && time-(s.changed??0)<750
      return {
        back:coalesce ? s.back : [...s.back.slice(-59),s.current],
        current:{...s.current,design:{...s.current.design,...patch}}, forward:[], last:group, changed:time,
      }
    })
  },[])
  // A preset or imported document starts a new draft. Undo restores its name
  // with its design, without making the name part of the rendering settings.
  const replace=useCallback((design:Design,name?:string)=>{
    set(s=>({back:[...s.back.slice(-59),s.current],current:{design,name:artworkName(name)||undefined},forward:[]}))
  },[])
  const rename=useCallback((name:string)=>{
    set(s=>({...s,current:{...s.current,name}}))
  },[])
  const navigate=useCallback((direction:'undo'|'redo',origin:Selection)=>{
    const target=direction==='undo'?state.back.at(-1):state.forward[0]
    if(!target||gesture.current)return
    const {selection,...current}=target
    const reverse=selection?{...state.current,selection:origin}:state.current
    set(direction==='undo'
      ?{back:state.back.slice(0,-1),current,forward:[reverse,...state.forward]}
      :{back:[...state.back,reverse],current,forward:state.forward.slice(1)})
    return selection
  },[state])

  useEffect(()=>{
    const save=()=>{ try{localStorage.setItem(DRAFT_KEY, JSON.stringify({...state.current.design,draftName:state.current.name}))}catch{/* session still usable */} }
    const timer=setTimeout(save,200)
    window.addEventListener('pagehide',save)
    return ()=>{clearTimeout(timer);window.removeEventListener('pagehide',save)}
  },[state.current])

  return { ...state.current, beginNumericEdit, edit, replace, rename, navigate, canUndo:!!state.back.length, canRedo:!!state.forward.length }
}

export function uniqueId() {
  return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)
}
