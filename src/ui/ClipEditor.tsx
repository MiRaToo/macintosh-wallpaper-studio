import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { Camera, Gauge, MousePointer2, Sparkles, Scissors, Combine, Play, Pause, PencilLine } from 'lucide-react'
import { MOVES, shotLength, type Design } from '../art/design'
import { EFFECTS, POINTERS } from '../art/motion'
import { clipAt, clips, lanes, maxCuts, type Lane, type Cut } from '../art/tracks'
import { locate } from '../art/playlist'
import { actionName, SceneActions } from './SceneActions'
import { Range } from './parts'
import type { MotionChange } from './MotionControls'
import './tracks.css'

export type Transport={
  elapsed:RefObject<number>; playing:boolean; toggle:()=>void; seek:(fraction:number)=>void
  change:MotionChange; patch:(patch:Partial<Design>,group?:string)=>void
}
type Props=Transport & {program:Design;frame:Design}
const names={move:'镜头运动',cameraSpeed:'镜头速度',effect:'画面特效',pointer:'鼠标互动'}
const icons={move:Camera,cameraSpeed:Gauge,effect:Sparkles,pointer:MousePointer2}
const choices={move:MOVES,effect:EFFECTS,pointer:POINTERS}
const percent=(n:number)=>100*n+'%'
const sec=(s:number)=>Number(s.toFixed(2))+' 秒'
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))

export default function ClipEditor({program,frame,elapsed,playing,toggle,seek,change,patch}:Props){
  const [lane,select]=useState<Lane|'action'>('move')
  const time=useRef<HTMLInputElement>(null),head=useRef<HTMLDivElement>(null)
  const output=useRef<HTMLOutputElement>(null)
  const duration=shotLength(frame)
  const position=()=>clamp(locate(program,elapsed.current).local/duration,0,.999999)
  const f=position()
  const action=actionName(frame)
  const active=lane==='action'&&!action?'move':lane
  const selected=active==='action'?undefined:clipAt(frame,active,f)
  const cuts=frame.cuts??[]
  const minGap=.25/duration
  const snap=(n:number)=>Math.round(n*duration*10)/10/duration
  const paint=()=>{
    const t=position()
    if(time.current)time.current.value=String(t*duration)
    if(head.current)head.current.style.left=percent(t)
    if(output.current)output.current.value=(t*duration).toFixed(1)+' / '+duration+' s'
  }
  useLayoutEffect(paint)
  useEffect(()=>{
    if(!playing)return
    let id=0
    function tick(){paint();id=requestAnimationFrame(tick)}
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  })
  function split(){
    if(!selected||active==='action'||cuts.length>=maxCuts)return
    let at=snap(position())
    if(at<=selected.at+minGap||at>=selected.end-minGap)at=(selected.at+selected.end)/2
    if(selected.end-selected.at<2*minGap)return
    const entry={lane:active,value:selected.value,at} as Cut
    seek(at)
    patch({cuts:[...cuts,entry].sort((a,b)=>a.at-b.at)})
  }
  function merge(){
    if(!selected)return
    const at=selected.at||selected.end
    seek(position())
    patch({cuts:cuts.filter(c=>c.lane!==active||c.at!==at)})
  }
  function trim(track:Lane|'action',i:number,x:number){
    select(track)
    if(track==='action'){
      const from=frame.actionIn??0,to=frame.actionOut??1
      const at=i===0?clamp(x,0,to-minGap):clamp(x,from+minGap,1)
      patch(i===0?{actionIn:at}:{actionOut:at},'window'+i)
      seek(at)
    }else{
      const list=clips(frame,track)
      const at=clamp(x,list[i-1].at+minGap,list[i].end-minGap)
      const next=cuts.map(c=>c.lane===track&&c.at===list[i].at?{...c,at}:c)
      patch({cuts:next.sort((a,b)=>a.at-b.at)},track+i)
      seek(at)
    }
  }
  function drag(e:PointerEvent<HTMLButtonElement>,track:Lane|'action',i:number){
    if(e.button!==0)return
    e.preventDefault()
    const el=e.currentTarget
    const bounds=el.closest('.lane-body')!.getBoundingClientRect()
    select(track)
    seek(position())
    el.setPointerCapture(e.pointerId)
    el.onpointermove=event=>trim(track,i,snap((event.clientX-bounds.left)/bounds.width))
    el.onlostpointercapture=()=>{el.onpointermove=null;el.onlostpointercapture=null}
  }
  const handle=(track:Lane|'action',i:number,at:number)=>
    <button className="cut-handle" style={{left:percent(at)}} title={sec(at*duration)}
      aria-label={track==='action'?(i?'动作结束':'动作开始'):names[track]+'分割点 '+i}
      onKeyDown={e=>{
        if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
        e.preventDefault()
        e.stopPropagation()
        trim(track,i,snap(at+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:.1)/duration))
      }}
      onPointerDown={e=>drag(e,track,i)}/>
  const from=frame.actionIn??0,to=frame.actionOut??1
  return <div className="clip-editor">
    <div className="clip-toolbar">
      <button aria-label={playing?'暂停编排':'播放编排'} onClick={toggle}>{playing?<Pause/>:<Play/>}</button>
      <output ref={output}/>
      {active!=='action'&&<>
        <button onClick={split} disabled={!selected||selected.end-selected.at<2*minGap||cuts.length>=maxCuts} title="在播放头处分割当前轨道"><Scissors/>分割</button>
        <button onClick={merge} disabled={!selected||(!selected.at&&selected.end===1)} title="与相邻片段合并，保留左侧设置"><Combine/>合并</button>
      </>}
    </div>
    <div className="clip-grid">
      <div className="ruler">
        {[0,.25,.5,.75,1].map(n=><span key={n}>{Number((duration*n).toFixed(1))}s</span>)}
        <input type="range" min={0} max={duration} step={.01} ref={time} aria-label="本幕播放头"
          onChange={e=>seek(e.currentTarget.valueAsNumber/duration)}/>
      </div>
      {lanes.map(track=>{
        const Icon=icons[track]
        const list=clips(frame,track)
        return <div key={track} className={'lane lane-'+track}>
          <button className="lane-name" aria-pressed={active===track} onClick={()=>{select(track);seek(position())}}><Icon/>{names[track]}</button>
          <div className="lane-body">
            {list.map(({at,end,value},i)=>{
              const text=track==='cameraSpeed'?value+'×':(choices[track] as Record<string,string>)[value]
              const label=names[track]+' '+text+' · '+sec(at*duration)+' – '+sec(end*duration)
              return <button className="clip" key={i} style={{left:percent(at),width:percent(end-at)}}
                aria-pressed={active===track&&f>=at&&f<end} aria-label={label} title={label}
                onClick={e=>{
                  select(track)
                  const rect=e.currentTarget.getBoundingClientRect()
                  seek(at+(end-at)*(e.detail?clamp((e.clientX-rect.left)/rect.width,0,.999):.5))
                }}>{text}</button>
            })}
            {list.slice(1).map(({at},i)=><span key={i} className="cut-anchor">{handle(track,i+1,at)}</span>)}
          </div>
        </div>
      })}
      {action&&<div className="lane lane-action">
        <button className="lane-name" aria-pressed={active==='action'} onClick={()=>{select('action');seek(position())}}><PencilLine/>场景动作</button>
        <div className="lane-body">
          <button className="clip" style={{left:percent(from),width:percent(to-from)}} aria-pressed={active==='action'}
            onClick={()=>{select('action');seek((from+to)/2)}}>{frame.script?action:'开启'+action}</button>
          {handle('action',0,from)}{handle('action',1,to)}
        </div>
      </div>}
      <div className="needle-wrap"><div className="needle" ref={head}/></div>
    </div>
    {active==='action'?<SceneActions design={frame} change={change}/>:selected&&
      <div className="clip-settings">
        <div><strong>{names[active]}</strong><small>{sec(selected.at*duration)} – {sec(selected.end*duration)}</small></div>
        {active==='cameraSpeed'?<Range label="片段速度" value={Number(selected.value)} min={0} max={4} step={.05} unit="×"
          change={cameraSpeed=>patch({cameraSpeed},'clip-speed')}/>:
          <select aria-label={'片段'+names[active]} value={selected.value} onChange={e=>{
            const value=e.target.value
            patch({[active]:value,...(value==='operate'?{script:true}:{}),...(value==='slide'?{slideAngle:frame.slideAngle??180}:{})})
          }}>
            {Object.entries(choices[active]).filter(([id])=>id!=='tour').map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>}
      </div>}
    <p className="element-note">拖动标尺定位，选中轨道后分割。拖动分割线调整时长。{action?'点「场景动作」编辑操作内容。':''}</p>
  </div>
}
