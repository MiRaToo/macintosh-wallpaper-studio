import { Check, RotateCw } from 'lucide-react'
import { MOVES, period, type Design, type Move } from '../art/design'
import { EFFECTS, POINTERS } from '../art/motion'
import { Range, Toggle } from './parts'

export type MotionChange=(patch:Partial<Design>,preview?:boolean)=>void
type Settings={design:Design;change:MotionChange}
export function SpeedControl({design,change,compact=false}:Settings & {compact?:boolean}){
  return <Range min={.25} max={4} step={.25} value={design.speed} label={compact?'播放倍速':'播放速度'}
    unit="×" change={speed=>change({speed})}
    action={<button className="speed-reset" title="恢复原速 (0)" onClick={()=>change({speed:1})}>原速</button>}/>
}

export function MotionControls({design:d,change}:Settings){
  const effect=d.effect??'dissolve',pointer=d.pointer??'ripple'
  return <div className="popup-body motion-panel">
    <div className="row"><h3>屏保动效</h3><small>每圈 {Number(period(d).toFixed(1))} 秒</small></div>
    <SpeedControl design={d} change={change} compact/>
    <div className="soft-line"/>
    <div className="motion-group">
      <h4>镜头运动</h4>
      <div className="motion-cameras" role="group" aria-label="镜头运动">
        {(Object.keys(MOVES) as Move[]).map(value=>
          <button key={value} aria-pressed={d.move===value} onClick={()=>change({move:value})}>
            {MOVES[value]}{d.move===value&&<Check size={14}/>}
          </button>)}
      </div>
    </div>
    <div className="motion-group">
      <div className="row"><h4>画面特效</h4>
        <button disabled={effect==='off'} className="small-link" onClick={()=>change({},true)}
          title="跳到当前片段的特效开始处并播放"><RotateCw size={13}/>试播</button>
      </div>
      <div className="binary" role="group" aria-label="画面特效">
        {(Object.keys(EFFECTS) as (keyof typeof EFFECTS)[]).map(f=><button key={f} aria-pressed={effect===f}
          onClick={()=>change({effect:f},f!=='off')}>{EFFECTS[f]}</button>)}
      </div>
    </div>
    <div className="motion-group">
      <h4>鼠标互动</h4>
      <div className="binary" role="group" aria-label="鼠标互动">
        {(Object.keys(POINTERS) as (keyof typeof POINTERS)[]).map(p=><button key={p} aria-pressed={pointer===p}
          onClick={()=>change({pointer:p})}>{POINTERS[p]}</button>)}
      </div>
      <small>播放时移动指针，或在全屏时轻触画面。</small>
    </div>
    <div className="row"><span>光谱循环</span><Toggle label="光谱循环" value={d.spectrum} onChange={spectrum=>change({spectrum})}/></div>
  </div>
}
