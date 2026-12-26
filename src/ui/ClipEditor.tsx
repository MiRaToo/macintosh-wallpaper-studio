import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { Camera, Gauge, MousePointer2, Sparkles, Scissors, Combine, Play, Pause, PencilLine, Film, Blend, Minus, Plus, SkipBack, Diamond } from 'lucide-react'
import { isLane, names, type PreviewRange, type Tools } from './trackTools'
import { activePath, cueLabels, cueTime, type MouseCue } from '../art/mouse'
import { keyTime, minTime, type Region } from '../art/score'
import { MOVES, type Design } from '../art/design'
import { EFFECTS, POINTERS } from '../art/motion'
import { lanes, type Lane } from '../art/tracks'
import { atTime, clamp, join, projectTime, reorder, resize, roundTime, transitions, trimBoundary, type Focus } from '../art/timeline'
import { locate, sceneName } from '../art/playlist'
import { actionName } from './SceneActions'
import { NumericEdit, scrubHint, useScrub } from './NumberInput'
import { Still } from './parts'
import { useTimelineSelection } from './TimelineSelection'
import './tracks.css'
import './selection.css'

export type Update=(frames:Design[],index:number,group?:string,phase?:number,resetScore?:boolean)=>void
export type Transport={
  tracks?:Tools; loop?:PreviewRange; elapsed:RefObject<number>;playing:boolean;toggle:()=>void;seek:(index:number,fraction:number)=>void
  focus:Focus;inspect:(lane:Focus)=>void
}
type Props=Transport & {program:Design;frames:Design[];index:number;update:Update}
const labels={preset:'预设',transition:'转场',move:'镜头运动',cameraSpeed:'镜头速度',effect:'画面特效',pointer:'鼠标互动',action:'场景动作'}
const icons={preset:Film,transition:Blend,move:Camera,cameraSpeed:Gauge,effect:Sparkles,pointer:MousePointer2,action:PencilLine}
const rows:Focus[]=['preset','transition',...lanes,'action']
function regionName(lane:Lane,c:Region){
  if(lane==='move')return c.move==='fixed'?'手动取景':MOVES[c.move!]
  if(lane==='effect')return EFFECTS[c.effect!]
  if(lane==='pointer'&&activePath(c))return '鼠标路径'+(c.mouse!.events.length?' · '+c.mouse!.events.length+' 个动作':'')
  if(lane==='pointer')return [...new Set(c.keys.map(k=>POINTERS[k.value as keyof typeof POINTERS]))].join(' → ')
  const rates=c.keys.map(k=>Number((k.value as number).toFixed(2)))
  const low=Math.min(...rates),high=Math.max(...rates)
  return (low===high?String(low):low+'–'+high)+'×'
}
const sec=(s:number)=>Number(s.toFixed(2))+' 秒'
const clock=(s:number)=>Math.floor(roundTime(s)/60)+':'+(roundTime(s)%60).toFixed(2).padStart(5,'0')
const snap=(s:number)=>Math.round(s*10)/10
const pct=(x:number)=>x*100+'%'

export default function ClipEditor({tracks,loop,program,frames,index,elapsed,playing,toggle,seek,focus,inspect,update}:Props){
  const tools=tracks!
  const begin=useContext(NumericEdit)
  const {spans,total,r:selected}=tools
  const time=useRef<HTMLInputElement>(null),head=useRef<HTMLDivElement>(null)
  const output=useRef<HTMLOutputElement>(null),scroll=useRef<HTMLDivElement>(null)
  const grid=useRef<HTMLDivElement>(null)
  const [width,measure]=useState(900)
  // A trim changes the content length, never the seconds visible in one
  // viewport. Only an explicit zoom or Fit command changes that measure.
  const [visible,setVisible]=useState(total)
  const anchor=useRef<{time:number;x:number}|undefined>(undefined)
  const [drop,mark]=useState<number>()
  const drag=useRef(false)
  const extent=Math.max(total,visible)
  const scale=width/visible
  const group=useTimelineSelection(tools,grid,scale,(e,move,done)=>capture(e,move,done,true,false))
  const minVisible=Math.min(total/4,width/180)
  const {length}=spans[index]
  const playhead=()=>projectTime(frames,elapsed.current,program.speed)
  const scrubTime=useScrub({value:playhead,min:0,max:total-1e-6,step:.1,change:seekGlobal,format:clock})
  const position=()=>clamp(locate(program,elapsed.current).local/length,0,.99999999)
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(drag.current||!isLane(focus)||e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
        (e.target instanceof HTMLElement&&e.target.closest('input:not([type=range]),textarea,select,[contenteditable]'))||
        document.querySelector('[role=dialog]'))return
      if(e.code==='KeyK'){e.preventDefault();tools.toggleKey(playhead())}
      if(focus==='pointer'&&e.code==='KeyH'){e.preventDefault();tools.holdPoint()}
      if(focus==='pointer'&&e.code==='KeyC'){e.preventDefault();tools.addMouseCue('click',playhead())}
      if(!playing&&(e.key==='Delete'||e.key==='Backspace')){
        e.preventDefault()
        if(focus==='pointer'&&tools.mouseTab==='events')tools.removeCue()
        else if(tools.inside)tools.toggleKey()
        else tools.remove()
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  function zoom(seconds:number){
    const el=scroll.current!
    const t=playhead(),x=t*scale-el.scrollLeft
    anchor.current=x>=0&&x<=width?{time:t,x}:{time:(el.scrollLeft+width/2)/scale,x:width/2}
    setVisible(seconds)
  }
  const spanStyle=(start:number,end:number)=>({left:pct(start/extent),width:pct((end-start)/extent)})
  const step=[.1,.2,.5,1,2,5,10,15,30,60,120,300,600,1800,3600].find(t=>t*scale>=65)??3600
  useLayoutEffect(()=>{
    const el=scroll.current!
    const resize=()=>measure(el.getBoundingClientRect().width||1)
    const observer=new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return ()=>observer.disconnect()
  },[])
  function paint(follow=false){
    const t=projectTime(frames,elapsed.current,program.speed)
    if(time.current)time.current.value=String(t)
    if(head.current)head.current.style.left=pct(t/extent)
    if(output.current)output.current.value=clock(t)+' / '+clock(total)
    const el=scroll.current
    if(!drag.current&&follow&&el&&total>visible){
      const x=t*scale
      if(x<el.scrollLeft||x>el.scrollLeft+el.clientWidth)el.scrollLeft=x-el.clientWidth*.2
    }
  }
  useLayoutEffect(()=>{
    const fixed=anchor.current
    if(fixed&&scroll.current)scroll.current.scrollLeft=fixed.time*scale-fixed.x
    anchor.current=undefined
  },[visible])
  useLayoutEffect(()=>paint(true),[index,tools.k,tools.time])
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
    if(isLane(focus))tools.go(focus,t)
    else seek(p.index,p.fraction)
  }
  function replace(i:number,patch:Partial<Design>,at:number,group?:string){
    const next=frames.slice()
    next[i]={...next[i],...patch}
    update(next,i,group,at)
  }
  function trim(i:number,lane:Lane|'action',n:number,seconds:number){
    const s=spans[i]
    const result=trimBoundary(s.frame,lane,n,snap(seconds)/s.length)
    inspect(lane)
    replace(i,result.frame,result.at,lane+n)
  }
  // Capture on the stable grid: the dragged segment may be resized or
  // reordered under the pointer. Drag distances use the initial scale.
  function capture(e:PointerEvent,move:(delta:number,event:globalThis.PointerEvent)=>void,done?:(cancel:boolean)=>void,autoScroll=true,edit=true){
    if(e.button!==0)return
    e.preventDefault()
    e.stopPropagation()
    const el=grid.current!,view=scroll.current!
    const x=(event:{clientX:number})=>event.clientX+(autoScroll?view.scrollLeft:0)
    const origin=x(e)
    const id=e.pointerId
    drag.current=true
    let finish:((cancel:boolean)=>void)|undefined
    el.setPointerCapture(id)
    el.onpointermove=event=>{
      if(event.pointerId!==id)return
      const rect=view.getBoundingClientRect()
      if(autoScroll&&event.clientX<rect.left+16)view.scrollLeft-=12
      if(autoScroll&&event.clientX>rect.right-16)view.scrollLeft+=12
      if(edit&&!finish)finish=begin(()=>{}).finish
      move((x(event)-origin)/scale,event)
    }
    const stop=(cancel:boolean)=>{
      if(!drag.current)return
      drag.current=false
      el.onpointermove=el.onpointerup=el.onpointercancel=el.onlostpointercapture=null
      window.removeEventListener('keydown',cancelKey,true)
      window.removeEventListener('blur',abort)
      if(el.hasPointerCapture(id))el.releasePointerCapture(id)
      done?.(cancel)
      finish?.(cancel)
    }
    const abort=()=>stop(true)
    function cancelKey(event:KeyboardEvent){
      if(event.key!=='Escape'&&!((event.metaKey||event.ctrlKey)&&event.code==='KeyZ'))return
      event.preventDefault()
      event.stopPropagation()
      abort()
    }
    el.onpointerup=event=>{if(event.pointerId===id)stop(false)}
    el.onpointercancel=el.onlostpointercapture=abort
    window.addEventListener('blur',abort)
    window.addEventListener('keydown',cancelKey,true)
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
  function cueButtons(c:Region,n:number,cue:MouseCue,j:number){
    const at=cueTime(c,cue),end=cueTime(c,cue,true)
    const dragging=cue.type==='drag'
    function handle(edge:'down'|'up'|'both'){
      const up=edge==='up',both=edge==='both',t=up?end:at
      const name=dragging&&!both?up?'松开':'按下':cueLabels[cue.type]
      const label='互动'+(n+1)+' '+name+' '+(j+1)
      return <button {...group.marker(cue)} className={both?'mouse-drag':'mouse-marker '+cue.type+(up?' release':'')}
        aria-label={label} aria-pressed={group.batch?group.marks.has(cue):selected===c&&tools.mouseTab==='events'&&tools.cue===j}
        title={name+' · '+sec(t)+(both?' – '+sec(end)+' · 整体移动':' · 左右拖动改时间')}
        style={both?spanStyle(at,end):{left:pct(t/extent)}}
        onClick={e=>{if(!e.detail)tools.selectCue(c,j,up)}}
        onKeyDown={e=>{
          if(e.key==='Delete'||e.key==='Backspace'){
            e.stopPropagation();e.preventDefault();tools.removeCue(c,j);return
          }
          if(!['ArrowLeft','ArrowRight'].includes(e.key))return
          e.preventDefault();e.stopPropagation()
          tools.moveCue(c,j,t+(e.shiftKey?.1:.01)*(e.key==='ArrowLeft'?-1:1),edge)
        }}
        onPointerDown={e=>{
          tools.selectCue(c,j,up)
          capture(e,delta=>{
            if(Math.abs(delta*scale)>1)tools.moveCue(c,j,roundTime(t+delta),edge,String(e.timeStamp))
          })
        }}/>
    }
    return <Fragment key={'cue'+j}>{dragging&&handle('both')}{handle('down')}{dragging&&handle('up')}</Fragment>
  }
  function regionButtons(lane:Lane,c:Region,n:number){
    const name=names[lane],text=regionName(lane,c),active=focus===lane&&selected===c
    const width=(c.end-c.start)*scale,small=width<36
    const label=name+' '+text+' · '+sec(c.start)+' – '+sec(c.end)
    function dragRegion(e:PointerEvent<HTMLButtonElement>,mode:'move'|'start'|'end'){
      const pointer=clamp(e.clientX-grid.current!.getBoundingClientRect().left,0,total*scale)/scale
      tools.go(lane,clamp(pointer,c.start,c.end-1e-6))
      const origin=mode==='end'?c.end:c.start
      const targets=[...spans.map(s=>s.start),total,...tools.items(lane).filter(r=>r!==c).flatMap(r=>[r.start,r.end])]
      const gesture=String(e.timeStamp)
      let started=false
      capture(e,delta=>{
        if(!started&&Math.abs(delta*scale)<3)return
        started=true
        let t=snap(origin+delta)
        if(!e.altKey){
          let distance=Math.min(.35,5/scale)
          for(const edge of targets)for(const to of mode==='move'?[edge,edge-(c.end-c.start)]:[edge]){
            const diff=Math.abs(to-origin-delta)
            if(diff<distance){distance=diff;t=to}
          }
        }
        tools.trim(lane,c,mode,t,mode==='move'&&e.shiftKey,gesture)
      })
    }
    function nudge(e:React.KeyboardEvent,mode:'start'|'end'|'move',at:number){
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return
      e.preventDefault();e.stopPropagation()
      tools.trim(lane,c,mode,at+(e.shiftKey?1:.1)*(e.key==='ArrowLeft'?-1:1))
    }
    return <Fragment key={n}>
      <button className={'clip region'+(lane==='move'?' motion-clip':'')+(small?' narrow':'')} style={spanStyle(c.start,c.end)}
        aria-label={label} aria-pressed={active} title={label+' · 拖动移动，Shift 拖动复制，Option 取消吸附'}
        onKeyDown={e=>nudge(e,'move',c.start)} onPointerDown={e=>dragRegion(e,'move')}
        onClick={e=>{if(!e.detail)tools.go(lane,(c.start+c.end)/2)}}>
        {text}{width>128&&<small> {sec(c.end-c.start)}</small>}
      </button>
      {(!small||active)&&(['start','end'] as const).map(mode=>
        <button key={mode} className={'lens-edge lens-'+mode+(small?' outside':'')} style={{left:pct(c[mode]/extent)}}
          title={sec(c[mode])} aria-label={name+(n+1)+(mode==='start'?'入点':'出点')}
          onKeyDown={e=>nudge(e,mode,c[mode])} onPointerDown={e=>dragRegion(e,mode)}/>)}
      {activePath(c)&&c.mouse!.events.map((cue,j)=>cueButtons(c,n,cue,j))}
      {c.keys.map((key,j)=>{
        const at=keyTime(c,key),edge=j===0||j===c.keys.length-1
        const hidden=edge&&(!active||width<64)
        return <button {...group.marker(key)} key={'k'+j} aria-label={name+(n+1)+' 关键帧 '+(j+1)} title={'关键帧 '+(j+1)+' · '+sec(at)+' · Shift 加选，Option 拖动选区复制'}
          className={'key-dot'+(edge?' endpoint':'')+(hidden?' muted-edge':'')} aria-pressed={group.batch?group.marks.has(key):active&&tools.k===j}
          style={{left:pct(at/extent),marginLeft:edge?Math.min(16,width*.21)*(j?-1:1):0}}
          onClick={e=>{if(!e.detail)tools.keyAt(lane,c,j)}}
          onKeyDown={e=>{
            if(edge||!['ArrowLeft','ArrowRight'].includes(e.key))return
            e.preventDefault();e.stopPropagation()
            tools.retimeKey(lane,c,j,at+(e.shiftKey?1:.1)*(e.key==='ArrowLeft'?-1:1))
          }}
          onPointerDown={e=>{
            tools.keyAt(lane,c,j)
            capture(e,delta=>{if(!edge&&Math.abs(delta*scale)>2)tools.retimeKey(lane,c,j,snap(at+delta))})
          }}/>
      })}
    </Fragment>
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
      <output ref={output} className="drag-value" title={'移动播放头 · '+scrubHint} {...scrubTime}/>
      {!group.batch&&<>
        <button onClick={tools.split} disabled={!selected||selected.end-selected.start<2*minTime} aria-label="分割" title="在播放头处分割当前轨道"><Scissors/><span>分割</span></button>
        <button onClick={tools.merge} disabled={!tools.neighbor} aria-label="合并" title="合并相邻片段，沿用左段类型"><Combine/><span>合并</span></button>
        {isLane(focus)&&<button onClick={()=>tools.add(playhead())} aria-label="片段" title="从播放头插入，替换同轨重叠部分"><Plus/><span>片段</span></button>}
        {isLane(focus)&&<button disabled={!selected} onClick={()=>tools.toggleKey(playhead())} aria-label="关键帧" title="K · 在播放头增删关键帧"><Diamond/><span>关键帧</span></button>}
      </>}
      <div className="key-tools">{group.buttons}</div>
      <small className="track-tip">{focus==='pointer'?'K 加帧 · C 单击 · 拖动圆点调时间':isLane(focus)?'同轨覆盖 · Shift 拖动复制':'拖动预设换序，拉右边缘改时长，拖动转场调整过渡时间'}</small>
      <div className="zoom-tools">
        <button aria-label="缩小时间轴" disabled={visible>=total} onClick={()=>zoom(Math.min(total,visible*1.6))}><Minus/></button>
        <button title={"显示完整编排 · 当前每秒 "+Number(scale.toFixed(2))+" 像素"} onClick={()=>zoom(total)}>适配</button>
        <button aria-label="放大时间轴" disabled={visible<=minVisible} onClick={()=>zoom(Math.max(minVisible,visible/1.6))}><Plus/></button>
      </div>
    </div>
    <div className="track-workspace">
      <div className="track-labels">
        <small>时间 · 秒</small>
        {rows.map(key=>{
          const Icon=icons[key]
          return <button key={key} className={'lane-name row-'+key} aria-pressed={focus===key}
            onClick={()=>{group.clear();inspect(key);seek(index,position())}}><Icon/>{labels[key]}</button>
        })}
      </div>
      <div className="track-scroll" ref={scroll}>
        <div className={'clip-grid'+(group.armed||group.box?' selecting':'')+(group.shift?' shifting':'')} ref={grid}
          onPointerDownCapture={group.down}
          style={{width:pct(extent/visible),'--group-delta':(group.shift?.delta??0)*scale+'px'} as React.CSSProperties}>
          <div className="ruler" style={{'--tick':step*scale/5+'px'} as React.CSSProperties}>
            {Array.from({length:Math.ceil(extent/step)},(_,i)=>i*step).filter(t=>(extent-t)*scale>24&&Math.abs(total-t)*scale>45).map(t=>
              <span key={t} style={{left:pct(t/extent)}}>{Number(t.toFixed(1))}s</span>)}
            <span style={{right:pct(1-total/extent)}}>{Number(total.toFixed(2))}s</span>
            <input type="range" min={0} max={total} step={.01} ref={time} style={{width:pct(total/extent)}} aria-label="编排播放头"
              onPointerDown={e=>{
                if(e.button!==0)return
                const t=(e.clientX-grid.current!.getBoundingClientRect().left)/scale
                const jump=(delta:number)=>seekGlobal(clamp(roundTime(t+delta),0,total))
                capture(e,jump)
                jump(0)
              }}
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
                style={{left:pct(end/extent)}} onPointerDown={e=>{seek(i,.5);capture(e,delta=>changeLength(i,length+delta),undefined,false)}}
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
                  title={label+' · 拖动调整转场'} aria-label={'第 '+(i+1)+' 幕转场 '+label} style={{left:pct(end/extent)}}
                  onClick={e=>{if(!e.detail){inspect('transition');seek(i,.95)}}}
                  onPointerDown={e=>{
                    inspect('transition')
                    seek(i,1-Math.max(.001,duration*.25)/length)
                    capture(e,delta=>changeJoin(i,duration+2*delta*(loop?-1:1)))
                  }}><Blend/></button>
              </Fragment>
            })}
          </div>
          {lanes.map(track=><div key={track} data-lane={track} className={'track-row lane-'+track}>
            {spans.slice(1).map(s=><span key={s.index} className="scene-boundary" style={{left:pct(s.start/extent)}}/>)}
            {tools.items(track).map((c,n)=>regionButtons(track,c,n))}
            {group.batch&&group.batch.parts.map((p,i)=>p.lane===track&&p.end>p.start&&
              <span key={'selection'+i} className="picked-span" style={spanStyle(p.start,p.end)}/>)}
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
          {total<visible&&<div className="timeline-tail" aria-hidden="true" style={{left:pct(total/extent)}} onPointerDown={()=>seekGlobal(total)}/>}
          {loop&&<div className="loop-region" style={spanStyle(loop.start,loop.end)}/>}
          <div className="needle" ref={head}/>
          {group.overlay}
        </div>
      </div>
    </div>
  </div>
}
