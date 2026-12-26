import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject, type CSSProperties } from 'react'
import { Popover } from '@base-ui/react/popover'
import { Check, ChevronDown, Expand, Gauge, Grid2X2, Heart, Maximize, Minimize, Monitor, Pause, Play, Plus, Smartphone, Square } from 'lucide-react'
import MouseOverlay from './MouseOverlay'
import type { PreviewRange, Tools } from './trackTools'
import { atTime, projectTime } from '../art/timeline'
import { limit, type FramingPoint } from '../art/framing'
import { atRegion, type Region } from '../art/score'
import { lanes, resolveClips } from '../art/tracks'
import { actionTime } from '../art/story'
import { locate, sceneName, seekScene } from '../art/playlist'
import { playlist, shotLength, activeIds, aspect, LAYOUTS, cameraLoop, cameraProgress, cameraPosition, flowing, wrap, POSITIONS, RATIOS, tourLayouts, type Design, type Ratio } from '../art/design'
import { Surface } from '../art/surface'
import { boardDimensions, frameCorners, homeView, pointOnPlane, zoomView, type Camera } from '../art/camera'
import { type Edit } from '../state'
import { Popup } from './parts'
import { PointerPulse, stepSpeed } from '../art/motion'
import { MotionControls, Playback, type MotionChange } from './MotionControls'
import { useScrub } from './NumberInput'
import TopBar from './TopBar'

type Props={
  pointerTools?:Tools; navigate:()=>void;loop?:PreviewRange;framing?:{label:string;point:FramingPoint;pan:(x:number,y:number)=>void;finish:()=>void}
  seekVersion:number; onSegment:(segment:Design|Region|undefined)=>void; program:Design; onScene:(index:number)=>void; design:Design; edit:Edit; motion:MotionChange; playing:boolean; active:boolean; toggle:()=>void
  elapsed:RefObject<number>; liked:boolean; like:()=>void
  editIcon:(id?:string)=>void
  topView:boolean; setTopView:(v:boolean)=>void
}

function RatioMenu({design,edit}:Pick<Props,'design'|'edit'>) {
  const Device=aspect(design.ratio)<1 ? Smartphone : design.ratio==='1:1'?Square:Monitor
  return <Popup label="画面比例" className="glass ratio-button" align="start" side="top"
      trigger={<><Device size={17}/><span>{design.ratio}</span><ChevronDown size={14}/></>}>
    <div className="choice-list">
      {(Object.keys(RATIOS) as Ratio[]).map(key=>{
        const a=aspect(key)
        const style={width:Math.round(19*Math.min(a,1)),height:Math.round(19*Math.min(1/a,1))}
        return <Popover.Close key={key} className="choice" onClick={()=>edit({ratio:key})}>
          <span className="ratio-symbol"><i style={style}/></span>
          {key}
          <small>{{'16:9':'宽屏','16:10':'MacBook','21:9':'超宽屏','4:3':'平板','1:1':'方形','9:16':'竖屏','9:19.5':'手机'}[key]}</small>
          {design.ratio===key && <Check size={16}/>}
        </Popover.Close>
      })}
    </div>
  </Popup>
}
type Drag={camera:Camera; origin:[number,number]; x:number; y:number; id:number; moving:boolean; width:number; middle:[number,number]
  target?:{id:string;key:string};shift:[number,number]}

function Timeline({design,elapsed,paint}:Pick<Props,'design'|'elapsed'>&{paint:()=>void}) {
  const [,refresh]=useState(0)
  const loop=cameraLoop(design)
  const frames=playlist(design)
  const still=!!frames||!!design.cuts?.length||!!design.framing||!!design.script||design.move==='track'||design.cameraSpeed===0
  const fraction=still?(elapsed.current/loop)%1:cameraProgress(design,elapsed.current)
  const position=Math.round(fraction*6000)
  const seconds=Math.round(fraction*loop)
  const label=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  const stops=!still&&design.move==='tour'?tourLayouts(design.layout):[]
  const stop=stops[Math.round(position/1000)%6]
  const caption=frames?sceneName(locate(design,elapsed.current).design)+' · '+label:stop?LAYOUTS[stop]+' · '+label:label
  function seek(value:number){
    const target=Math.min(value/6000,.999999)-(still?0:design.cameraOffset??0)
    const pass=flowing(design)&&!still?Math.floor(cameraPosition(design,elapsed.current)):0
    elapsed.current=(flowing(design)&&!still?Math.max(0,pass+target):wrap(target))*loop
    paint()
    refresh(n=>n+1)
  }
  return <div className="glass timeline" style={{'--progress':fraction*100+'%'} as CSSProperties}>
    <input type="range" min={0} max={6000} value={position} step={1} aria-label="动画进度" aria-valuetext={caption}
      title="拖动选取壁纸画面" list={stops.length?'scene-times':undefined}
      onChange={e=>seek(e.currentTarget.valueAsNumber)}
      onKeyDown={e=>{
        if(e.shiftKey && frames && (e.key==='ArrowLeft'||e.key==='ArrowRight')){
          e.preventDefault()
          seek(seekScene(design,locate(design,elapsed.current).index+(e.key==='ArrowLeft'?-1:1))/loop*6000)
        }
        if(e.shiftKey && stops.length && (e.key==='ArrowLeft'||e.key==='ArrowRight')){
          e.preventDefault()
          seek((Math.round(position/1000)+(e.key==='ArrowLeft'?5:1))%6*1000)
        }
      }}/>
    {stops.length>0 && <>
      <datalist id="scene-times">{stops.map((layout,i)=><option key={layout} value={i*1000} label={LAYOUTS[layout]}/>)}</datalist>
      <div className="timeline-ticks" aria-hidden="true">{stops.slice(1).map(l=><i key={l}/>)}</div>
    </>}
    <output>{caption}</output>
  </div>
}

export default function Preview({program,pointerTools,navigate,loop,framing,seekVersion,onSegment,onScene,design,edit,motion,playing,active,toggle,elapsed,liked,like,editIcon,topView,setTopView}:Props) {
  const scrubSpeed=useScrub({value:design.speed,min:.25,max:4,step:.25,change:speed=>motion({speed}),format:n=>'播放 '+n+'×'})
  const cover = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine=useRef<Surface|null>(null)
  const latest=useRef(design)
  const [revision,refreshTime]=useState(0)
  const [pulse]=useState(()=>new PointerPulse())
  const repaint=useRef<(()=>void)|undefined>(undefined)
  const drag=useRef<Drag|null>(null)
  const [large,setLarge]=useState(false)
  const [sleeping,setSleeping]=useState(false)
  const sleepTimer=useRef(0)
  const ratio=aspect(design.ratio)
  const fullRef=useRef(false)
  const [view,changeView]=useState(homeView)
  const latestView=useRef(view)
  const [guide,showGuide]=useState(false)
  const framePath=useRef<SVGPathElement>(null)
  const outline=useRef<HTMLSpanElement>(null)
  const addAt=useRef<HTMLButtonElement>(null)
  const count=activeIds(design).length
  const vacancyName=POSITIONS[design.layout][count]
  const canMove=(design.layout==='scatter'||design.layout==='plain') && (topView||design.move!=='tour')
  const editingTour=topView && design.move==='tour'
  const shown=useMemo<Design>(()=>editingTour?{...design,move:'wander',cameraOffset:0}:topView?design:program,[editingTour,design,topView,program])
  const [boardWidth,boardHeight]=boardDimensions(design.layout,1)
  const repeating=design.layout==='plain'||design.layout==='scatter'||design.layout==='grid'
  const editPath=!!(pointerTools?.r&&!pointerTools.r.mouse?.hidden&&pointerTools.mouseTab!=='reaction'&&
    !topView&&!large&&!playing&&active)
  const guideOnly=editPath&&pointerTools?.mouseTab==='path'
  const mode=topView?' top-view'+(repeating?' repeat-view':''):''

  useLayoutEffect(()=>{
    changeView(homeView)
    if(outline.current)outline.current.hidden=true
    if(canvas.current)canvas.current.style.cursor=''
    drag.current=null
  },[topView,design.layout,design.preset,count])

  useLayoutEffect(()=>{
    pulse.reset()
    engine.current?.resetGesture()
    if(topView||!active||!playing)repaint.current?.()
  },[active,playing,topView,large,design.pointer,design.preset,pulse])

  function wake() {
    setSleeping(false)
    clearTimeout(sleepTimer.current)
    if (fullRef.current) sleepTimer.current=window.setTimeout(()=>setSleeping(true),2100)
  }
  function exit() {
    if(document.fullscreenElement===cover.current) document.exitFullscreen().catch(()=>{})
    fullRef.current=false
    setLarge(false)
    wake()
  }
  function enlarge() {
    if(fullRef.current) return exit()
    setTopView(false)
    fullRef.current=true
    setLarge(true)
    cover.current?.requestFullscreen?.().catch(()=>{/* CSS covers embedded browsers */})
    wake()
  }

  useEffect(()=>{
    const change=()=>{if(!document.fullscreenElement && fullRef.current) exit()}
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape' && fullRef.current) return exit()
      if(e.defaultPrevented||e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement)return
      if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || !active ||
         (e.target instanceof HTMLInputElement&&e.target.type!=='range') || document.querySelector('[role=dialog]'))return
      if(!topView && ['BracketLeft','BracketRight','Digit0'].includes(e.code)){
        e.preventDefault()
        const speed=e.code==='Digit0'?1:stepSpeed(latest.current.speed,e.code==='BracketLeft'?-1:1)
        motion({speed})
        wake()
        return
      }
      if(!topView && playlist(latest.current) && !(e.target instanceof HTMLInputElement) &&
        (e.key==='ArrowLeft'||e.key==='ArrowRight')){
        e.preventDefault()
        const d=latest.current
        navigate()
        elapsed.current=seekScene(d,locate(d,elapsed.current).index+(e.key==='ArrowRight'?1:-1))
        repaint.current?.()
        refreshTime(v=>v+1)
        wake()
        return
      }
      if(e.code==='KeyF') {
        e.preventDefault()
        enlarge()
      }
      if(fullRef.current)return
      if(e.code==='KeyT'){e.preventDefault();setTopView(!topView)}
      if(e.key==='Escape' && topView)setTopView(false)
      if(e.key==='0' && topView)changeView(homeView)
      if(topView && ['+','=','-'].includes(e.key)) {
        e.preventDefault()
        changeView(current=>zoomView(current,current.zoom+(e.key==='-'?-.25:.25)))
      }
    }
    document.addEventListener('fullscreenchange',change)
    window.addEventListener('keydown',key)
    return ()=>{
      window.removeEventListener('keydown',key)
      document.removeEventListener('fullscreenchange',change)
    }
  },[active,topView,setTopView,motion])
  useEffect(()=>{
    const c=canvas.current
    if(!topView || !active || !c)return
    const zoom=(e:WheelEvent)=>{
      const cam=engine.current?.current
      if(!e.ctrlKey || !cam || drag.current || !e.cancelable)return
      e.preventDefault()
      const box=c.getBoundingClientRect()
      const x=(e.clientX-box.left-box.width/2)*cam.span/box.width
      const y=(e.clientY-box.top-box.height/2)*cam.span/box.width
      changeView(v=>zoomView(v,v.zoom*Math.exp(-e.deltaY*.009),x,y))
    }
    c.addEventListener('wheel',zoom,{passive:false})
    return ()=>c.removeEventListener('wheel',zoom)
  },[topView,active])
  useEffect(()=>()=>clearTimeout(sleepTimer.current),[])
  useEffect(()=>{
    if(!large)return
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{document.body.style.overflow=previous}
  },[large])

  // Drive time imperatively. React is never part of the per-frame loop.
  // A slider or drag updates the artwork without restarting the animation
  // clock, DOM observers and event listeners on every pointer movement.
  useLayoutEffect(()=>{
    const before=latest.current
    if(topView && before.layout===shown.layout && before.preset===shown.preset &&
      (before.angle!==shown.angle || before.size!==shown.size))showGuide(true)
    latest.current=shown
    latestView.current=view
    if(outline.current && !drag.current)outline.current.hidden=true
    repaint.current?.()
  },[shown,design,view,topView,seekVersion])
  useLayoutEffect(()=>{
    const c=canvas.current!
    const surface=engine.current ??= new Surface(c)
    let clip:Design|undefined
    const currentRegions=new Map<string,Region|undefined>()
    let last=0, request=0, width=0,height=0,scene=-1
    const render=()=>{
      const d=latest.current
      if(!topView){
        const at=locate(d,elapsed.current)
        if(scene!==at.index){scene=at.index;onScene(scene)}
        if(d.score&&d.sequence){
          const t=projectTime(d.sequence,elapsed.current,d.speed)
          for(const lane of lanes){
            const list=d.score[lane]
            if(!list)continue
            const next=atRegion(list,t)
            if(currentRegions.get(lane)!==next){currentRegions.set(lane,next);onSegment(next)}
          }
        }
        if(at.design.cuts?.length){
          const point=playlist(d)?at.local/shotLength(at.design):actionTime(d,elapsed.current)/20
          const segment=resolveClips(at.design,point)
          if(clip!==segment){clip=segment;onSegment(segment)}
        }else clip=undefined
      }
      surface.draw(d,width,height,editingTour?0:elapsed.current,undefined,topView?{...latestView.current,guide}:undefined,
        playing&&active&&!topView&&!drag.current?pulse.sample():undefined,!!framing||guideOnly)
      if(!topView || !surface.current || !surface.frame || !width || !height)return
      const cam=surface.current
      const map=surface.tile
      const slot=surface.vacancy
      if(addAt.current && slot && map){
        const x=slot.x+map.width*Math.round((cam.x-slot.x)/map.width)
        const y=slot.y+map.height*Math.round((cam.y-slot.y)/map.height)
        addAt.current.style.left=(.5+(x-cam.x)/cam.span)*100+'%'
        addAt.current.style.top=(.5+(y-cam.y)*width/(cam.span*height))*100+'%'
      }
      if(!guide || !framePath.current)return
      const frame={...surface.frame}
      if(map) {
        frame.x+=map.width*Math.round((surface.current.x-frame.x)/map.width)
        frame.y+=map.height*Math.round((surface.current.y-frame.y)/map.height)
      }
      const corners=frameCorners(frame,aspect(d.ratio),surface.current,width/height)
      const points=corners.map(([x,y])=>x*1000+','+y*1000).join(' L')
      framePath.current.setAttribute('d','M-50 -50H1050V1050H-50Z M'+points+'Z')
    }
    repaint.current=render
    function resize(){
      const rect=c.getBoundingClientRect()
      const max=surface.mode==='classic'?2200:3840
      const dpi=Math.min(Math.max(1.5,window.devicePixelRatio||1), 2.5,max/Math.max(1,rect.width,rect.height))
      width=Math.round(rect.width*dpi); height=Math.round(rect.height*dpi)
      render()
    }
    function step(t:number){
      if (topView || !playing || !active || document.hidden) return
      const delta=last ? Math.min(t-last,100) : 0
      const typing=playlist(latest.current)&&document.activeElement?.matches('.text-field,.numeric input,.number-box input')
      if (!drag.current && !typing && !document.querySelector('.stroke-editor')) {
        elapsed.current+=delta/1000
        if(loop){
          const d=latest.current,frames=playlist(d)
          if(frames){
            const t=projectTime(frames,elapsed.current,d.speed)
            if(t<loop.start-1e-6||t>=loop.end){
              const p=atTime(frames,loop.start)
              elapsed.current=seekScene(d,p.index,p.fraction)
            }
          }
        }
        render()
      }
      last=t
      request=requestAnimationFrame(step)
    }
    function restart(){
      cancelAnimationFrame(request)
      last=0
      if(document.hidden) return
      resize()
      if(!topView && playing && active) request=requestAnimationFrame(step)
    }
    const observer=new ResizeObserver(resize)
    observer.observe(c)
    document.addEventListener('visibilitychange',restart)
    c.addEventListener('webglcontextrestored',restart)
    restart()
    return ()=>{
      repaint.current=undefined
      cancelAnimationFrame(request)
      observer.disconnect()
      document.removeEventListener('visibilitychange',restart)
      c.removeEventListener('webglcontextrestored',restart)
    }
  },[playing,active,elapsed,large,topView,guide,editingTour,loop,!!framing,guideOnly])

  function targetAt(e:ReactPointerEvent<HTMLCanvasElement>) {
    if(framing||playing&&pointerTools&&!topView||shown.move==='tour' || (!topView&&engine.current?.pointer==='operate'&&playing) || large || e.shiftKey)return
    const b=e.currentTarget.getBoundingClientRect()
    return engine.current?.pick((e.clientX-b.left-b.width/2)/b.width,(e.clientY-b.top-b.height/2)/b.width)
  }
  function highlight(item?:ReturnType<Surface['pick']>){
    const box=outline.current,cam=engine.current?.current
    if(!box || !cam)return
    box.hidden=!item
    if(!item)return
    // Both axes of the top camera use the same number of pixels per cell.
    const scale=box.parentElement!.clientWidth/cam.span
    box.style.left='calc(50% + '+(item.x-cam.x)*scale+'px)'
    box.style.top='calc(50% + '+(item.y-cam.y)*scale+'px)'
    box.style.width=item.w*scale+'px'
    box.style.height=item.h*scale+'px'
  }
  function operate(e:ReactPointerEvent<HTMLCanvasElement>){
    return !topView && playing && active && engine.current?.pointer==='operate' && !(e.type==='pointerdown'&&e.shiftKey) && engine.current?.operate(e.nativeEvent)
  }
  function reactTo(e:ReactPointerEvent<HTMLCanvasElement>){
    if(!topView && playing && active && engine.current?.pointer!=='off' && engine.current?.pointer!=='operate')pulse.touch(e.nativeEvent,e.currentTarget)
  }
  function begin(e:ReactPointerEvent<HTMLCanvasElement>) {
    if(operate(e))return
    if(e.button===0)reactTo(e)
    if(!topView&&playing&&pointerTools&&!e.shiftKey)return
    const camera=engine.current?.current
    if(!camera || drag.current || e.button!==0 || !e.isPrimary || large) return
    const box=e.currentTarget.getBoundingClientRect()
    const target=targetAt(e)
    highlight(target)
    const shift=target?design.offsets?.[target.key]:undefined
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={camera,id:e.pointerId,moving:false,origin:[e.clientX,e.clientY],x:topView?view.panX:framing?.point.x??design.x,y:topView?view.panY:framing?.point.y??design.y,target,shift:shift??[0,0],
      middle:[box.left+box.width/2,box.top+box.height/2],width:box.width}
  }
  function pan(e:ReactPointerEvent<HTMLCanvasElement>) {
    const g=drag.current
    if(!g) {
      if(operate(e))return
      reactTo(e)
      if(e.pointerType==='mouse' && !large){
        const item=targetAt(e)
        e.currentTarget.style.cursor=item?(canMove?'move':'pointer'):''
        highlight(item)
      }
      return
    }
    if(e.pointerId!==g.id)return
    if(!g.moving && Math.hypot(e.clientX-g.origin[0],e.clientY-g.origin[1])<3) return
    if(!g.moving)pulse.reset()
    g.moving=true
    const toPlane=(x:number,y:number)=>pointOnPlane(g.camera,(x-g.middle[0])/g.width,(y-g.middle[1])/g.width)
    const start=toPlane(...g.origin), curr=toPlane(e.clientX,e.clientY)
    if(framing){
      framing.pan(limit(Math.round(g.x+start.x-curr.x),-500,500),limit(Math.round(g.y+start.y-curr.y),-500,500))
    }else if(g.target && canMove) {
      const x=g.shift[0]+Math.round(curr.x-start.x),y=g.shift[1]+Math.round(curr.y-start.y)
      if(outline.current)outline.current.style.transform='translate('+(x-g.shift[0])*g.width/g.camera.span+'px,'+(y-g.shift[1])*g.width/g.camera.span+'px)'
      const key=g.target.key
      if(design.offsets?.[key]?.[0]===x && design.offsets[key][1]===y)return
      edit({offsets:{...design.offsets,[key]:[x,y]}},'move:'+key)
    } else if(topView){
      highlight()
      changeView({...view,panX:g.x+start.x-curr.x,panY:g.y+start.y-curr.y})
    } else edit({x:g.x+start.x-curr.x,y:g.y+start.y-curr.y},'pan')
  }
  function end(e:ReactPointerEvent<HTMLCanvasElement>) {
    const g=drag.current
    if(!g){operate(e);return}
    if(g.id!==e.pointerId)return
    drag.current=null
    highlight()
    if(outline.current)outline.current.style.transform=''
    if(e.type==='pointerup' && g.target && !g.moving)editIcon(g.target.id)
  }
  const topHint=canMove?'拖动图案排布，点按查看设置，拖动空白处平移顶视图':'点按图案查看设置或替换，拖动可平移顶视图'
  return <div className={'stage'+mode+(large?' is-full':'')+(sleeping?' dormant':'')+(ratio<1?' portrait':'')+(playing?' running':'')} ref={cover}
      style={{'--ratio':topView?boardWidth/boardHeight:ratio,'--tint':design.palette.light,'--tint-end':design.palette.base} as CSSProperties}
      onPointerMove={large?wake:undefined} onPointerDown={large?wake:undefined} onFocus={large?wake:undefined}>
    <div className="viewport">
      <div className="paper">
      <canvas ref={canvas} aria-label={topView?'顶视图，'+topHint:'动态壁纸预览，拖动可调整取景'} role="img"
        title={large?undefined:topView?topHint:engine.current?.pointer==='operate'?'点按或拖动场景，按 T 编辑图案':canMove?'点按图案查看设置，拖动图案调整位置，拖动空白处调整取景':
          design.move==='tour'?'拖动调整取景':'点按图案查看设置或替换，拖动调整取景'}
        onPointerDown={begin} onPointerMove={pan} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        onPointerLeave={()=>{if(!drag.current)highlight()}} onDoubleClick={topView?undefined:enlarge}/>
      {framing&&<div className="frame-guides"/>}
      {editPath&&pointerTools&&<MouseOverlay tools={pointerTools}/>}
      {topView && <>
        {guide&&<svg className="frame-path" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none">
          <path ref={framePath} fillRule="evenodd" vectorEffect="non-scaling-stroke"/>
        </svg>}
        <span className="icon-outline" ref={outline} hidden aria-hidden="true"/>
        {vacancyName&&<button ref={addAt} className="canvas-add" title={'添加到「'+vacancyName+'」'}
          aria-label={'在'+vacancyName+'添加图案'} onClick={()=>editIcon()}><Plus size={20}/></button>}
      </>}
      </div>
    </div>
    {framing&&<button className="glass frame-hint" onClick={framing.finish}>正在调整{framing.label} · 拖动取景 <Check size={14}/> 完成</button>}
    {topView?<TopBar view={view} change={changeView} frame={guide} showFrame={showGuide}
        movable={canMove} tour={editingTour} close={()=>setTopView(false)}/>:
    <div className="floating-bar">
      <div className="control-set">
        <button className="glass" onClick={toggle} title={playing?'暂停 (空格)':'播放 (空格)'} aria-label={playing?'暂停':'播放'}>
          {playing?<Pause fill="currentColor" strokeWidth={1} size={18}/>:<Play fill="currentColor" strokeWidth={1} size={18}/>}
        </button>
        <Popup scrub={scrubSpeed} className="glass speed-button drag-value" side="top" align="start" label="播放速度与屏保动效"
          container={large?cover:undefined} trigger={<><Gauge size={16}/>{design.speed}×</>}>
          {playlist(program)?<div className="popup-body motion-panel"><Playback design={design} change={motion} section="speed"/>
            <small>选择时间轴上的片段调整运镜、速度、特效和互动。</small></div>:<MotionControls design={design} change={motion}/>}
        </Popup>
        {!large && <RatioMenu design={design} edit={edit}/>}
        {!large && <button className="glass enter-top" aria-label="顶视编辑" title="切换到顶视图 (T)" aria-keyshortcuts="T" onClick={()=>setTopView(true)}>
          <Grid2X2 size={16}/>顶视编辑
        </button>}
      </div>
      {!playing && !large && !playlist(program) && <Timeline key={revision} design={program} elapsed={elapsed} paint={()=>repaint.current?.()}/>}
      <div className="control-set">
        <button className={'glass'+(liked?' liked':'')} onClick={like} aria-label={liked?'取消收藏':'收藏壁纸'} title={liked?'取消收藏':'收藏壁纸'} aria-pressed={liked}>
          <Heart fill={liked?'currentColor':'none'} size={19}/>
        </button>
        <button className="glass" onClick={enlarge} aria-label={large?'退出全屏':'全屏预览'} title={large?'退出全屏 (Esc)':'全屏预览 (F)'}>
          {large?<Minimize size={18}/>:<Maximize size={18}/>}
        </button>
      </div>
    </div>}
    {large && <span className="sr-only"><Expand/>按 Esc 退出全屏</span>}
  </div>
}
