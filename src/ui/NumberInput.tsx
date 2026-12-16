import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointer } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { bounded, scrubber, type Bounds } from './scrub'

type Props=Bounds & {value:number;change:(value:number)=>void}
type Gesture={update:(value:number)=>void;finish:(cancel:boolean)=>void}
export const NumericEdit=createContext<(change:Props['change'])=>Gesture>(change=>({update:change,finish:()=>{}}))
export const scrubHint='上下拖动调节 · Shift 加速 · Option 微调 · Esc 取消'

// Read the committed value after another field blurs. Then pin both the
// value and callback, so reversing a trim restores any covered material.
type ScrubOptions=Bounds & {
  value:number|(()=>number);change:Props['change'];tap?:()=>void;format:(value:number)=>string
}
function floatingValue(format:ScrubOptions['format']){
  const bubble=document.createElement('div')
  bubble.className='scrub-readout'
  bubble.setAttribute('aria-hidden','true')
  const parent=document.fullscreenElement??document.body
  parent.append(bubble)
  return {
    paint(event:PointerEvent,value:number){
      const right=event.clientX>innerWidth-188
      const x=event.clientX+(right?-16:16),y=Math.max(8,Math.min(innerHeight-42,event.clientY-17))
      bubble.style.transform='translate('+x+'px,'+y+'px)'+(right?' translateX(-100%)':'')
      bubble.textContent=format(value)+(event.altKey?' · 微调':event.shiftKey?' · 加速':'')
    },
    remove:()=>bubble.remove()
  }
}
export function useScrub(options:ScrubOptions){
  const begin=useContext(NumericEdit)
  const latest=useRef({begin,options})
  useLayoutEffect(()=>{latest.current={begin,options}})
  const cleanup=useRef<(()=>void)|undefined>(undefined)
  const moved=useRef(false)
  useEffect(()=>()=>cleanup.current?.(),[])
  function onPointerDown(e:ReactPointer<HTMLElement>){
    if(e.button!==0||!e.isPrimary||cleanup.current)return
    moved.current=false
    const node=e.currentTarget,id=e.pointerId
    const active=document.activeElement
    const editing=active instanceof HTMLInputElement&&active===e.target
    if(!editing)e.preventDefault()
    if(active instanceof HTMLInputElement&&!node.contains(active))active.blur()
    const origin=e.clientY
    let previous=origin,current:number,value:number
    let gesture:Gesture|undefined,adjust:ReturnType<typeof scrubber>
    let readout:ReturnType<typeof floatingValue>|undefined
    node.setPointerCapture(id)
    function move(event:PointerEvent){
      if(event.pointerId!==id)return
      if(!gesture){
        if(Math.abs(event.clientY-origin)<3)return
        moved.current=true
        const {begin,options}=latest.current
        value=current=typeof options.value==='function'?options.value():options.value
        adjust=scrubber(value,options)
        gesture=begin(options.change)
        readout=floatingValue(options.format)
        node.classList.add('scrubbing')
        document.documentElement.classList.add('number-drag')
      }
      const next=adjust(previous-event.clientY,event.shiftKey,event.altKey)
      previous=event.clientY
      readout?.paint(event,next)
      if(next===current)return
      current=next
      gesture.update(next)
    }
    function stop(cancel:boolean){
      if(!cleanup.current)return
      cleanup.current=undefined
      node.removeEventListener('pointermove',move)
      node.removeEventListener('lostpointercapture',end)
      node.removeEventListener('pointerup',end)
      node.removeEventListener('pointercancel',end)
      window.removeEventListener('keydown',key,true)
      window.removeEventListener('blur',abort)
      if(node.hasPointerCapture(id))node.releasePointerCapture(id)
      readout?.remove()
      node.classList.remove('scrubbing')
      document.documentElement.classList.remove('number-drag')
      if(gesture){
        if(cancel&&current!==value)gesture.update(value)
        gesture.finish(cancel||current===value)
      }else if(!cancel&&!editing)latest.current.options.tap?.()
    }
    function key(event:KeyboardEvent){
      if(event.key!=='Escape'&&!((event.metaKey||event.ctrlKey)&&event.code==='KeyZ'))return
      event.preventDefault()
      event.stopPropagation()
      stop(true)
    }
    function end(event:PointerEvent){
      if(event.pointerId===id)stop(event.type!=='pointerup')
    }
    function abort(){stop(true)}
    cleanup.current=abort
    node.addEventListener('pointermove',move)
    node.addEventListener('lostpointercapture',end)
    node.addEventListener('pointerup',end)
    node.addEventListener('pointercancel',end)
    window.addEventListener('keydown',key,true)
    window.addEventListener('blur',abort)
  }
  function onClickCapture(e:MouseEvent){
    // A release after a drag must not also invoke a button's click action.
    if(moved.current&&e.detail){e.preventDefault();e.stopPropagation()}
    moved.current=false
  }
  return {onPointerDown,onClickCapture}
}
export function NumberInput({label,unit='',value,change,min,max,step,snap=false}:Props & {label:string;unit?:string;snap?:boolean}){
  const [draft,set]=useState<string>()
  const input=useRef<HTMLInputElement>(null)
  const shown=draft??String(Number(value.toFixed(2)))
  const scrub=useScrub({min,max,step,value,change:n=>{set(undefined);change(n)},
    format:n=>label.replace(/数值$/,'')+'  '+Number(n.toFixed(2))+unit,
    tap:()=>{input.current?.focus({preventScroll:true});input.current?.select()}})
  function commit(){
    const n=Number(draft)
    if(draft?.trim()&&Number.isFinite(n)){
      const next=bounded(snap?min+Math.round((n-min)/step)*step:n,min,max)
      if(next!==value)change(next)
    }
    set(undefined)
  }
  return <span className="numeric" title={label+' · '+scrubHint+' · 单击输入'} data-long={shown.length>5} {...scrub}>
    <ChevronsUpDown size={12} aria-hidden="true"/>
    <input aria-label={label} ref={input} type="text" inputMode="decimal" autoComplete="off"
      role="spinbutton" aria-valuetext={unit?Number(value.toFixed(2))+unit:undefined} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      value={shown}
      onFocus={e=>e.target.select()} onChange={e=>set(e.target.value)} onBlur={commit}
      onKeyDown={e=>{
        if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}
        if(e.key==='Escape'){e.stopPropagation();set(undefined);e.currentTarget.select()}
        if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault()
          const n=draft?.trim()&&Number.isFinite(Number(draft))?Number(draft):value
          change(bounded(n+(e.key==='ArrowUp'?1:-1)*step*(e.shiftKey?10:1),min,max))
          set(undefined)
        }
      }}/>
    {unit&&<span className="unit">{unit.trim()}</span>}
  </span>
}
