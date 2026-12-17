import { MOVES, progressAt, type Design } from './design'
import { cursorPoint, enablePath, joinedMouse, sliceMouse, validMouse, type CursorPoint, type MousePath } from './mouse'
import { framingAt, interpolate, neutral, type FramingPoint } from './framing'
import { EFFECTS, POINTERS } from './motion'
import { clamp, schedule } from './timeline'
import { clips, lanes, type Lane } from './tracks'

// Region bounds are absolute project seconds at 1x. Keys are relative to
// the region so a time stretch is lossless, including across scene changes.
export type KeyValue=number|string|FramingPoint
// A partial easing interval prevents an extra stop at a split or overwrite.
export type Key={at:number;value:KeyValue;point?:CursorPoint;curve?:[number,number]}
export type Region={
  start:number;end:number;keys:Key[];mouse?:MousePath
  move?:Exclude<Design['move'],'tour'>|'fixed'
  effect?:Design['effect']
  ease?:number;angle?:number;returning?:boolean
  source?:[number,number]
}
export type Score=Partial<Record<Lane,Region[]>>
export const minTime=.1
export const maxKeys=128
export const maxRegions=1024
export const keyTime=(r:Region,k:Key)=>r.start+(r.end-r.start)*k.at
export const phase=(r:Region,t:number)=>clamp((t-r.start)/(r.end-r.start),0,1)
export function regionBefore(list:Region[],t:number){
  let lo=0,hi=list.length
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(list[mid].start<=t)lo=mid+1
    else hi=mid
  }
  return list[lo-1] as Region|undefined
}
export function atRegion(list:Region[],t:number){
  const r=regionBefore(list,t)
  return r&&t<r.end?r:undefined
}
export const atKey=(r:Region,t:number)=>r.keys.findIndex(k=>Math.abs(keyTime(r,k)-t)<.00001)

function validRegion(r:Region,lane:Lane,total:number){
  const within=(n:unknown,a:number,b:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b
  if(!r||!within(r.start,0,total)||!within(r.end,r.start+1e-7,total+1e-7))return false
  if(lane==='move'&&(typeof r.move!=='string'||(r.move!=='fixed'&&(!Object.hasOwn(MOVES,r.move)||String(r.move)==='tour'))))return false
  if(lane==='effect'&&(typeof r.effect!=='string'||!Object.hasOwn(EFFECTS,r.effect)))return false
  if(lane==='pointer'?!validMouse(r):r.mouse!==undefined)return false
  if(r.ease!==undefined&&(lane!=='move'&&lane!=='pointer'||!within(r.ease,0,100))||r.angle!==undefined&&!within(r.angle,0,360)||
    r.returning!==undefined&&typeof r.returning!=='boolean')return false
  if(r.source!==undefined&&(!Array.isArray(r.source)||r.source.length!==2||!within(r.source[0],0,1)||!within(r.source[1],r.source[0],1)))return false
  return Array.isArray(r.keys)&&r.keys.length>=2&&r.keys.length<=maxKeys&&r.keys[0]?.at===0&&r.keys.at(-1)?.at===1&&
    r.keys.every((k,i)=>{
      if(!k||lane!=='pointer'&&k.point!==undefined||!within(k.at,0,1)||i&&k.at<=r.keys[i-1].at)return false
      if(k.curve!==undefined&&(!Array.isArray(k.curve)||k.curve.length!==2||
        !within(k.curve[0],0,1)||!within(k.curve[1],k.curve[0],1)))return false
      const v=k.value
      if(lane==='move')return !!v&&typeof v==='object'&&within(v.x,-500,500)&&within(v.y,-500,500)&&within(v.zoom,25,400)
      if(lane==='pointer')return typeof v==='string'&&Object.hasOwn(POINTERS,v)
      return within(v,0,lane==='effect'?100:4)
    })
}
export function validScore(score:Score,total:number){
  return !!score&&typeof score==='object'&&!Array.isArray(score)&&Object.keys(score).every(name=>{
    const lane=name as Lane,list=score[lane]
    return lanes.includes(lane)&&Array.isArray(list)&&list.length<=maxRegions&&
      list.every((r,i)=>validRegion(r,lane,total)&&(!i||list[i-1].end<=r.start+1e-8))
  })
}
const pair=(a:KeyValue,b=a):Key[]=>[{at:0,value:a},{at:1,value:b}]
export function newRegion(lane:Lane,start:number,end:number):Region{
  if(lane==='move')return {start,end,move:'fixed',keys:pair(neutral,{...neutral,zoom:125})}
  if(lane==='effect')return {start,end,effect:'wave',keys:pair(0,100)}
  if(lane==='pointer')return enablePath({start,end,keys:pair('ripple')})
  return {start,end,keys:pair(1)}
}

// Old work remains on its original renderer until the first edit to each
// lane. The very same projected regions feed the timeline and the player.
const cache=new WeakMap<Design[],Score>()
export function regions(frames:Design[],score:Score|undefined,lane:Lane):Region[]{
  if(score?.[lane])return score[lane]
  let all=cache.get(frames)
  if(!all){all={};cache.set(frames,all)}
  if(all[lane])return all[lane]
  const list:Region[]=[]
  for(const {frame,start,length} of schedule(frames).spans){
    for(const c of clips(frame,lane)){
      const bounds={start:start+length*c.at,end:start+length*c.end}
      if(lane==='move'){
        const f=framingAt(frame,c.at)
        list.push({start:start+length*f.start,end:start+length*f.end,move:c.value as Region['move'],
          keys:pair(f.data.from,f.data.to),angle:frame.slideAngle,returning:frame.slideReturn,
          ease:frame.ease,source:f.data.source??[c.at,c.end]})
      }else if(lane==='effect')list.push({...bounds,effect:c.value as Region['effect'],keys:pair(0,100)})
      else list.push({...bounds,keys:pair(c.value)})
    }
  }
  return all[lane]=list
}
export function sample(r:Region,t:number):KeyValue{
  const hit=atKey(r,t)
  if(hit>=0)return r.keys[hit].value
  const u=phase(r,t)
  const i=r.keys.findIndex(k=>k.at>u)
  if(i<1)return r.keys[r.keys.length-1].value
  const a=r.keys[i-1],b=r.keys[i]
  const [lo,hi]=a.curve??[0,1]
  const ease=r.ease??0,p=(u-a.at)/(b.at-a.at),from=progressAt(lo,ease),to=progressAt(hi,ease)
  const v=to-from<1e-9?p:(progressAt(lo+p*(hi-lo),ease)-from)/(to-from)
  if(typeof a.value==='number')return a.value+((b.value as number)-a.value)*v
  if(typeof a.value==='string')return a.value
  return interpolate(a.value,b.value as FramingPoint,v)
}
export function setKey(r:Region,t:number,value=sample(r,t),preservePath=true):Region{
  const i=atKey(r,t)
  if(i<0&&r.keys.length>=maxKeys)return r
  const keys=r.keys.slice()
  if(i>=0)keys[i]={...keys[i],value}
  else {
    const key:Key={at:phase(r,t),value}
    if(r.mouse){
      key.point=cursorPoint(r,t)
      // A reaction change along an eased path must not introduce a new
      // stop. Divide only the source curve when the position is unchanged.
      const j=keys.findIndex(k=>k.at>key.at)-1
      if(preservePath&&r.ease&&j>=0){
        const a=keys[j],b=keys[j+1]
        const [lo,hi]=a.curve??[0,1]
        const cut=lo+(hi-lo)*(key.at-a.at)/(b.at-a.at)
        keys[j]={...a,curve:[lo,cut]}
        key.curve=[cut,hi]
      }
    }
    keys.push(key)
  }
  return {...r,keys:keys.sort((a,b)=>a.at-b.at)}
}
export function removeKey(r:Region,i:number):Region{
  if(i<1||i>=r.keys.length-1)return r
  const keys=r.keys.slice(),left=keys[i-1],right=keys[i]
  if(left.curve&&right.curve&&left.curve[1]===right.curve[0]){
    keys[i-1]={...left,curve:[left.curve[0],right.curve[1]]}
  }
  keys.splice(i,1)
  return {...r,keys}
}

// Adjacent identical positions describe a dwell. Moving its handle should
// move the entire stop, including a later click. Option moves just one key.
export function setCursorPoint(r:Region,t:number,point:CursorPoint,linked=false):Region{
  const path=enablePath(r)
  const position={x:clamp(point.x,0,100),y:clamp(point.y,0,100)}
  if(linked){
    const keys=path.keys.slice(),index=atKey(path,t)
    const i=index>=0?index:keys.findIndex(k=>keyTime(path,k)>t)
    const same=(j:number)=>keys[j]?.point?.x===keys[i].point!.x&&keys[j]?.point?.y===keys[i].point!.y
    if(i>=0&&(index>=0||same(i-1))){
      let first=i,last=i
      while(first>0&&same(first-1))first--
      while(last+1<keys.length&&same(last+1))last++
      if(first!==last){
        for(let j=first;j<=last;j++)keys[j]={...keys[j],point:position}
        return {...path,keys}
      }
    }
  }
  const next=setKey(path,t,sample(path,t),false)
  const i=atKey(next,t)
  if(i<0)return r
  const keys=next.keys.slice()
  keys[i]={...keys[i],point:position}
  return {...next,keys}
}
export function keyBounds(r:Region,i:number){
  if(i<=0||i>=r.keys.length-1)return {min:r.start,max:r.end}
  const a=keyTime(r,r.keys[i-1]),b=keyTime(r,r.keys[i+1])
  const pad=Math.min(.01,(b-a)/3)
  return {min:a+pad,max:b-pad}
}
export function shiftKey(r:Region,i:number,t:number):Region{
  if(i<=0||i>=r.keys.length-1)return r
  const keys=r.keys.slice(),{min,max}=keyBounds(r,i)
  keys[i]={...keys[i],at:phase(r,clamp(t,min,max))}
  return {...r,keys}
}
export function trimRegion(r:Region,mode:'start'|'end'|'move'|'length',t:number,total:number):Region{
  const span=r.end-r.start
  if(mode==='move'){
    const start=clamp(t,0,total-span)
    return {...r,start,end:Math.min(total,start+span)}
  }
  if(mode==='start')return {...r,start:clamp(t,0,Math.max(0,r.end-minTime))}
  return {...r,end:clamp(mode==='length'?r.start+t:t,Math.min(total,r.start+minTime),total)}
}
export function sliceRegion(r:Region,start:number,end:number):Region{
  const keys:Key[]=[]
  for(let i=0;i<r.keys.length-1;i++){
    const k=r.keys[i],a=keyTime(r,k),b=keyTime(r,r.keys[i+1])
    const first=Math.max(start,a),last=Math.min(end,b)
    if(last<=first+1e-9)continue
    const key:Key={at:keys.length?(first-start)/(end-start):0,value:sample(r,first)}
    if(r.mouse)key.point=cursorPoint(r,first)
    if(r.ease||k.curve){
      const [lo,hi]=k.curve??[0,1]
      const at=(t:number)=>clamp(lo+(hi-lo)*(t-a)/(b-a),lo,hi)
      key.curve=[at(first),at(last)]
    }
    keys.push(key)
  }
  const last:Key={at:1,value:sample(r,end)}
  if(r.mouse)last.point=cursorPoint(r,end)
  keys.push(last)
  const result={...r,start,end,keys}
  if(r.mouse)result.mouse=sliceMouse(r,start,end)
  if(r.move){
    const [a,b]=r.source??[0,1]
    result.source=[a+(b-a)*phase(r,start),a+(b-a)*phase(r,end)]
  }
  return result
}
// Overwrite just the overlap, leaving the original curve on either side.
// Each drag update uses the snapshot from pointer-down, never its last edit.
export function overwrite(list:Region[],before:Region|undefined,next?:Region):Region[]{
  const kept:Region[]=[]
  for(const r of list){
    if(r===before)continue
    if(!next||r.end<=next.start||r.start>=next.end){kept.push(r);continue}
    if(r.start<next.start-1e-6)kept.push(sliceRegion(r,r.start,next.start))
    if(r.end>next.end+1e-6)kept.push(sliceRegion(r,next.end,r.end))
  }
  if(next)kept.push(next)
  return kept.sort((a,b)=>a.start-b.start)
}
export function combine(a:Region,b:Region):Region{
  const keys=[...a.keys.slice(0,-1).map(k=>({...k,at:(keyTime(a,k)-a.start)/(b.end-a.start)})),
    ...b.keys.map(k=>({...k,at:(keyTime(b,k)-a.start)/(b.end-a.start)}))]
  keys[keys.length-1].at=1
  const result={...a,end:b.end,keys}
  if(a.mouse||b.mouse){
    result.mouse=joinedMouse(a,b)
    const seam=a.keys.at(-1)?.point??b.keys[0].point!
    result.keys=keys.map(k=>k.point?k:{...k,point:seam})
  }
  if(a.source&&b.source&&a.source[1]===b.source[0])result.source=[a.source[0],b.source[1]]
  return result
}
export function fitScore(score:Score|undefined,frames:Design[],previous:Design[]|undefined){
  if(!score)return
  const {total}=schedule(frames)
  const prev=previous?schedule(previous).total:0
  const next:Score={}
  for(const lane of lanes){
    const list=score[lane]
    if(!list)continue
    const kept=list.filter(r=>r.start<total-1e-6).map(r=>r.end>total?sliceRegion(r,r.start,total):r)
    if(previous&&frames.length>previous.length&&total>prev){
      for(const r of regions(frames,undefined,lane))if(r.end>prev+1e-6&&kept.length<maxRegions)
        kept.push(r.start<prev?sliceRegion(r,prev,r.end):r)
    }
    next[lane]=kept
  }
  return next
}

// Piecewise-linear speed keys integrate exactly. A rate change never
// jumps the lens; a hole in the speed track plays at normal speed.
export function travel(list:Region[],start:number,end:number){
  let distance=end-start
  for(const r of list){
    if(r.start>=end)break
    if(r.end<=start)continue
    for(let i=1;i<r.keys.length;i++){
      const a=Math.max(start,keyTime(r,r.keys[i-1])),b=Math.min(end,keyTime(r,r.keys[i]))
      if(b>a)distance+=(b-a)*(((sample(r,a) as number)+(sample(r,b) as number))/2-1)
    }
  }
  return distance
}

export function activeControls(score:Score,t:number){
  const patch:Partial<Design>={}
  if(score.pointer){
    const r=atRegion(score.pointer,t)
    patch.pointer=r?sample(r,t) as Design['pointer']:'off'
    if(patch.pointer==='operate')patch.script=true
  }
  if(score.effect)patch.effect=atRegion(score.effect,t)?.effect??'off'
  if(score.cameraSpeed){
    const r=atRegion(score.cameraSpeed,t)
    patch.cameraSpeed=r?sample(r,t) as number:1
  }
  return patch
}
