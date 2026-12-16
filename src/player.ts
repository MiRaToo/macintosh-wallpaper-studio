import { activeControls, atRegion } from './art/score'
import { projectTime } from './art/timeline'
import { editAt, resolveClips } from './art/tracks'
import { actionTime } from './art/story'
import { upgrade, locate, sceneSeconds, seekScene } from './art/playlist'
// Bundled independently for the offline wallpaper and screen saver.
// Controls change only this playback session. The embedded artwork stays intact.
import { cameraChange, playlist, shotLength, preset, validDesign, type Design } from './art/design'
import { PointerPulse, changeSpeed, nextSweep, stepSpeed } from './art/motion'
import { Surface } from './art/surface'

function readSettings():{design:Design;elapsed:number}{
  try{
    const {design:stored,elapsed}=JSON.parse(document.getElementById('art')!.textContent!)
    const design=upgrade(stored)
    if(validDesign(design) && Number.isFinite(elapsed) && elapsed>=0 && elapsed<=1e9)
      return {design,elapsed}
  }catch{/* Missing or malformed settings use the default artwork. */}
  return {design:preset(0),elapsed:0}
}
const config=readSettings()
let design=config.design
const canvas=document.querySelector('canvas')!
const engine=new Surface(canvas)
const pulse=new PointerPulse()
const bar=document.getElementById('controls')!
const play=document.getElementById('play')!
const speed=document.querySelector<HTMLInputElement>('#speed')!
const rate=document.getElementById('rate')!
const pointer=document.querySelector<HTMLSelectElement>('#pointer')!
const effect=document.querySelector<HTMLSelectElement>('#effect')!
const fullscreen=document.getElementById('fullscreen')!
const saver=document.body.hasAttribute('data-screensaver') || location.hash==='#screensaver' || 'wallpaperRegisterAudioListener' in window || 'wallpaperPropertyListener' in window || 'livelyPropertyListener' in window
let width=1,height=1,active=true,time=config.elapsed,frame=0,last=0

let current=-1,visible:Design|undefined
function fraction(){
  const at=locate(design,time)
  return playlist(design)?at.local/shotLength(at.design):actionTime(design,time)/20
}
function patchScene(patch:Partial<Design>){
  const frames=playlist(design)
  if(frames&&design.score){
    const score={...design.score},t=projectTime(frames,time,design.speed)
    for(const lane of ['pointer','effect','cameraSpeed'] as const){
      const value=patch[lane],list=score[lane]
      if(value===undefined||!list)continue
      const active=atRegion(list,t)
      if(active)score[lane]=list.map(r=>r!==active?r:lane==='effect'?{...r,effect:patch.effect}:{...r,keys:r.keys.map(k=>({...k,value}))})
    }
    design={...design,score}
  }
  const f=fraction()
  design=frames?{...design,sequence:frames.map((frame,i)=>i===current?editAt(frame,f,patch):frame)}:editAt(design,f,patch)
}
function paint(){
  const at=locate(design,time)
  const scene=resolveClips(at.design,fraction())
  if(current!==at.index||visible!==scene){
    visible=scene
    current=at.index
    lens.value=String(scene.cameraSpeed??1)
    showLens()
    pointer.value=scene.pointer??'ripple'
    effect.value=scene.effect??'dissolve'
    pulse.reset()
  }
  const frames=playlist(design)
  if(frames&&design.score){
    const controls=activeControls(design.score,projectTime(frames,time,design.speed))
    if(controls.pointer&&pointer.value!==controls.pointer){pointer.value=controls.pointer;pulse.reset()}
    if(controls.effect)effect.value=controls.effect
    if(controls.cameraSpeed!==undefined){lens.value=String(controls.cameraSpeed);showLens()}
  }
  engine.draw(design,width,height,time,undefined,undefined,active?pulse.sample():undefined)
}
function fit(){
  const scale=Math.min(devicePixelRatio||1,5120/Math.max(innerWidth,innerHeight))
  width=Math.round(innerWidth*scale)
  height=Math.round(innerHeight*scale)
  paint()
}
function tick(t:number){
  if(!active || document.hidden)return
  if(last)time+=Math.min(100,t-last)*.001
  last=t
  paint()
  frame=requestAnimationFrame(tick)
}
function sync(){
  cancelAnimationFrame(frame)
  pulse.reset()
  engine.resetGesture()
  last=0
  if(!document.hidden && active)frame=requestAnimationFrame(tick)
}

let hide=0
function wake(){
  if(saver)return
  document.body.classList.add('awake')
  clearTimeout(hide)
  hide=window.setTimeout(()=>{
    if(!bar.matches(':active') && !bar.querySelector(':focus-visible'))
      document.body.classList.remove('awake')
  },2400)
}
function interact(event:PointerEvent){
  wake()
  if(!active || event.target!==canvas || pointer.value==='off')return
  if(pointer.value==='operate')engine.operate(event)
  else if(event.type==='pointerdown'||event.type==='pointermove')pulse.touch(event,canvas)
}
function toggle(){
  active=!active
  const label=active?'暂停':'播放'
  play.setAttribute('aria-label',label)
  play.title=label+'（空格）'
  document.getElementById('play-symbol')!.toggleAttribute('hidden',active)
  document.getElementById('pause-symbol')!.toggleAttribute('hidden',!active)
  sync()
  if(!active)paint()
  wake()
}
function showSpeed(){
  speed.value=String(design.speed)
  speed.setAttribute('aria-valuetext',design.speed+' 倍速')
  rate.textContent=design.speed+'×'
}
function adjust(value:number){
  const next=stepSpeed(value,0)
  time=changeSpeed(design,time,next)
  design={...design,speed:next}
  showSpeed()
  wake()
}
function full(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  else document.documentElement.requestFullscreen?.().catch(()=>{})
}
function showFull(){
  const expanded=!!document.fullscreenElement
  const label=expanded?'退出全屏':'全屏'
  fullscreen.setAttribute('aria-label',label)
  fullscreen.title=label+'（F）'
  fullscreen.querySelector('path')!.setAttribute('d',expanded?
    'M6 2V6H2M12 2V6H16M12 16V12H16M2 12H6V16':
    'M2 6V2H6M12 2H16V6M16 12V16H12M6 16H2V12')
  wake()
}

bar.hidden=saver
const lens=document.querySelector<HTMLInputElement>('#lens')!
const lensRate=document.querySelector<HTMLOutputElement>('#lens-rate')!
lens.value=String(design.cameraSpeed??1)
const showLens=()=>{lensRate.value=lens.valueAsNumber===0?'固定':lens.value+'×'}
showLens()
lens.addEventListener('input',()=>{
  const at=locate(design,time)
  const local=playlist(design)?sceneSeconds(at.design,at.local):time
  patchScene(at.design.cuts?.some(c=>c.lane==='cameraSpeed')?{cameraSpeed:lens.valueAsNumber}:cameraChange(at.design,local,lens.valueAsNumber))
  if(!active)paint()
  showLens()
  wake()
})
pointer.value=design.pointer??'ripple'
effect.value=design.effect??'dissolve'
fullscreen.hidden=!document.fullscreenEnabled
showSpeed()
bar.addEventListener('focusin',wake)
bar.addEventListener('focusout',wake)
play.addEventListener('click',toggle)
speed.addEventListener('input',()=>adjust(speed.valueAsNumber))
rate.addEventListener('click',()=>adjust(1))
pointer.addEventListener('change',()=>{
  patchScene({pointer:pointer.value as Design['pointer'],...(pointer.value==='operate'?{script:true}:{})})
  if(!active)paint()
  pulse.reset()
  wake()
})
effect.addEventListener('change',()=>{
  patchScene({effect:effect.value as Design['effect']})
  if(effect.value!=='off'){
    if(!playlist(design)&&!design.cuts?.some(c=>c.lane==='effect'))time=nextSweep(design,time)
    if(!active)toggle()
  }else if(!active)paint()
  wake()
})
fullscreen.addEventListener('click',full)
window.addEventListener('pointermove',interact)
window.addEventListener('pointerdown',interact)
window.addEventListener('pointerup',interact)
window.addEventListener('pointercancel',interact)
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.defaultPrevented)return
  if(e.code==='BracketLeft'||e.code==='BracketRight'){
    e.preventDefault()
    adjust(stepSpeed(design.speed,e.code==='BracketLeft'?-1:1))
    return
  }
  if(e.repeat)return
  if(playlist(design)&&(e.key==='ArrowLeft'||e.key==='ArrowRight') && !e.composedPath().includes(bar)){
    time=seekScene(design,current+(e.key==='ArrowLeft'?-1:1))
    paint()
    wake()
    return
  }
  if(e.code==='Space'){
    if(e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement)return
    e.preventDefault()
    toggle()
  }else if(e.code==='KeyF')full()
  else if(e.code==='Digit0'||e.code==='Numpad0')adjust(1)
})
canvas.addEventListener('dblclick',full)
canvas.addEventListener('webglcontextrestored',fit)
document.addEventListener('fullscreenchange',showFull)
document.addEventListener('visibilitychange',sync)
window.addEventListener('resize',fit)
fit()
sync()
wake()
