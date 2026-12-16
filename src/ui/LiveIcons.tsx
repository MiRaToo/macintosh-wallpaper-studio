import { useEffect, useState } from 'react'
import { animatedIcons, isDynamic, pose } from '../art/actors'
import { BUILT_INS } from '../art/icons'
import { type Design, preset } from '../art/design'
import { Pixel } from './parts'

const demo={...preset(0),ids:BUILT_INS.filter(item=>isDynamic(item.id)).map(item=>item.id)}
export function LiveIcons({children,design=demo}:{design?:Design;children:(render:(id:string)=>React.ReactNode)=>React.ReactNode}){
  const [now,tick]=useState(()=>new Date())
  useEffect(()=>{
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer=window.setInterval(()=>{if(!document.hidden)tick(new Date())},reduce?1000:125)
    return ()=>clearInterval(timer)
  },[])
  const f=pose(design,now,matchMedia('(prefers-reduced-motion: reduce)').matches?0:now.getTime()/1000)
  const items=animatedIcons(design,f,now)
  return <>{children(id=>{
    const item=items.find(i=>i.id===id)!
    return <span className="live-pixel" style={id==='pointer'?{transform:'translate('+f.dx+'px,'+f.dy+'px)'}:undefined}>
      <Pixel glyph={item.glyph} size={40}/>
    </span>
  })}</>
}

export function TimePixel({id,design}:{id:string;design:import('../art/design').Design}){
  const [now,tick]=useState(()=>new Date())
  useEffect(()=>{
    const timer=window.setInterval(()=>{if(!document.hidden)tick(new Date())},1000)
    return ()=>clearInterval(timer)
  },[])
  const d={...design,layout:'plain' as const,ids:[id],positionCount:undefined}
  const [clock]=animatedIcons(d,pose(d,now,now.getTime()/1000),now)
  return <Pixel glyph={clock.glyph}/>
}
