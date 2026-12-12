import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Popover } from '@base-ui/react/popover'
import { Switch } from '@base-ui/react/switch'
import { X } from 'lucide-react'
import { type Design } from '../art/design'
import { type Glyph } from '../art/bitmap'
import { fontRange, type TextArea } from '../art/typography'
import type { LetterFace } from '../art/typefaces'
import { Surface } from '../art/surface'

export const Pixel = memo(function Pixel({ glyph, size=25, className='' }:{glyph:Glyph;size?:number;className?:string}) {
  if(!glyph.length) return null
  const w=glyph[0].length, h=glyph.length
  const path = glyph.map((row,y)=>row.replaceAll('.', ' ').replace(/#+/g,(s,x)=>'M'+x+' '+y+'h'+s.length+'v1h-'+s.length+'z').trim()).join('')
  return <svg aria-hidden="true" className={'pixel '+className} width={size} height={size} viewBox={'0 0 '+w+' '+h}>
    <path d={path} fill="currentColor" />
  </svg>
})

type ModalProps = {
  open:boolean; title:string; close:()=>void; children:ReactNode; className?:string; busy?:boolean
}
export function Modal({open,title,close,children,className='',busy}:ModalProps) {
  return <Dialog.Root open={open} onOpenChange={v=>{if(!v&&!busy) close()}}>
    <Dialog.Portal>
      <Dialog.Backdrop className="backdrop"/>
      <Dialog.Popup className={'dialog '+className} initialFocus={false}>
        <div className="dialog-heading">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close disabled={busy} aria-label="关闭" className="icon-button quiet"><X size={20}/></Dialog.Close>
        </div>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>
}

type PopupProps = {
  label:string; trigger:ReactNode; children:ReactNode; className?:string; popupClass?:string
  align?:'end'|'start'|'center'; side?:'top'|'bottom'; container?:RefObject<HTMLElement|null>
}
export function Popup({label,trigger,children,className='',popupClass='',align='end',side='bottom',container}:PopupProps) {
  return <Popover.Root>
    <Popover.Trigger aria-label={label} title={label} className={className}>{trigger}</Popover.Trigger>
    <Popover.Portal container={container}>
      <Popover.Positioner className="popover-position" sideOffset={9} align={align} side={side} collisionPadding={12}>
        <Popover.Popup className={'popover '+popupClass} aria-label={label}>
          {children}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>
}
export function Toggle({value,onChange,label}:{value:boolean;onChange:(v:boolean)=>void;label:string}) {
  return <Switch.Root className="switch" checked={value} onCheckedChange={onChange} aria-label={label}>
    <Switch.Thumb className="switch-thumb"/>
  </Switch.Root>
}

type RangeProps={label:string;action?:ReactNode;min:number;max:number;step?:number;value:number;change:(n:number)=>void;unit?:string}
export function Range({label,action,min,max,value,step=1,unit='',change}:RangeProps) {
  const [draft,setDraft]=useState<string>()
  function commit() {
    if(draft?.trim() && Number.isFinite(Number(draft))) {
      const n = Math.round(Number(draft)/step)*step
      change(Math.min(max, Math.max(min,Number(n.toFixed(3)))))
    }
    setDraft(undefined)
  }
  return <div className="range-block">
    <div className="row">
      <span>{label}{action}</span>
      <label className="numeric">
        <input aria-label={label+'数值'} title={'输入'+label} type="text" inputMode="decimal"
          value={draft ?? value} onFocus={e=>e.target.select()} onChange={e=>setDraft(e.target.value)} onBlur={commit}
          onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur()
            if(e.key==='Escape') {e.stopPropagation();setDraft(undefined);e.currentTarget.value=String(value)}
          }}/>
        <span>{unit}</span>
      </label>
    </div>
    <input aria-label={label} type="range" min={min} max={max} step={step} value={value}
      style={{'--filled':((value-min)/Math.max(max-min,Number.EPSILON)*100)+'%'} as CSSProperties}
      onChange={e=>change(e.currentTarget.valueAsNumber)}/>
  </div>
}

type SizeProps={
  text:string;face:LetterFace;area:TextArea;value?:number;change:(value?:number)=>void
}
export function FontSize({text,face,area,value,change}:SizeProps){
  const {min,max,auto}=useMemo(()=>fontRange(text,face,area),[text,face,area])
  const current=Math.min(value??auto,max)
  const badge=<button type="button" className="auto-size" aria-label="自动字号" aria-pressed={value===undefined}
    title={value===undefined?'固定当前字号':'恢复自动字号'} onClick={()=>change(value===undefined?current:undefined)}>自动</button>
  return <div className="font-size" title={'可选字号 '+min+'–'+max+' px'}>
    <Range label="字号" min={min} max={max} value={current} change={change} unit=" px" action={badge}/>
    {value!==undefined && value>max && <small>当前空间最多容纳 {max} px，已适配</small>}
  </div>
}

let gallerySurface: Surface | undefined
export const Still = memo(function Still({design,width=380,height=214,elapsed=0,now}:{
  design:Design; width?:number; height?:number; elapsed?:number; now?:number
}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    if(!canvas.current)return
    gallerySurface ??= new Surface(document.createElement('canvas'))
    gallerySurface.draw(design,width,height,elapsed, now ? new Date(now):undefined)
    canvas.current.getContext('2d')?.drawImage(gallerySurface.canvas,0,0)
  },[design,width,height,elapsed,now])
  return <canvas className="still" ref={canvas} width={width} height={height} aria-hidden="true"/>
})

export function SaveCancel({close,save,disabled=false,text='完成'}:{close:()=>void;save:()=>void;disabled?:boolean;text?:string}) {
  return <div className="dialog-footer">
    <button type="button" className="button secondary" onClick={close}>取消</button>
    <button type="button" className="button primary" disabled={disabled} onClick={save}>{text}</button>
  </div>
}
