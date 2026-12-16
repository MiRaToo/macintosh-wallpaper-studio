import { ArrowRight } from 'lucide-react'
import { type PointerEvent } from 'react'
import { Range } from './parts'

const compass=['右','右下','下','左下','左','左上','上','右上']
export function Direction({value,change}:{value:number;change:(angle:number)=>void}){
  const degrees=value%360
  function aim(e:PointerEvent<HTMLDivElement>){
    const b=e.currentTarget.getBoundingClientRect()
    const x=e.clientX-b.left-b.width/2, y=e.clientY-b.top-b.height/2
    if(Math.hypot(x,y)<6)return
    change((Math.round(Math.atan2(y,x)*180/Math.PI)+360)%360)
  }
  return <div className="slide-axis">
    <div className="direction-dial" role="slider" tabIndex={0} aria-label="方向盘"
      aria-valuemin={0} aria-valuemax={359} aria-valuenow={degrees} aria-valuetext={degrees+'°'}
      onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);aim(e)}}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))aim(e)}}
      onKeyDown={e=>{
        const step=e.shiftKey?45:1
        const sign=['ArrowRight','ArrowUp'].includes(e.key)?1:['ArrowLeft','ArrowDown'].includes(e.key)?-1:0
        if(!sign&&e.key!=='Home'&&e.key!=='End')return
        e.preventDefault()
        change(sign?(degrees+sign*step+360)%360:e.key==='Home'?0:359)
      }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {Array.from({length:32},(_,i)=><path key={i} d={'M50 4V'+(i%4?8:12)}
          stroke={i%4?'#ceced6':'#888893'} strokeWidth="1.6" transform={'rotate('+i*11.25+' 50 50)'}/>)}
        <g transform={'rotate('+degrees+' 50 50)'} fill="currentColor">
          <path d="M28 50H76M64 38L76 50L64 62" stroke="currentColor" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
          <circle cx="92" cy="50" r="5"/>
        </g>
      </svg>
    </div>
    <div className="direction-fields">
      <Range label="画面方向" min={0} max={360} unit="°" value={value} change={change}/>
      <div className="compass" role="group" aria-label="常用方向">
        {compass.map((name,i)=><button key={name} title={'向'+name} aria-label={'向'+name}
          aria-pressed={degrees===45*i} onClick={()=>change(45*i)}>
          <ArrowRight size={15} style={{transform:'rotate('+45*i+'deg)'}}/>
        </button>)}
      </div>
    </div>
  </div>
}
