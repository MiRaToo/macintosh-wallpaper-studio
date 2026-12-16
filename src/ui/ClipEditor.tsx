import { Fragment, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Camera, Gauge, MousePointer2, Sparkles, Scissors, Combine, Play, Pause, PencilLine, Film, Blend, Minus, Plus, SkipBack } from 'lucide-react'
import type { PreviewRange } from './Framing'
import { framingAt, mergeMove, splitMove, trimMove, type Trim } from '../art/framing'
import { MOVES, type Design } from '../art/design'
import { EFFECTS, POINTERS } from '../art/motion'
import { clipAt, clips, lanes, maxCuts, type Lane, type Cut } from '../art/tracks'
import { atTime, clamp, join, projectTime, reorder, resize, schedule, transitions, trimBoundary, type Focus } from '../art/timeline'
import { locate, sceneName } from '../art/playlist'
import { actionName } from './SceneActions'
import { Still } from './parts'
import './tracks.css'

export type Update=(frames:Design[],index:number,group?:string,phase?:number)=>void
export type Transport={
  loop?:PreviewRange; workspace:ReactNode; elapsed:RefObject<number>;playing:boolean;toggle:()=>void;seek:(index:number,fraction:number)=>void
  focus:Focus;inspect:(lane:Focus)=>void
}
type Props=Transport & {program:Design;frames:Design[];index:number;update:Update}
const labels={preset:'预设',transition:'转场',move:'镜头运动',cameraSpeed:'镜头速度',effect:'画面特效',pointer:'鼠标互动',action:'场景动作'}
const icons={preset:Film,transition:Blend,move:Camera,cameraSpeed:Gauge,effect:Sparkles,pointer:MousePointer2,action:PencilLine}
const rows:Focus[]=['preset','transition',...lanes,'action']
const choices={move:MOVES,effect:EFFECTS,pointer:POINTERS}
const sec=(s:number)=>Number(s.toFixed(2))+' 秒'
const clock=(s:number)=>Math.floor(snap(s)/60)+':'+(snap(s)%60).toFixed(1).padStart(4,'0')
const snap=(s:number)=>Math.round(s*10)/10
const isLane=(key:Focus):key is Lane=>lanes.some(l=>key===l)
const pct=(x:number)=>x*100+'%'

export default function ClipEditor({workspace,loop,program,frames,index,elapsed,playing,toggle,seek,focus,inspect,update}:Props){
  const {spans,total}=schedule(frames)
  const time=useRef<HTMLInputElement>(null),head=useRef<HTMLDivElement>(null)
  const output=useRef<HTMLOutputElement>(null),scroll=useRef<HTMLDivElement>(null)
  const grid=useRef<HTMLDivElement>(null)
  const [width,measure]=useState(900)
  const [zoom,setZoom]=useState(1)
  const [drop,mark]=useState<number>()
  const drag=useRef(false)
  const scale=width*zoom/total
  const maxZoom=Math.max(4,Math.min(500,100*total/width))
  const {frame,length}=spans[index]
  const position=()=>clamp(locate(program,elapsed.current).local/length,0,.99999999)
  const f=position()
  const selected=isLane(focus)?clipAt(frame,focus,f):undefined
  const cuts=frame.cuts??[]
  const minGap=.1/length
  const spanStyle=(start:number,end:number)=>({left:pct(start/total),width:pct((end-start)/total)})
  const step=[.1,.2,.5,1,2,5,10,15,30,60,120,300,600,1800,3600].find(t=>t*scale>=65)??3600
  useLayoutEffect(()=>{
    const el=scroll.current!
    const resize=()=>measure(el.clientWidth||1)
    const observer=new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return ()=>observer.disconnect()
  },[])
  function paint(follow=false){
    const t=projectTime(frames,elapsed.current,program.speed)
    if(time.current)time.current.value=String(t)
    if(head.current)head.current.style.left=pct(t/total)
    if(output.current)output.current.value=clock(t)+' / '+clock(total)
    const el=scroll.current
    if(!drag.current&&follow&&el&&zoom>1){
      const x=t*scale
      if(x<el.scrollLeft||x>el.scrollLeft+el.clientWidth)el.scrollLeft=x-el.clientWidth*.2
    }
  }
  useLayoutEffect(()=>paint(true),[zoom,index])
  useLayoutEffect(()=>paint())
  useEffect(()=>{
    if(!playing)return
    let id=0
    function tick(){paint(true);id=requestAnimationFrame(tick)}
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  })
  function seekGlobal(t:number){
    const p=atTime(frames,t)
    seek(p.index,p.fraction)
  }
  function replace(i:number,patch:Partial<Design>,at:number,group?:string){
    const next=frames.slice()
    next[i]={...next[i],...patch}
    update(next,i,group,at)
  }
  function split(){
    if(!selected||!isLane(focus)||cuts.length>=maxCuts)return
    let at=snap(position()*length)/length
    if(at<=selected.at+minGap||at>=selected.end-minGap)at=(selected.at+selected.end)/2
    if(selected.end-selected.at<2*minGap)return
    if(focus==='move'){
      replace(index,splitMove(frame,at),at)
      return
    }
    const entry={lane:focus,value:selected.value,at} as Cut
    replace(index,{cuts:[...cuts,entry].sort((a,b)=>a.at-b.at)},at)
  }
  function merge(){
    if(!selected)return
    const at=selected.at||selected.end
    const next=focus==='move'?mergeMove(frame,at):{cuts:cuts.filter(c=>c.lane!==focus||c.at!==at)}
    replace(index,next,position())
  }
  function trim(i:number,lane:Lane|'action',n:number,seconds:number){
    const s=spans[i]
    const result=trimBoundary(s.frame,lane,n,snap(seconds)/s.length)
    inspect(lane)
    replace(i,result.frame,result.at,lane+n)
  }
  // Capture on the stable grid: the dragged segment may be resized or
  // reordered under the pointer. Drag distances use the initial scale.
  function capture(e:PointerEvent,move:(delta:number)=>void,done?:()=>void){
    if(e.button!==0)return
    e.preventDefault()
    e.stopPropagation()
    const el=grid.current!,view=scroll.current!
    const origin=e.clientX+view.scrollLeft
    const id=e.pointerId
    drag.current=true
    el.setPointerCapture(id)
    el.onpointermove=event=>{
      if(event.pointerId!==id)return
      const rect=view.getBoundingClientRect()
      if(event.clientX<rect.left+16)view.scrollLeft-=12
      if(event.clientX>rect.right-16)view.scrollLeft+=12
      move((event.clientX+view.scrollLeft-origin)/scale)
    }
    el.onlostpointercapture=()=>{
      drag.current=false
      el.onpointermove=null
      el.onlostpointercapture=null
      done?.()
    }
  }
  function movePreset(e:PointerEvent<HTMLButtonElement>,i:number){
    const el=e.currentTarget,rect=el.getBoundingClientRect()
    const start=spans[i].start+(e.clientX-rect.left)/scale
    inspect('preset')
    seek(i,.5)
    let target=i
    capture(e,delta=>{
      if(Math.abs(delta*scale)<4)return
      target=atTime(frames,start+delta).index
      el.style.translate=delta*scale+'px'
      el.classList.add('lifting')
      mark(target)
    },()=>{
      el.style.translate=''
      el.classList.remove('lifting')
      mark(undefined)
      if(target!==i)update(reorder(frames,i,target),target,undefined,.5)
    })
  }
  function lensEdit(i:number,mid:number,mode:Trim,delta:number){
    const {frame,length}=spans[i]
    const r=framingAt(frame,mid)
    const current=mode==='end'?r.end:r.start
    const d=trimMove(frame,mid,mode,snap(current*length+delta)/length)
    const next=framingAt(d,mid)
    const point=mode==='start'?next.start:mode==='end'?Math.min(next.end,r.clip.end-1e-7):(next.start+next.end)/2
    replace(i,d,point,'lens'+mode+mid)
  }
  function moveHandle(i:number,mid:number,mode:'start'|'end',at:number,small:boolean){
    const name=mode==='start'?'入点':'出点'
    return <button className={'lens-edge lens-'+mode+(small?' outside':'')} style={{left:pct(at)}} title={'运镜'+name+' · '+sec(at*spans[i].length)}
      aria-label={'第 '+(i+1)+' 幕运镜'+name}
      onKeyDown={e=>{
        if(!['ArrowRight','ArrowLeft'].includes(e.key))return
        e.preventDefault()
        e.stopPropagation()
        lensEdit(i,mid,mode,(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1:.1))
      }}
      onPointerDown={e=>{
        inspect('move')
        seek(i,mid)
        capture(e,delta=>lensEdit(i,mid,mode,delta))
      }}/>
  }
  function changeLength(i:number,value:number){
    inspect('preset')
    replace(i,resize(frames[i],snap(value)),.5,'duration')
  }
  function changeJoin(i:number,value:number){
    inspect('transition')
    const {max,kind}=join(frames,i)
    const duration=clamp(snap(value),0,max)
    replace(i,{transition:duration===0?'cut':kind==='cut'?'pixel':kind,transitionSeconds:duration||undefined},
      1-Math.max(.001,duration*.25)/spans[i].length,'transition')
  }
  const grip=(i:number,lane:Lane|'action',n:number,at:number)=>{
    const seconds=at*spans[i].length
    return <button className="cut-handle" style={{left:pct(at)}} title={sec(spans[i].start+seconds)}
      aria-label={'第 '+(i+1)+' 幕 '+(lane==='action'?(n?'动作结束':'动作开始'):labels[lane]+'分割点 '+n)}
      onKeyDown={e=>{
        if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
        e.preventDefault()
        e.stopPropagation()
        trim(i,lane,n,seconds+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:.1))
      }}
      onPointerDown={e=>{seek(i,at);capture(e,delta=>trim(i,lane,n,seconds+delta))}}/>
  }
  return <div className="clip-editor">
    <div className="clip-toolbar">
      <button aria-label="回到开头" title="回到开头" onClick={()=>seek(0,0)}><SkipBack/></button>
      <button aria-label={playing?'暂停编排':'播放编排'} onClick={toggle}>{playing?<Pause/>:<Play/>}</button>
      <output ref={output}/>
      <button onClick={split} disabled={!selected||selected.end-selected.at<2*minGap||cuts.length>=maxCuts} title="在播放头处分割当前轨道"><Scissors/>分割</button>
      <button onClick={merge} disabled={!selected||(!selected.at&&selected.end===1)} title="与相邻片段合并，保留左侧设置"><Combine/>合并</button>
      <small className="track-tip">{focus==='move'?'拖动两端裁切，拖动中间平移。空白段保持首尾取景。':'拖动预设换序，拉右边缘改时长，拖动转场图标调整过渡时间'}</small>
      <div className="zoom-tools">
        {workspace}
        <button aria-label="缩小时间轴" disabled={zoom<=1} onClick={()=>setZoom(Math.max(1,zoom/1.6))}><Minus/></button>
        <button title="显示完整编排" onClick={()=>setZoom(1)}>适配</button>
        <button aria-label="放大时间轴" disabled={zoom>=maxZoom} onClick={()=>setZoom(Math.min(maxZoom,zoom*1.6))}><Plus/></button>
      </div>
    </div>
    <div className="track-workspace">
      <div className="track-labels">
        <small>时间 · 秒</small>
        {rows.map(key=>{
          const Icon=icons[key]
          return <button key={key} className={'lane-name row-'+key} aria-pressed={focus===key}
            onClick={()=>{inspect(key);seek(index,position())}}><Icon/>{labels[key]}</button>
        })}
      </div>
      <div className="track-scroll" ref={scroll}>
        <div className="clip-grid" ref={grid} style={{width:pct(zoom)}}>
          <div className="ruler">
            {Array.from({length:Math.ceil(total/step)},(_,i)=>i*step).filter(t=>(total-t)*scale>30).map(t=>
              <span key={t} style={{left:pct(t/total)}}>{Number(t.toFixed(1))}s</span>)}
            <span style={{right:0}}>{Number(total.toFixed(2))}s</span>
            <input type="range" min={0} max={total} step={.01} ref={time} aria-label="编排播放头"
              onChange={e=>seekGlobal(e.currentTarget.valueAsNumber)}/>
          </div>
          <div className="track-row row-preset">
            {spans.map(({frame:d,index:i,start,length,end})=><Fragment key={i}>
              <button className={'scene-tile'+(drop===i?' drop-target':'')} style={spanStyle(start,end)}
                aria-pressed={index===i} aria-label={'第 '+(i+1)+' 幕 '+sceneName(d)} title={sceneName(d)+' · '+sec(length)+' · 拖动换序'}
                onPointerDown={e=>movePreset(e,i)} onClick={e=>{if(!e.detail){inspect('preset');seek(i,.5)}}}>
                <Still design={d} width={120} height={76}/>
                <span>{i+1} · {sceneName(d)}<small>{sec(length)}</small></span>
              </button>
              <button className="end-grip" aria-label={'第 '+(i+1)+' 幕时长'} title={'拖动调整时长 · '+sec(length)}
                style={{left:pct(end/total)}} onPointerDown={e=>{seek(i,.5);capture(e,delta=>changeLength(i,length+delta))}}
                onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){
                  e.preventDefault();e.stopPropagation();changeLength(i,length+(e.key==='ArrowRight' ? .1 : -.1))
                }}}/>
            </Fragment>)}
          </div>
          <div className="track-row row-transition">
            {spans.map(({index:i,end,length})=>{
              const {duration,kind}=join(frames,i)
              const loop=i===frames.length-1
              const label=transitions[kind]+' · '+sec(duration)+(loop?' · 回到开头':'')
              return <Fragment key={i}>
                <div className="join-band" style={spanStyle(end-duration/2,loop?end:end+duration/2)}/>
                {loop&&<div className="join-band" style={spanStyle(0,duration/2)}/>}
                <button className={'join-point'+(loop?' final-join':'')} aria-pressed={focus==='transition'&&index===i}
                  title={label+' · 拖动调整转场'} aria-label={'第 '+(i+1)+' 幕转场 '+label} style={{left:pct(end/total)}}
                  onClick={e=>{if(!e.detail){inspect('transition');seek(i,.95)}}}
                  onPointerDown={e=>{
                    inspect('transition')
                    seek(i,1-Math.max(.001,duration*.25)/length)
                    capture(e,delta=>changeJoin(i,duration+2*delta*(loop?-1:1)))
                  }}><Blend/></button>
              </Fragment>
            })}
          </div>
          {lanes.map(track=><div key={track} className={'track-row lane-'+track}>
            {spans.map(({frame:d,index:i,start,end,length})=>{
              const list=clips(d,track)
              return <div className="track-cell" style={spanStyle(start,end)} key={i}>
                {list.map(({at,end:to,value},n)=>{
                  const text=track==='cameraSpeed'?value+'×':(choices[track] as Record<string,string>)[value]
                  const label=labels[track]+' '+text+' · '+sec(start+at*length)+' – '+sec(start+to*length)
                  if(track==='move'){
                    const mid=(at+to)/2
                    const {start:a,end:b}=framingAt(d,mid)
                    const active=focus===track&&index===i&&f>=at&&f<to
                    const small=(b-a)*length*scale<36
                    const handles=active||(to-at)*length*scale>82
                    return <Fragment key={n}>
                      <button className={'clip motion-clip'+(small?' narrow':'')} aria-pressed={active}
                        style={{left:pct(a),width:pct(b-a)}} aria-label={labels.move+' '+text+' · '+sec(start+a*length)+' – '+sec(start+b*length)} title={text+' · '+sec((b-a)*length)+' · 拖动平移'}
                        onClick={e=>{if(!e.detail){inspect(track);seek(i,(a+b)/2)}}}
                        onPointerDown={e=>{
                          inspect(track)
                          const rect=e.currentTarget.getBoundingClientRect()
                          seek(i,a+(b-a)*clamp((e.clientX-rect.left)/rect.width,0,.9999))
                          capture(e,delta=>{if(Math.abs(delta*scale)>2)lensEdit(i,mid,'move',delta)})
                        }}>{text}</button>
                      {handles&&moveHandle(i,mid,'start',a,small)}
                      {handles&&moveHandle(i,mid,'end',b,small)}
                    </Fragment>
                  }
                  return <button className="clip" key={n} style={{left:pct(at),width:pct(to-at)}}
                    aria-pressed={focus===track&&index===i&&f>=at&&f<to} aria-label={label} title={label}
                    onClick={e=>{
                      inspect(track)
                      const rect=e.currentTarget.getBoundingClientRect()
                      seek(i,at+(to-at)*(e.detail?clamp((e.clientX-rect.left)/rect.width,0,.999):.5))
                    }}>{text}</button>
                })}
                {list.slice(1).map(({at},n)=><Fragment key={'h'+n}>{grip(i,track,n+1,at)}</Fragment>)}
              </div>
            })}
          </div>)}
          <div className="track-row lane-action">
            {spans.map(({frame:d,index:i,start,end,length})=>{
              const action=actionName(d)
              const from=d.actionIn??0,to=d.actionOut??1
              return <div className="track-cell" style={spanStyle(start,end)} key={i}>
                <button className="clip" aria-pressed={focus==='action'&&i===index}
                  style={{left:pct(from),width:pct(to-from)}} title={sec(start+from*length)+' – '+sec(start+to*length)}
                  onClick={()=>{inspect('action');seek(i,(from+to)/2)}}>
                  {action?(d.script&&d.autoAction!==false?action:'开启'+action):'图案动作'}{action&&(d.actionRepeat??1)>1?' ×'+d.actionRepeat:''}
                </button>
                {action&&<>{grip(i,'action',0,from)}{grip(i,'action',1,to)}</>}
              </div>
            })}
          </div>
          {loop&&spans[loop.index]&&<div className="loop-region" style={spanStyle(spans[loop.index].start+loop.start*spans[loop.index].length,spans[loop.index].start+loop.end*spans[loop.index].length)}/>}
          <div className="needle" ref={head}/>
        </div>
      </div>
    </div>
  </div>
}
