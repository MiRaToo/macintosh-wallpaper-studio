import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { activeIds, aspect, cameraChange, period, type Design, PRESETS, preset, randomDesign, usedDesign } from './art/design'
import { camera, switchPath, turnSlide } from './art/camera'
import { compose } from './art/compose'
import { changeSpeed, nextSweep } from './art/motion'
import type { Artwork } from './art/document'
import { getFavorites, storeFavorites, uniqueId, useDesign, type Saved } from './state'
import Header from './ui/Header'
import Preview from './ui/Preview'
import Editor from './ui/Editor'
import Gallery from './ui/Gallery'
import Palette from './ui/Palette'
import Library from './ui/Library'
import Collection from './ui/Collection'
import Export from './ui/Export'
import './style.css'

type Sheet = 'collection' | 'export' | 'palette' | 'library' | null
function App(){
  const {design,name,edit,replace,rename,undo,redo,canUndo,canRedo} = useDesign()
  const elapsed=useRef(0)
  const [playing,play] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [topView,setTopView] = useState(false)
  const [items,setItems]=useState(getFavorites)
  const [sheet,open]=useState<Sheet>(null)
  const [dynamicGroup,setDynamicGroup]=useState<boolean>()
  const [target,select]=useState<string>()
  const [freeze,stamp]=useState(0)
  const savedKeys=useMemo(()=>new Map(items.map(i=>[JSON.stringify(i.design),i])),[items])
  const current=items.length?savedKeys.get(JSON.stringify(usedDesign(design))):undefined
  const scene=design.move==='tour'?'屏保巡游':PRESETS[design.preset]?.name??'随机图案'
  const suggestedName=name||current?.name||scene+' · '+(design.spectrum?'光谱循环':design.palette.name)
  const close=()=>open(null)
  const toggle=()=>{
    if(topView){setTopView(false);play(true)}
    else play(v=>!v)
  }

  function change(next:Design,seconds=0,title?:string){
    elapsed.current=seconds
    replace(next,title)
  }
  function applyPreset(n:number,reset=false) {
    const {effect,pointer,speed,actors,ease,shot,cameraSpeed,watchMode,slideAngle,slideReturn}=design
    const base=preset(n,design.ratio)
    const preserve=!reset && base.layout!=='plain' && design.layout!=='plain'
    change({...base,custom:design.custom,...(preserve?{effect,pointer,speed,actors,ease,shot,cameraSpeed,watchMode,slideAngle:slideAngle??base.slideAngle,slideReturn}:{})})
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
    if(patch.move && patch.move!==design.move)patch={...patch,cameraOffset:0}
    else if(patch.cameraSpeed!==undefined)patch={...patch,...cameraChange(design,elapsed.current,patch.cameraSpeed)}
    if(design.move==='slide' && design.layout!=='plain' &&
      (patch.slideReturn!==undefined || (patch.slideAngle!==undefined && design.slideAngle===undefined && !patch.move))){
      const t=elapsed.current
      const frame=camera(design,compose(design,new Date(),t),t,aspect(design.ratio))
      patch={...switchPath(design,t,patch.slideReturn??false,frame,patch.slideAngle),...patch}
    }else if(patch.slideAngle!==undefined&&!patch.move){
      patch={...turnSlide(design,elapsed.current,patch.slideAngle),...patch}
    }
    const next={...design,...patch}
    if(patch.move && patch.move!==design.move){
      elapsed.current=0
      setTopView(false)
      play(true)
    } else if(preview){
      elapsed.current=nextSweep(next,elapsed.current)
      setTopView(false)
      play(true)
    } else if('shot' in patch){
      elapsed.current*=period(next)/period(design)
    } else if(patch.speed!==undefined){
      elapsed.current=changeSpeed(design,elapsed.current,patch.speed)
    } else if(patch.pointer && patch.pointer!=='off'){
      setTopView(false)
      play(true)
    }
    if(patch.slideAngle!==undefined || patch.slideReturn!==undefined || patch.actors || patch.watchMode || patch.cameraSpeed!==undefined || patch.ease!==undefined || patch.shot!==undefined){setTopView(false);play(true)}
    const group=patch.move||patch.slideReturn!==undefined?undefined:
      (['slideAngle','cameraSpeed','speed','actors','shot','ease'] as const).find(key=>patch[key]!==undefined)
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
    saveItems([{id:uniqueId(),design:usedDesign(design),elapsed:elapsed.current,name:suggestedName},...items])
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
        <Preview design={design} edit={edit} motion={motion} elapsed={elapsed} active={!sheet} playing={playing} toggle={toggle} like={like} liked={!!current}
          topView={topView} setTopView={setTopView}
          editIcon={id=>{setDynamicGroup(undefined);select(id);open('library')}}/>
        <Gallery selected={PRESETS[design.preset]?.layout===design.layout?design.preset:-1} count={activeIds(design).length} select={applyPreset}/>
      </div>
      <Editor design={design} edit={(patch,group)=>{
        if(patch.layout){
          elapsed.current=0
          if(!design.ids.length&&patch.layout!=='plain')patch={...patch,ids:['mac']}
        }
        edit(patch,group)
      }} reset={()=>applyPreset(Math.max(0,design.preset),true)}
        randomize={()=>change(randomDesign(design))} motion={motion}
        palette={()=>open('palette')} library={(id,dynamic)=>{setDynamicGroup(dynamic);select(id);open('library')}}/>
    </main>
    {sheet==='palette'&&<Palette design={design} elapsed={elapsed.current} edit={edit} close={close}/>}
    {sheet==='library'&&<Library dynamic={dynamicGroup} design={design} id={target} edit={patch=>{
      if(patch.ids?.length===0 && design.layout==='plain'){
        patch={...patch,move:'wander',cameraOffset:0,x:0,y:0}
      }
      if (patch.x===0 && patch.y===0){
        elapsed.current=0
        edit({...patch,x:0,y:0})
      } else edit(patch)
    }} close={close}/>}
    {sheet==='collection'&&<Collection items={items} close={close} open={loadArtwork} remove={remove}/>}
    {sheet==='export'&&<Export design={design} close={close} elapsed={elapsed.current} now={freeze}
      suggestedName={suggestedName} rememberName={rename}/>}
    <Toaster position="bottom-center" duration={2200} offset={20} toastOptions={{className:'toast'}}/>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
