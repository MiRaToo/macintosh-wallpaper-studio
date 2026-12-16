import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { aspect, cameraChange, playlist, shotLength, period, type Design, PRESETS, preset, randomDesign, usedDesign } from './art/design'
import { camera, switchPath, turnSlide } from './art/camera'
import { compose } from './art/compose'
import { changeSpeed, nextSweep } from './art/motion'
import type { Artwork } from './art/document'
import { getFavorites, storeFavorites, uniqueId, useDesign, type Saved } from './state'
import Header from './ui/Header'
import Preview from './ui/Preview'
import Editor from './ui/Editor'
import Sequence from './ui/Sequence'
import { locate, scenePreset, sceneSeconds, seekScene } from './art/playlist'
import Palette from './ui/Palette'
import Library from './ui/Library'
import Collection from './ui/Collection'
import Export from './ui/Export'
import './style.css'

type Sheet = 'collection' | 'export' | 'palette' | 'library' | null
function App(){
  const {design:program,name,edit:editProgram,replace,rename,undo,redo,canUndo,canRedo} = useDesign()
  const elapsed=useRef(0)
  const frames=playlist(program)
  const [position,setPosition]=useState(0)
  const index=frames?Math.min(position,frames.length-1):0
  const design=useMemo(()=>frames?{...frames[index],ratio:program.ratio,speed:program.speed}:program,[frames,index,program])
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
  const toggle=()=>{
    if(topView){setTopView(false);play(true)}
    else play(v=>!v)
  }

  function localTime(){
    return frames?sceneSeconds(design,locate(program,elapsed.current).local):elapsed.current
  }
  function jump(at:number){
    elapsed.current=seekScene(program,at,playing ? .15 : .5)
    setPosition(locate(program,elapsed.current).index)
    setTopView(false)
  }
  function update(frames:Design[],at:number,group?:string){
    const next={...program,sequence:frames,solo:false}
    const previewAction=playing&&frames[at].script&&frames[at].layout!=='scatter'
    const phase=group&&playlist(program)?locate(program,elapsed.current).local/shotLength(design):(previewAction ? .15 : .5)
    elapsed.current=seekScene(next,at,phase)
    setPosition(at)
    setTopView(false)
    editProgram({sequence:frames,solo:false},group?group+at:undefined)
  }
  function edit(patch:Partial<Design>,group?:string){
    if(!frames){editProgram(patch,group);return}
    const {speed,ratio,...local}=patch
    const next={...program,speed:speed??program.speed,ratio:ratio??program.ratio,
      sequence:frames.map((frame,i)=>i!==index&&!ratio?frame:{...frame,...(i===index?local:{}),...(ratio?{ratio}:{})})}
    if('shot' in patch){
      const at=locate(program,elapsed.current)
      elapsed.current=seekScene(next,index,at.local/shotLength(design))
    }
    editProgram(next,group?group+index:undefined)
  }
  function change(next:Design,seconds=0,title?:string){
    elapsed.current=seconds
    setPosition(locate(next,seconds).index)
    replace(next,title)
  }
  function applyPreset(n:number,reset=false) {
    const base={...scenePreset(n,design.ratio),custom:design.custom}
    if(frames)update(frames.map((f,i)=>i===index?base:f),index)
    else {
      const next={...base,sequence:program.sequence,solo:program.solo,...(reset?{}:{speed:design.speed})}
      change(next,playing&&base.script&&base.layout!=='scatter' ? .65*period(next) : 0)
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
    if(!design.ids.length&&patch.move==='tour')return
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
      const sweep=patch.script ? .65*period(next) : nextSweep(next,local)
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
      (['actionRate','slideAngle','cameraSpeed','speed','actors','shot','ease'] as const).find(key=>patch[key]!==undefined)
    edit(patch,group)
  }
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
      if(sheet||(e.target instanceof HTMLInputElement&&e.target.type!=='range')||document.querySelector('[role=dialog]'))return
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z') {
        e.preventDefault()
        if(e.shiftKey) redo()
        else undo()
      }
      if(e.code==='Space'&&!e.repeat && (!(e.target instanceof HTMLButtonElement)||!e.target.matches(':focus-visible'))) {
        e.preventDefault();toggle()
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[sheet,undo,redo,topView])
  return <>
    <Header undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo}
      collection={()=>open('collection')} exportWallpaper={()=>{stamp(Date.now());open('export')}}/>
    <main className="container workspace">
      <div className="viewer">
        <Preview program={program} onScene={setPosition} design={design} edit={edit} motion={motion} elapsed={elapsed} active={!sheet && !picking} playing={playing} toggle={toggle} like={like} liked={!!current}
          topView={topView} setTopView={setTopView}
          editIcon={id=>{setDynamicGroup(undefined);select(id);open('library')}}/>
        <Sequence onPicking={setPicking} program={program} index={index} saved={items} select={jump} update={update}
          solo={()=>change({...design,solo:true,sequence:program.sequence})} selectPreset={applyPreset}/>
      </div>
      <Editor design={design} edit={(patch,group)=>{
        if(patch.layout){
          elapsed.current=seekScene(program,index)
          if(!design.ids.length&&patch.layout!=='plain')patch={...patch,ids:['mac']}
        }
        edit(patch,group)
      }} reset={()=>applyPreset(Math.max(0,design.preset),true)}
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
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
