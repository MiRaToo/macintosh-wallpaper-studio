import { useContext, useEffect, useRef, type PointerEvent as ReactPointer } from 'react'
import { cueAt, cueLabels, cueTime, cursorPoint, type CursorPoint } from '../art/mouse'
import { keyTime } from '../art/score'
import { clamp } from '../art/timeline'
import { NumericEdit } from './NumberInput'
import type { Tools } from './trackTools'

const style=(p:CursorPoint)=>({left:p.x+'%',top:p.y+'%'})

// The surface is the actual image bounds, including on portrait monitors.
// Capture here, not on the individual handle that might get re-indexed.
export default function MouseOverlay({tools:t}:{tools:Tools}){
  const begin=useContext(NumericEdit)
  const cleanup=useRef<(()=>void)|undefined>(undefined)
  useEffect(()=>()=>cleanup.current?.(),[])
  const r=t.r!
  const keys=r.mouse?r.keys:[]
  const actions=t.mouseTab==='events'
  const markers=actions?(r.mouse?.events??[]).flatMap((cue,i)=>
    (cue.type==='drag'?[false,true]:[false]).map(up=>{
      const at=cueTime(r,cue,up)
      const name=cue.type==='drag'?up?'松':'按':cue.type==='double'?'×2':String(i+1)
      const label=(cue.type==='drag'?up?'松开': '按下':cueLabels[cue.type])+'落点 '+(i+1)
      return {name,at,label,point:cursorPoint(r,at),select:()=>t.selectCue(r,i,up)}
    })
  ):keys.map((key,i)=>{
    const name=i===0?'A':i===keys.length-1?'B':String(i+1)
    return {name,at:keyTime(r,key),label:'鼠标位置 '+name,point:key.point!,select:()=>t.keyAt('pointer',r,i)}
  })
  function place(point:CursorPoint,at:number,group:string,independent:boolean){
    t.placePoint(point,at,group,actions&&cueAt(r,at)<0,independent)
  }
  function start(e:ReactPointer<HTMLDivElement>){
    if(e.button!==0||!e.isPrimary||cleanup.current)return
    e.stopPropagation()
    e.preventDefault()
    const node=e.currentTarget,id=e.pointerId
    const box=node.getBoundingClientRect()
    const index=Number((e.target as HTMLElement).closest('button')?.dataset.index??-1)
    const marker=markers[index]
    const at=marker?.at??t.time
    const origin=marker?.point
    const x=e.clientX,y=e.clientY
    const group='point'+e.timeStamp
    let finish:((cancel:boolean)=>void)|undefined
    const dragTo=(clientX:number,clientY:number)=>{
      if(!finish)finish=begin(()=>{}).finish
      const u=origin?origin.x+(clientX-x)/box.width*100:(clientX-box.left)/box.width*100
      const v=origin?origin.y+(clientY-y)/box.height*100:(clientY-box.top)/box.height*100
      place({x:clamp(u,0,100),y:clamp(v,0,100)},at,group,e.altKey)
    }
    const move=(event:PointerEvent)=>{
      if(event.pointerId!==id||!finish&&Math.hypot(event.clientX-x,event.clientY-y)<2)return
      dragTo(event.clientX,event.clientY)
    }
    const stop=(cancel:boolean)=>{
      if(!cleanup.current)return
      cleanup.current=undefined
      node.removeEventListener('pointermove',move)
      node.removeEventListener('pointerup',up)
      node.removeEventListener('pointercancel',abort)
      node.removeEventListener('lostpointercapture',abort)
      window.removeEventListener('blur',abort)
      window.removeEventListener('keydown',cancelKey,true)
      if(node.hasPointerCapture(id))node.releasePointerCapture(id)
      finish?.(cancel)
    }
    const abort=()=>stop(true)
    const up=(event:PointerEvent)=>{if(event.pointerId===id)stop(false)}
    function cancelKey(event:KeyboardEvent){
      if(event.key!=='Escape'&&!((event.metaKey||event.ctrlKey)&&event.code==='KeyZ'))return
      event.preventDefault()
      event.stopPropagation()
      abort()
    }
    cleanup.current=abort
    node.setPointerCapture(id)
    node.addEventListener('pointermove',move)
    node.addEventListener('pointerup',up)
    node.addEventListener('pointercancel',abort)
    node.addEventListener('lostpointercapture',abort)
    window.addEventListener('blur',abort)
    window.addEventListener('keydown',cancelKey,true)
    if(marker)marker.select()
    else dragTo(x,y)
  }
  return <div className={'mouse-overlay'+(actions?' cue-overlay':'')} onPointerDown={start} role="group"
    aria-label={actions?'鼠标动作落点':'鼠标路径编辑'} data-dense={markers.length>9}
    title={actions?'点画面添加单击，拖动标记调整落点和路径':'点画面设置当前位置，拖动节点调整路径 · Esc 取消拖动'}>
    {!!keys.length&&<>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {[0,1].map(i=><polyline key={i} points={keys.map(k=>[k.point!.x,k.point!.y].join(',')).join(' ')}
          stroke={i?'white':'#221849'} strokeWidth={i?2:3.5} strokeDasharray={i?'6 5':undefined}
          strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
      </svg>
      {markers.map(({name,label,at,point,select},i)=>{
        return <button key={i} data-index={i} aria-label={label} aria-pressed={Math.abs(t.time-at)<1e-5} style={style(point)}
          title={label+' · '+Number(at.toFixed(2))+' 秒 · 拖动或用方向键移动 · Option 单独移动停留点'}
          onClick={e=>{if(!e.detail)select()}}
          onKeyDown={e=>{
            const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')
            const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
            if(!dx&&!dy)return
            e.preventDefault()
            e.stopPropagation()
            const step=e.shiftKey?1:.1
            place({x:point.x+dx*step,y:point.y+dy*step},at,'nudge'+i,e.altKey)
          }}>{name}</button>
      })}
      {(actions?t.cue<0:t.k<0)&&<i style={style(cursorPoint(r,t.time))}/>}
    </>}
  </div>
}
