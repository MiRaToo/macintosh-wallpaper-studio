import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { aspect, cameraChange, playlist, shotLength, period, type Design, PRESETS, preset, randomDesign, usedDesign } from './art/design'
import { camera, switchPath, turnSlide } from './art/camera'
import { compose } from './art/compose'
import { changeSpeed, nextSweep } from './art/motion'
import type { Artwork } from './art/document'
import { type Focus, atTime, join, projectTime } from './art/timeline'
import { NumericEdit } from './ui/NumberInput'
import { useWorkspace } from './ui/Workspace'
import { keyframeExample, mouseExample } from './art/example'
import { trackTools, useTrackClipboard, type MouseTab, type PreviewRange } from './ui/trackTools'
import { fitScore, regions, sample, type Region } from './art/score'
import type { FramingPoint } from './art/framing'
import { actionTime } from './art/story'
import { clipAt, editAt, resolveClips } from './art/tracks'
import { getFavorites, storeFavorites, uniqueId, useDesign, type Saved } from './state'
import Header from './ui/Header'
import Preview from './ui/Preview'
import Editor from './ui/Editor'
import Sequence from './ui/Sequence'
import { enablePath } from './art/mouse'
import { asScene, locate, scenePreset, scenePreviewStart, sceneSeconds, seekScene } from './art/playlist'
import Palette from './ui/Palette'
import Library from './ui/Library'
import Collection from './ui/Collection'
import Export from './ui/Export'
import './style.css'
import './ui/workspace.css'
import './ui/mouse.css'

type Sheet = 'collection' | 'export' | 'palette' | 'library' | null
function App(){
  const {design:program,name,edit:editProgram,beginNumericEdit,replace,rename,navigate,canUndo,canRedo} = useDesign()
  const workspace=useWorkspace()
  const [keyframe,setKeyframe]=useState<boolean>()
  const [loop,repeat]=useState<PreviewRange>()
  const elapsed=useRef(0)
  const frames=playlist(program)
  const [mouseTab,setMouseTab]=useState<MouseTab>('path')
  const [focus,inspect]=useState<Focus>('preset')
  const [position,setPosition]=useState(0)
  const index=frames?Math.min(position,frames.length-1):0
  const [seekVersion,refresh]=useState(0)
  const [,setSegment]=useState<Design|Region>()
  const raw=frames?.[index]??program
  function fraction(){
    return frames?locate(program,elapsed.current).local/shotLength(raw):actionTime(raw,elapsed.current)/20
  }
  const currentClip=resolveClips(raw,fraction())
  const design=useMemo(()=>frames?{...currentClip,ratio:program.ratio,speed:program.speed}:currentClip,[frames,currentClip,program])
  const [picking,setPicking]=useState(false)
  const [playing,play] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [topView,setTopView] = useState(false)
  const [items,setItems]=useState(getFavorites)
  const [sheet,open]=useState<Sheet>(null)
  const [dynamicGroup,setDynamicGroup]=useState<boolean>()
  const [target,select]=useState<string>()
  const [freeze,stamp]=useState(0)
  const savedKeys=useMemo(()=>new Map(items.map(i=>[JSON.stringify(i.design),i])),[items])
  const current=items.length?savedKeys.get(JSON.stringify(usedDesign(program))):undefined
  const scene=frames?frames.length+' 幕轮播':design.move==='tour'?'屏保巡游':PRESETS[design.preset]?.name??'随机图案'
  const suggestedName=name||current?.name||(frames?scene:scene+' · '+(design.spectrum?'光谱循环':design.palette.name))
  const close=()=>open(null)
  useEffect(()=>{
    if(topView||!frames){setKeyframe(undefined);repeat(undefined)}
  },[topView,!!frames])
  function clearPreview(){
    setKeyframe(undefined)
    repeat(undefined)
  }
  const toggle=()=>{
    clearPreview()
    if(topView){setTopView(false);play(true)}
    else play(v=>!v)
  }

  function localTime(){
    return frames?sceneSeconds(design,locate(program,elapsed.current).local):elapsed.current
  }
  function seek(at:number,fraction:number,exact=false){
    clearPreview()
    elapsed.current=seekScene(program,at,Math.max(0,Math.min(.999999999,fraction+(exact?0:1e-10))))
    setPosition(at)
    play(false)
    setTopView(false)
    refresh(n=>n+1)
  }
  function update(frames:Design[],at:number,group?:string,point?:number,resetScore=false){
    clearPreview()
    const next={...program,sequence:frames,solo:false}
    const previewAction=playing&&frames[at].script&&frames[at].layout!=='scatter'
    const phase=group&&playlist(program)?locate(program,elapsed.current).local/shotLength(design):(previewAction ? .15 : .5)
    if(point!==undefined)play(false)
    elapsed.current=seekScene(next,at,Math.min(.999999999,(point??phase)+1e-10))
    setPosition(at)
    setTopView(false)
    editProgram({sequence:frames,solo:false,score:resetScore?undefined:fitScore(program.score,frames,program.sequence)},group?group+at:undefined)
  }
  function edit(patch:Partial<Design>,group?:string){
    if(!frames){editProgram(program.cuts?.length?editAt(program,fraction(),patch):patch,group);return}
    const point=fraction()
    const {speed,ratio,...local}=patch
    const next={...program,speed:speed??program.speed,ratio:ratio??program.ratio,
      sequence:frames.map((frame,i)=>i!==index&&!ratio?frame:editAt(frame,point,{...(i===index?local:{}),...(ratio?{ratio}:{})}))}
    if('shot' in patch){
      next.score=fitScore(program.score,next.sequence,frames)
      const at=locate(program,elapsed.current)
      elapsed.current=seekScene(next,index,at.local/shotLength(design))
    }
    editProgram(next,group?group+index:undefined)
  }
  function change(next:Design,seconds=0,title?:string){
    clearPreview()
    elapsed.current=seconds
    setPosition(locate(next,seconds).index)
    replace(next,title)
  }
  function tryMouseExample(){
    const next=mouseExample(program.ratio)
    change(next,seekScene(next,0,0))
    setTopView(false)
    play(false)
    inspect('pointer')
    setMouseTab('path')
  }
  function addMouseScene(){
    const i=program.sequence?.length??0
    if(i>=24){toast('编排已满 24 幕，移除一幕后可加入当前预设。');return}
    const frames=[...(program.sequence??[]),asScene(program)]
    const score=fitScore(program.score,frames,program.sequence)
    const time=frames.slice(0,i).reduce((sum,f)=>sum+shotLength(f),0)
    const pointer=regions(frames,score,'pointer').map(r=>Math.abs(r.start-time)<1e-6?enablePath(r):r)
    const next={sequence:frames,solo:false,score:{...score,pointer}}
    clearPreview()
    elapsed.current=seekScene({...program,...next},i,0)
    setPosition(i)
    setTopView(false)
    play(false)
    inspect('pointer')
    setMouseTab('path')
    editProgram(next)
  }
  function applyPreset(n:number) {
    const base={...scenePreset(n,design.ratio),custom:design.custom}
    if(frames)update(frames.map((f,i)=>i===index?base:f),index)
    else {
      const next={...base,score:program.score,sequence:program.sequence,solo:program.solo,speed:design.speed}
      change(next,playing&&base.script&&base.layout!=='scatter' ? scenePreviewStart(next) : 0)
    }
  }
  function loadArtwork({design:next,elapsed:time,name:title}:Artwork) {
    const unused=design.custom.filter(c=>!next.custom.some(item=>item.id===c.id))
    change({...next,custom:[...next.custom,...unused]},time,title)
    setTopView(false)
    play(false)
    close()
  }
  function motion(patch:Partial<Design>,preview=false) {
    clearPreview()
    if(!design.ids.length&&patch.move==='tour')return
    if(frames&&!preview&&patch.speed===undefined){
      play(false)
      setTopView(false)
      if(patch.move&&patch.move!==design.move)patch={...patch,cameraOffset:0}
      edit(patch,Object.keys(patch)[0])
      return
    }
    if(raw.cuts?.length&&!preview&&!('speed' in patch)&&!('shot' in patch)){
      if(patch.move||patch.cameraSpeed!==undefined||patch.effect||patch.pointer)play(false)
      edit(patch,Object.keys(patch)[0])
      return
    }
    if(preview&&!patch.script&&!patch.strokes&&raw.cuts?.some(c=>c.lane==='effect')){
      const {at,end}=clipAt(raw,'effect',fraction())
      edit(patch)
      const start=at+.02*(end-at)
      elapsed.current=frames?seekScene(program,index,start):(start+.5)*period(design)
      setTopView(false)
      play(true)
      return
    }
    const local=localTime()
    if(patch.move && patch.move!==design.move)patch={...patch,cameraOffset:0}
    else if(patch.cameraSpeed!==undefined)patch={...patch,...cameraChange(design,local,patch.cameraSpeed)}
    if(design.move==='slide' && design.layout!=='plain' &&
      (patch.slideReturn!==undefined || (patch.slideAngle!==undefined && design.slideAngle===undefined && !patch.move))){
      const t=local
      const frame=camera(design,compose(design,new Date(),t),t,aspect(design.ratio))
      patch={...switchPath(design,t,patch.slideReturn??false,frame,patch.slideAngle),...patch}
    }else if(patch.slideAngle!==undefined&&!patch.move){
      patch={...turnSlide(design,local,patch.slideAngle),...patch}
    }
    const next={...design,...patch}
    if(patch.move && patch.move!==design.move){
      elapsed.current=seekScene(program,index)
      setTopView(false)
      play(true)
    } else if(preview){
      const start=(next.actionIn??0)+.15*((next.actionOut??1)-(next.actionIn??0))/(next.actionRepeat??1)
      const sweep=patch.script||patch.strokes ? (.5+start)*period(next) : nextSweep(next,local)
      elapsed.current=frames?seekScene(program,index,(sweep/period(next)+.5)%1):sweep
      setTopView(false)
      play(true)
    } else if(!frames&&'shot' in patch){
      elapsed.current*=period(next)/period(design)
    } else if(patch.speed!==undefined){
      elapsed.current=changeSpeed(design,elapsed.current,patch.speed)
    } else if(patch.pointer && patch.pointer!=='off'){
      setTopView(false)
      play(true)
    }
    if(patch.script!==undefined||patch.actionRate!==undefined||patch.slideAngle!==undefined || patch.slideReturn!==undefined || patch.actors || patch.watchMode || patch.cameraSpeed!==undefined || patch.ease!==undefined || patch.shot!==undefined){setTopView(false);play(true)}
    const group=patch.move||patch.slideReturn!==undefined?undefined:
      (['paintText','text','volumeFrom','volumeTo','actionRate','slideAngle','windowGap','cameraSpeed','speed','actors','shot','ease'] as const).find(key=>patch[key]!==undefined)
    edit(patch,group)
  }
  const clipboard=useTrackClipboard()
  const tracks=frames?trackTools(frames,program.score,focus,()=>projectTime(frames,elapsed.current,program.speed),playing,
    (score,group)=>editProgram({score},group),
    (lane,t,pose)=>{
      const p=atTime(frames,t)
      inspect(lane)
      seek(p.index,p.fraction,true)
      if(pose&&lane==='move')setKeyframe(true)
    },range=>{
      if(loop){repeat(undefined);play(false);return}
      const p=atTime(frames,range.start)
      seek(p.index,p.fraction,true)
      repeat({start:range.start,end:range.end})
      play(true)
    },loop,mouseTab,setMouseTab,clipboard):undefined
  function selectTab(key:Focus){
    if(loop)play(false)
    clearPreview()
    inspect(key)
  }
  const framing=keyframe&&tracks?.r&&!topView&&!playing&&focus==='move'?tracks.r:undefined
  const point=framing&&tracks?sample(framing,tracks.time) as FramingPoint:undefined
  const saveItems=(next:Saved[])=>{
    setItems(next)
    if(!storeFavorites(next)) toast.warning('本地存储不可用，收藏只在本次浏览中保留')
  }
  function remove(item:Saved) {
    const next=items.filter(i=>i.id!==item.id)
    saveItems(next)
    toast('已移出收藏',{action:{label:'撤销',onClick:()=>{
      setItems(old=>{
        const next=old.some(e=>e.id===item.id)?old:[item,...old]
        storeFavorites(next);return next
      })
    }}})
  }
  function like(){
    if(current){remove(current);return}
    saveItems([{id:uniqueId(),design:usedDesign(program),elapsed:elapsed.current,name:suggestedName},...items])
    toast.success('已添加到我的收藏')
  }
  useEffect(()=>{
    const mq=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>{if(mq.matches)play(false)}
    mq.addEventListener('change',update)
    return ()=>mq.removeEventListener('change',update)
  },[])
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if(e.defaultPrevented||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return
      if(sheet||(e.target instanceof HTMLInputElement&&e.target.type!=='range')||document.querySelector('[role=dialog]:not(.popover[data-ending-style])'))return
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z') {
        e.preventDefault()
        historyStep(e.shiftKey?'redo':'undo')
      }
      if(e.code==='Space'&&!e.repeat && (!(e.target instanceof HTMLButtonElement)||!e.target.matches(':focus-visible'))) {
        e.preventDefault();toggle()
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[sheet,navigate,topView,index,focus,keyframe])
  function selection(){return {time:elapsed.current,index,focus,keyframe}}
  function historyStep(direction:'undo'|'redo'){
    const target=navigate(direction,selection())
    clearPreview()
    if(!target)return
    elapsed.current=target.time
    setPosition(target.index)
    inspect(target.focus)
    setKeyframe(target.keyframe)
    play(false)
    refresh(n=>n+1)
  }
  function beginNumber(change:(value:number)=>void){
    const before=selection()
    const finish=beginNumericEdit(before)
    return {
      update(value:number){
        // Retime from the same playhead on every move, even for speed changes.
        elapsed.current=before.time
        change(value)
      },
      finish(cancel:boolean){
        finish(cancel)
        if(!cancel)return
        elapsed.current=before.time
        setPosition(index)
        inspect(focus)
        setTopView(topView)
        setKeyframe(keyframe)
        repeat(loop)
        play(playing)
        refresh(n=>n+1)
      }
    }
  }
  return <NumericEdit.Provider value={beginNumber}>
    <Header workspace={workspace.tools} undo={()=>historyStep('undo')} redo={()=>historyStep('redo')} canUndo={canUndo} canRedo={canRedo}
      collection={()=>open('collection')} exportWallpaper={()=>{stamp(Date.now());open('export')}}/>
    <main className={'container workspace'+workspace.className+(frames?' sequencing':'')} style={workspace.style}>
      {workspace.dividers}
      <div className="viewer">
        <Preview pointerTools={focus==='pointer'?tracks:undefined} navigate={clearPreview} program={program} loop={loop} framing={framing&&point&&tracks?{
          label:tracks.k===0?'起点':tracks.k===framing.keys.length-1?'终点':'关键帧 '+(tracks.k+1),
          point,finish:()=>setKeyframe(undefined),
          pan:(x,y)=>tracks.editKey({...point,x,y},'pan'+tracks.k)
        }:undefined} seekVersion={seekVersion} onSegment={setSegment} onScene={setPosition} design={design} edit={edit} motion={motion} elapsed={elapsed} active={!sheet && !picking} playing={playing} toggle={toggle} like={like} liked={!!current}
          topView={topView} setTopView={setTopView}
          editIcon={id=>{setDynamicGroup(undefined);select(id);open('library')}}/>
        <Sequence example={()=>{
          const demo=keyframeExample(program.ratio)
          const next={...program,...demo,solo:false,speed:1}
          clearPreview()
          setPosition(0)
          setTopView(false)
          play(false)
          elapsed.current=seekScene(next,0,.9)
          inspect('move')
          editProgram({...demo,solo:false,speed:1})
        }} transport={{tracks,elapsed,playing:playing&&!topView,toggle,seek,focus,inspect:selectTab,loop}}
          onPicking={setPicking} program={program} index={index} saved={items} update={update}
          solo={()=>change({...raw,speed:program.speed,ratio:program.ratio,solo:true,score:program.score,sequence:program.sequence},localTime())} selectPreset={applyPreset}/>
      </div>
      <Editor tryMouseExample={tryMouseExample} addMouseScene={addMouseScene} design={design} tracks={tracks} focus={focus==='transition'&&!frames?'preset':focus}
        inspect={key=>{selectTab(key);if(frames)play(false)}} frames={frames} index={index}
        previewJoin={()=>{
          if(!frames)return
          const duration=join(frames,index).duration
          elapsed.current=seekScene(program,index,Math.max(0,1-(duration/2+.6)/shotLength(raw)))
          setTopView(false)
          play(true)
        }} edit={(patch,group)=>{
        if(patch.layout){
          elapsed.current=seekScene(program,index)
          if(!design.ids.length&&patch.layout!=='plain')patch={...patch,ids:['mac']}
        }
        edit(patch,group)
      }} reset={()=>{
        const base=scenePreset(Math.max(0,design.preset),design.ratio)
        const {layout,ids,palette,text,letterFace,fontSize,size,density,windowGap,angle,strength,gap,relief,seed,spectrum,x,y,offsets,slots,positionCount}=base
        edit({layout,ids,palette,text,letterFace,fontSize,size,density,windowGap,angle,strength,gap,relief,seed,spectrum,x,y,offsets,slots,positionCount})
      }}
        randomize={()=>{const next=randomDesign(design);if(frames)update(frames.map((f,i)=>i===index?{...next,speed:1}:f),index);else change(next)}} motion={motion}
        palette={()=>open('palette')} library={(id,dynamic)=>{setDynamicGroup(dynamic);select(id);open('library')}}/>
    </main>
    {sheet==='palette'&&<Palette design={design} elapsed={localTime()} edit={edit} close={close}/>}
    {sheet==='library'&&<Library dynamic={dynamicGroup} design={design} id={target} edit={patch=>{
      if(patch.ids?.length===0 && design.layout==='plain'){
        patch={...patch,move:'wander',cameraOffset:0,x:0,y:0}
      }
      if (patch.x===0 && patch.y===0){
        elapsed.current=seekScene(program,index)
        edit({...patch,x:0,y:0})
      } else edit(patch)
    }} close={close}/>}
    {sheet==='collection'&&<Collection items={items} close={close} open={loadArtwork} remove={remove}/>}
    {sheet==='export'&&<Export design={program} close={close} elapsed={elapsed.current} now={freeze}
      suggestedName={suggestedName} rememberName={rename}/>}
    <Toaster position="bottom-center" duration={2200} offset={20} toastOptions={{className:'toast'}}/>
  </NumericEdit.Provider>
}
createRoot(document.getElementById('root')!).render(<App/>)
