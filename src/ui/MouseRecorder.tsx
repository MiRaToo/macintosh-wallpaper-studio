import { useEffect, useRef, useState } from 'react'
import { aspect, type Design } from '../art/design'
import { type Region } from '../art/score'
import { atTime, clamp } from '../art/timeline'
import { seekScene } from '../art/playlist'
import { Surface } from '../art/surface'
import { MouseTake } from '../art/recordMouse'
import { POINTERS, PointerPulse } from '../art/motion'
import { Modal } from './parts'
import type { Tools } from './trackTools'

type Stage='ready'|'recording'|'review'|'playing'

// A separate monitor lets the editor keep its current draft and undo stack
// untouched on cancel. No screen capture or window-wide pointer listener.
export default function MouseRecorder({tools,start,close}:{tools:Tools;start:number;close:()=>void}){
  const [t]=useState(tools)
  const r=t.r!
  const [canvas,setCanvas]=useState<HTMLCanvasElement|null>(null)
  const [stage,show]=useState<Stage>('ready')
  const [result,save]=useState<Region>()
  const controls=useRef<{stop:()=>void;play:()=>void}|undefined>(undefined)
  const monitor=useRef<Surface|undefined>(undefined)
  const timer=useRef<HTMLOutputElement>(null)
  const [take,setTake]=useState(()=>new MouseTake(r,r.end-start<.25?r.start:start))
  const ratio=aspect(t.frames[0].ratio)
  const active=stage==='recording'||stage==='playing'
  useEffect(()=>{
    if(!canvas)return
    const surface=monitor.current??=new Surface(canvas)
    const pulse=new PointerPulse()
    const mode=take.mode as keyof typeof POINTERS
    const frames=t.frames.map(frame=>({...frame,showCursor:false,
      ...(mode==='operate'?frame.layout==='write'?{selectText:false}:{autoAction:false}:{})}))
    const seed:Region={start:take.start,end:r.end,keys:[{at:0,value:mode},{at:1,value:mode}]}
    let program:Design={...frames[0],sequence:frames,speed:1,score:{...t.score,pointer:[seed]}}
    const at=atTime(frames,take.start)
    const offset=seekScene(program,at.index,at.fraction)
    let phase:Stage='ready',origin=0,request=0,finished:Region|undefined
    let limit=take.duration,contact:number|undefined
    const elapsed=()=>clamp((performance.now()-origin)/1000,0,limit)
    const paint=(seconds:number)=>{
      const width=Math.round(1280*Math.min(ratio,1)),height=Math.round(width/ratio)
      surface.draw(program,width,height,offset+Math.min(limit-1e-6,seconds),undefined,undefined,pulse.sample())
      if(timer.current)timer.current.value=(take.start+seconds).toFixed(2)+' / '+(take.start+limit).toFixed(2)+' s'
    }
    function step(){
      const time=elapsed()
      if(time>=limit){stop();return}
      paint(time)
      request=requestAnimationFrame(step)
    }
    function change(next:Stage){
      phase=next
      show(next)
    }
    function play(){
      if(!finished)return
      change('playing')
      origin=performance.now()
      step()
    }
    function stop(){
      cancelAnimationFrame(request)
      if(phase==='recording'){
        finished=take.finish(elapsed())
        if(!finished)return
        if(contact!==undefined&&canvas?.hasPointerCapture(contact))canvas.releasePointerCapture(contact)
        contact=undefined
        surface.resetGesture()
        pulse.reset()
        save(finished)
        limit=finished.end-finished.start
        program={...program,sequence:t.frames,score:{...t.score,pointer:[finished]}}
        play()
      }else if(phase==='playing'){
        change('review')
        paint(elapsed())
      }
    }
    function input(e:PointerEvent){
      if(!e.isPrimary||!canvas||phase==='review'||phase==='playing')return
      const down=e.type==='pointerdown',move=e.type==='pointermove'
      if(down&&e.button!==0||!move&&!down&&e.pointerId!==contact)return
      if(phase==='ready'){
        change('recording')
        origin=performance.now()
        request=requestAnimationFrame(step)
      }
      if(down){
        contact=e.pointerId
        canvas.setPointerCapture(e.pointerId)
      }
      const rect=canvas.getBoundingClientRect()
      const x=(e.clientX-rect.left)*100/rect.width,y=(e.clientY-rect.top)*100/rect.height
      take.add(elapsed(),{x,y},down?'down':move?'move':'up')
      if(mode==='operate')surface.operate(e)
      else if(mode!=='off'&&down)pulse.touch(e,canvas)
      if(!down&&!move)contact=undefined
      if(take.full)stop()
    }
    function key(e:KeyboardEvent){
      if(e.code!=='Space'||e.repeat||phase==='ready')return
      e.preventDefault()
      e.stopPropagation()
      if(phase==='review')play()
      else stop()
    }
    function hide(){if(document.hidden)stop()}
    controls.current={play,stop}
    const names=['pointerdown','pointermove','pointerup','pointercancel'] as const
    for(const name of names)canvas.addEventListener(name,input)
    window.addEventListener('keydown',key,true)
    document.addEventListener('visibilitychange',hide)
    paint(0)
    return ()=>{
      controls.current=undefined
      cancelAnimationFrame(request)
      surface.resetGesture()
      for(const name of names)canvas.removeEventListener(name,input)
      window.removeEventListener('keydown',key,true)
      document.removeEventListener('visibilitychange',hide)
    }
  },[canvas,t,take,r,ratio])
  return <Modal open close={close} className="mouse-recorder" title="录制鼠标">
    <div className="dialog-scroll">
      <div className="record-info">
        <span>{stage==='ready'?'移入画面开始':stage==='recording'?'正在录制':stage==='playing'?'正在回放':'录制完成'} · {POINTERS[take.mode as keyof typeof POINTERS]}</span>
        <output ref={timer}/>
      </div>
      <canvas ref={setCanvas} data-stage={stage} aria-label="鼠标录制画面"
        style={{aspectRatio:ratio,width:'min(100%, calc((100dvh - 250px) * '+ratio+'))'}}/>
      <small>{result?result.keys.length+' 个位置 · '+result.mouse!.events.length+' 个动作'+(take.full?' · 已达本次录制上限':'')+'。使用后只替换录制区间。':
        '以 1× 速度记录画面内的移动、点击和拖动。空格结束并回放，Esc 取消。'}</small>
    </div>
    <div className="dialog-footer">
      {result&&<button className="small-link" onClick={()=>{
        show('ready');save(undefined);setTake(new MouseTake(r,take.start))
      }}>重录</button>}
      <button className="button secondary" onClick={close}>取消</button>
      {(active||result)&&<button className="button secondary" onClick={()=>active?controls.current?.stop():controls.current?.play()}>
        {stage==='recording'?'结束录制':stage==='playing'?'停止回放':'回放'}</button>}
      <button className="button primary" disabled={!result} onClick={()=>{if(result){t.useRecording(result);close()}}}>使用录制</button>
    </div>
  </Modal>
}
