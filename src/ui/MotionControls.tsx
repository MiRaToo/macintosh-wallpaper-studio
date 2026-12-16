import { SceneActions } from './SceneActions'
import { useEffect, useState } from 'react'
import { localTime } from '../art/clock'
import { available, localWatch } from '../art/actors'
import { activeIds, actors, cameraLoop, easing, flowing, MOVES, progressAt, shotLength, type Actor, type Design, type Move } from '../art/design'
import { ChevronDown, Focus, MoveHorizontal, Orbit, Route, RotateCw, ZoomIn } from 'lucide-react'
import { EFFECTS, POINTERS } from '../art/motion'
import { Range, Toggle } from './parts'
import { Direction } from './Direction'

export type MotionChange=(patch:Partial<Design>,preview?:boolean)=>void
type Settings={design:Design;change:MotionChange}

function LocalClock(){
  const [now,set]=useState(()=>new Date())
  useEffect(()=>{
    const timer=window.setInterval(()=>set(new Date()),1000)
    return ()=>clearInterval(timer)
  },[])
  return <div className="live-time row"><span>本机时间</span><time>{localTime(now)+':'+String(now.getSeconds()).padStart(2,'0')}</time></div>
}

const names={speaker:'音量脉动',pointer:'指针移动与点击',watch:'手表转动',clock:'时钟秒针',dog:'小狗摇尾',mac:'笑脸眨眼',caret:'文本光标闪烁'}
export function Elements({design:d,change,only}:Settings & {only?:string}){
  const visible=actors.filter(id=>only?only===id:available(d,id))
  const digital=only?only==='digital':activeIds(d).includes('digital')
  const local=localWatch(d)
  const set=(id:Actor,n:number)=>change({actors:{...d.actors,[id]:n}})
  const rates=visible.filter(id=>id!=='clock'&&(id!=='watch'||!local))
  if(!visible.length&&!digital)return null
  return <>
    {!only&&<div className="row"><h4>图案动作</h4><button className="small-link" onClick={()=>change({actors:{},watchMode:'local',volumeStyle:'wave'})}>恢复默认</button></div>}
    {(digital||visible.includes('clock')||visible.includes('watch'))&&<LocalClock/>}
    {digital&&<small>数字时间始终跟随本机，按 24 小时制显示。</small>}
    {visible.includes('watch')&&<div className="motion-group">
      <h4>手表模式</h4>
      <div className="binary equal" role="group" aria-label="手表模式">
        <button aria-pressed={local} onClick={()=>change({watchMode:'local'})}>本机时间</button>
        <button aria-pressed={!local} onClick={()=>change({watchMode:'spin'})}>循环转动</button>
      </div>
    </div>}
    {visible.includes('clock')&&<div className="row">时钟秒针<Toggle label="时钟秒针" value={d.actors?.clock!==0} onChange={on=>set('clock',Number(on))}/></div>}
    {visible.includes('speaker')&&<div className="motion-group">
      <h4>音量图案</h4>
      <div className="binary equal">
        <button aria-pressed={d.volumeStyle!=='meter'} onClick={()=>change({volumeStyle:'wave'})}>声波扩散</button>
        <button aria-pressed={d.volumeStyle==='meter'} onClick={()=>change({volumeStyle:'meter'})}>音量跳格</button>
      </div>
      <small>按动画节奏变化，不读取设备音频。</small>
    </div>}
    {rates.map(id=><Range key={id} label={names[id]} min={0} max={4} step={.25} unit="×" value={d.actors?.[id]??1} change={n=>set(id,n)}/>)}
    {!!rates.length&&<small>设为 0× 可暂停该动作。</small>}
  </>
}

function Pace({design:d,change,sequence}:Settings & {sequence:boolean}){
  const ease=easing(d)
  const points=Array.from({length:81},(_,i)=>[i*3,70-progressAt(i/80,ease)*64].join(',')).join(' ')
  return <details className="pace" open={sequence||undefined}>
    <summary>{sequence?'本幕速度曲线':'时长与速度曲线'}<ChevronDown size={15}/></summary>
    <div className="pace-body">
      {!sequence&&<><Range label={d.move==='tour'?'每幕时长':flowing(d)?'每段时长':'单圈时长'} min={1} max={600} step={.1} value={shotLength(d)} unit=" 秒" change={shot=>change({shot})}/>
      <small>时长按镜头与全局均为 1× 计算。</small></>}
      <svg viewBox="-5 0 250 76" className="pace-plot" aria-label="时间与镜头进度">
        <path d="M0 6H240V70H0Z M60 6V70M120 6V70M180 6V70M0 38H240" stroke="#e1e1e7" fill="none"/>
        <path d="M0 70L240 6" stroke="#aaaab6" strokeDasharray="3 4"/>
        <polyline points={points} stroke="currentColor" fill="none" strokeWidth="2.5"/>
        <circle cx="0" cy="70" r="3"/><circle cx="240" cy="6" r="3"/>
      </svg>
      <Range label="缓入缓出" min={0} max={100} unit="%" value={ease} change={ease=>change({ease})}/>
      <small>数值越高，镜头在每段开头和结尾越慢。</small>
      {!sequence&&<div className="motion-cameras">
        <button onClick={()=>change({move:'slide',shot:27,speed:1,cameraSpeed:1,slideAngle:d.slideAngle??180,ease:0})}>经典平移 · 27 秒</button>
        <button onClick={()=>change({move:'track',shot:20,cameraSpeed:1,ease:0})}>经典运镜 · 20 秒</button>
      </div>}
    </div>
  </details>
}
const symbols={wander:Orbit,slide:MoveHorizontal,zoom:ZoomIn,tour:Route,track:Route}
export function Lens({design:d,change,section='all'}:Settings & {section?:'all'|'move'|'speed'}){
  const speed=d.cameraSpeed??1
  function pick(move:Move){
    change({move,...(!speed?{cameraSpeed:1}:{}),...(move===d.move?{}:{ease:undefined}),
      ...(move==='slide'?{slideAngle:d.slideAngle??180}:{})})
  }
  if(section==='move')return <div className="lens-mode row">
    <label htmlFor="movement">基础运动</label>
    <select id="movement" value={speed?d.move:'fixed'} onChange={e=>{
      if(e.target.value==='fixed')change({cameraSpeed:0})
      else pick(e.target.value as Move)
    }}>
      <option value="fixed">固定镜头</option>
      {(Object.keys(MOVES) as Move[]).filter(m=>m!=='tour').map(m=><option key={m} value={m}>{MOVES[m]}</option>)}
    </select>
    {d.move==='slide'&&speed>0&&<details>
      <summary>平移方向与路径</summary>
      <Direction value={d.slideAngle??180} change={slideAngle=>change({slideAngle})}/>
      {d.layout!=='plain'&&<div className="row">往返<Toggle label="往返" value={!!d.slideReturn} onChange={slideReturn=>change({slideReturn})}/></div>}
    </details>}
  </div>
  return <>
    {section!=='speed'&&<><div className="motion-group">
      <div className="row"><h3>镜头运动</h3><small>{!speed?'已固定':(flowing(d)?'每段 ':'每圈 ')+Number(cameraLoop(d).toFixed(1))+' 秒'}</small></div>
      <div className="motion-cameras camera-choices" role="group" aria-label="镜头运动">
        <button className="fix-camera" aria-pressed={!speed} onClick={()=>change({cameraSpeed:0})}><Focus size={16}/>固定镜头</button>
        {(Object.keys(MOVES) as Move[]).filter(m=>m!=='tour'||d.move==='tour').map(move=>{
          const Symbol=symbols[move]
          return <button key={move} disabled={!d.ids.length&&move==='tour'} aria-pressed={d.move===move&&speed>0}
            onClick={()=>pick(move)}><Symbol size={16}/>{MOVES[move]}</button>
        })}
      </div>
    </div>
    {d.move==='slide'&&speed>0&&<div className="motion-group direction-group">
      <Direction value={d.slideAngle??180} change={slideAngle=>change({slideAngle})}/>
      {d.layout==='plain'?<small>自由画布沿箭头方向往返，图案始终留在画面附近。</small>:
        <div className="binary equal" role="group" aria-label="平移方式">
          <button aria-pressed={!d.slideReturn} onClick={()=>{if(d.slideReturn||d.slideAngle===undefined)change({slideReturn:false})}}>单向连续</button>
          <button aria-pressed={!!d.slideReturn} onClick={()=>{if(!d.slideReturn)change({slideReturn:true})}}>往返</button>
        </div>}
    </div>}
    </>}
    <div className="motion-group">
      <Range label="镜头速度" min={0} max={4} step={.05} unit="×" value={speed} change={cameraSpeed=>change({cameraSpeed})}
        action={<button className="speed-reset" onClick={()=>change({cameraSpeed:1})}>原速</button>}/>
      <small>{!speed?(section==='speed'?'基础运动已固定，首尾取景和图案动作仍会播放。':'镜头已固定，图案动作独立播放。'):'只改变取景移动速度，不影响图案动作。'}</small>
    </div>
    <Pace design={d} change={change} sequence={section==='speed'}/>
  </>
}

export function Playback({design:d,change,section='all'}:Settings & {section?:'all'|'effect'|'pointer'|'action'|'speed'}){
  const all=section==='all'
  const effect=d.effect??'dissolve',pointer=d.pointer??'ripple'
  return <>
    {(all||section==='speed')&&<div className="motion-group">
      <Range min={.25} max={4} step={.25} value={d.speed} label="全局播放倍速" unit="×" change={speed=>change({speed})}
        action={<button className="speed-reset" title="恢复原速 (0)" onClick={()=>change({speed:1})}>原速</button>}/>
      <small>同时调整镜头、动作和特效，本机时钟保持实时。</small>
    </div>}
    {(all||section==='action')&&<SceneActions design={d} change={change}/>}
    {all&&<div className="soft-line"/>}
    {(all||section==='effect')&&<div className="motion-group">
      <div className="row"><h4>画面特效</h4>
        <button disabled={effect==='off'} className="small-link" onClick={()=>change({},true)}><RotateCw size={13}/>试播</button>
      </div>
      <div className="binary" role="group" aria-label="画面特效">
        {(Object.keys(EFFECTS) as (keyof typeof EFFECTS)[]).map(f=><button key={f} aria-pressed={effect===f}
          onClick={()=>change({effect:f},f!=='off')}>{EFFECTS[f]}</button>)}
      </div>
    </div>}
    {(all||section==='pointer')&&<div className="motion-group">
      <h4>鼠标互动</h4>
      <div className="binary" role="group" aria-label="鼠标互动">
        {(Object.keys(POINTERS) as (keyof typeof POINTERS)[]).filter(p=>p!=='operate'||d.move!=='tour').map(p=><button key={p} aria-pressed={pointer===p}
          onClick={()=>change(p==='operate'?{pointer:p,script:true}:{pointer:p})}>{POINTERS[p]}</button>)}
      </div>
      <small>在播放中移动或点按画面。「操作场景」支持拖动音量、选字、拖放、手绘和点击时钟。</small>
    </div>}
    {(all||section==='effect')&&<div className="row"><h4>光谱循环</h4><Toggle label="光谱循环" value={d.spectrum} onChange={spectrum=>change({spectrum})}/></div>}
    {(all||section==='action')&&(actors.some(id=>available(d,id))||activeIds(d).includes('digital'))&&<>
      <div className="soft-line"/>
      <Elements design={d} change={change}/>
    </>}
  </>
}

export function MotionControls(props:Settings){
  const [lens,select]=useState(false)
  return <div className="popup-body motion-panel">
    <div className="binary equal motion-tabs" role="group" aria-label="动效设置">
      <button aria-pressed={!lens} onClick={()=>select(false)}>播放</button>
      <button aria-pressed={lens} onClick={()=>select(true)}>镜头</button>
    </div>
    {lens?<Lens {...props}/>:<Playback {...props}/>}
  </div>
}
