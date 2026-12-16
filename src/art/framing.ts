import { type Design, shotLength, easing, progressAt } from './design'
import { clipAt, lensTravel, type Cut } from './tracks'

export type PoseKey='from'|'to'
export type FramingPoint={x:number;y:number;zoom:number}
export type Framing={
  start:number;end:number
  from:FramingPoint;to:FramingPoint
  // Source bounds retain the trajectory when a retimed move is split.
  source?:[number,number]
}
export const neutral:FramingPoint={x:0,y:0,zoom:100}
export const fullFraming:Framing={start:0,end:1,from:neutral,to:neutral}
export const limit=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
export function validFraming(value:unknown):value is Framing{
  if(!value||typeof value!=='object')return false
  const f=value as Framing
  const unit=(n:number)=>Number.isFinite(n)&&n>=0&&n<=1
  return unit(f.start)&&unit(f.end)&&f.start<f.end&&
    [f.from,f.to].every(p=>p&&[p.x,p.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=500)&&
      Number.isFinite(p.zoom)&&p.zoom>=25&&p.zoom<=400)&&
    (f.source===undefined||(Array.isArray(f.source)&&f.source.length===2&&f.source.every(unit)&&f.source[0]<=f.source[1]))
}

export function framingAt(d:Design,fraction:number){
  const clip=clipAt(d,'move',fraction)
  const cut=d.cuts?.find(c=>c.lane==='move'&&c.at===clip.at)
  const data=(cut?.lane==='move'?cut.framing:d.framing)??fullFraming
  const span=clip.end-clip.at
  const start=clip.at+span*data.start,end=clip.at+span*data.end
  return {clip,data,start,end,span}
}
export function setFraming(d:Design,fraction:number,framing?:Framing):Design{
  const {at}=clipAt(d,'move',fraction)
  if(!at)return {...d,framing}
  return {...d,cuts:d.cuts!.map(c=>c.lane==='move'&&c.at===at?{...c,framing}:c)}
}
export type Trim='start'|'end'|'move'|'length'
export function trimMove(d:Design,fraction:number,mode:Trim,value:number){
  const {clip,data,start,end,span}=framingAt(d,fraction)
  const gap=Math.min(.1/shotLength(d),span)
  const a=mode==='move'?limit(value,clip.at,clip.end-(end-start)):
    mode==='start'?limit(value,clip.at,end-gap):start
  const b=mode==='move'?a+end-start:mode==='length'?limit(a+value,a+gap,clip.end):
    mode==='end'?limit(value,a+gap,clip.end):end
  return setFraming(d,fraction,{...data,start:limit((a-clip.at)/span,0,1),end:limit((b-clip.at)/span,0,1)})
}
export function interpolate(a:FramingPoint,b:FramingPoint,u:number):FramingPoint{
  return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,zoom:a.zoom+(b.zoom-a.zoom)*u}
}

// Account for speed holds while still reaching the exact end pose.
// A fixed background lens can also be animated with manual keyframes.
export function moveProgress(d:Design,start:number,end:number,t:number){
  const first=lensTravel(d,start),distance=lensTravel(d,end)-first
  return limit(distance>1e-10?(lensTravel(d,t)-first)/distance:(t-start)/(end-start),0,1)
}

// Evaluate the part of the source curve covered by this clip. Applying a
// fresh ease at each split would introduce a stop in the middle of a pan.
export function poseProgress(d:Design,a:number,b:number,u:number){
  const ease=easing(d)
  if(!ease||u===0||u===1)return u
  const total=lensTravel(d,1)
  const lo=total?lensTravel(d,a)/total:a
  const hi=total?lensTravel(d,b)/total:b
  const from=progressAt(lo,ease),to=progressAt(hi,ease)
  return to-from>1e-10?limit((progressAt(lo+(hi-lo)*u,ease)-from)/(to-from),0,1):u
}

// Invert accumulated speed only when splitting a retimed clip, never per frame.
function splitSource(d:Design,lo:number,hi:number,u:number){
  if(!u||u===1||!d.cuts?.some(c=>c.lane==='cameraSpeed'))return lo+(hi-lo)*u
  let a=lo,b=hi
  for(let i=0;i<44;i++){
    const mid=(a+b)/2
    if(moveProgress(d,lo,hi,mid)<u)a=mid
    else b=mid
  }
  return (a+b)/2
}

// A split inside a hold creates a still segment. Splitting a motion does
// not replay the entire pan or duplicate the endpoint offsets.
export function splitMove(d:Design,at:number):Design{
  const {clip,data,start,end}=framingAt(d,at)
  const [lo,hi]=data.source??[clip.at,clip.end]
  if(at<=clip.at||at>=clip.end)return d
  const u=moveProgress(d,start,end,at)
  const mid=interpolate(data.from,data.to,poseProgress(d,lo,hi,u))
  const source=limit(splitSource(d,lo,hi,u),lo,hi)
  function portion(a:number,b:number):[number,number]{
    return b<=start||a>=end?[0,1]:[limit((start-a)/(b-a),0,1),limit((end-a)/(b-a),0,1)]
  }
  const [s1,e1]=portion(clip.at,at),[s2,e2]=portion(at,clip.end)
  const left=setFraming(d,at,{...data,start:s1,end:e1,to:mid,source:[lo,source]})
  const next:Cut={lane:'move',at,value:clip.value as Design['move'],framing:{...data,start:s2,end:e2,from:mid,source:[source,hi]}}
  return {...left,cuts:[...left.cuts??[],next].sort((a,b)=>a.at-b.at)}
}

// Rejoin contiguous source ranges without stretching only the first half
// of a split pan. Unrelated clips keep the left clip's settings.
export function mergeMove(d:Design,at:number):Design{
  const right=framingAt(d,at)
  const prev=clipAt(d,'move',at-Number.EPSILON)
  const left=framingAt(d,(prev.at+at)/2)
  const a=left.data.source,b=right.data.source
  const merged={...d,cuts:d.cuts?.filter(c=>c.lane!=='move'||c.at!==at)}
  if(!a||!b||a[1]!==b[0]||left.clip.value!==right.clip.value)return merged
  const span=right.clip.end-prev.at
  const start=a[0]===a[1]?right.start:left.start
  const end=b[0]===b[1]?left.end:right.end
  return setFraming(merged,prev.at,{
    from:left.data.from,to:right.data.to,source:[a[0],b[1]],
    start:start<end?(start-prev.at)/span:0,end:start<end?(end-prev.at)/span:1
  })
}
