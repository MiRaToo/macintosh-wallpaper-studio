import { shotLength, type Design } from './design'
import { clips, type Lane } from './tracks'

export const transitions={pixel:'像素扫过',vertical:'纵向扫过',fade:'淡入淡出',cut:'直接切换'}
export type Transition=keyof typeof transitions
export type Focus='preset'|'action'|'transition'|Lane

export const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
export const roundTime=(t:number)=>Math.round(t*100)/100

// The editor counts from the first visible boundary. Saved projects count
// from the midpoint of the first shot, so their timestamps stay portable.
export function schedule(frames:Design[]){
  let total=0
  const spans=frames.map((frame,index)=>{
    const start=total,length=shotLength(frame)
    total+=length
    return {frame,index,start,length,end:total}
  })
  return {spans,total}
}
export function projectTime(frames:Design[],elapsed:number,speed:number){
  const total=frames.reduce((n,f)=>n+shotLength(f),0)
  const time=Math.round(((elapsed*speed+shotLength(frames[0])/2)%total)*1e9)/1e9
  return time>=total?0:time
}
export function atTime(frames:Design[],t:number){
  const {spans,total}=schedule(frames)
  const time=clamp(t,0,total-1e-6)
  const span=spans.find(s=>time<s.end)!
  return {index:span.index,fraction:(time-span.start)/span.length}
}
export function reorder(frames:Design[],from:number,to:number){
  const next=frames.slice()
  next.splice(to,0,...next.splice(from,1))
  return next
}
export function resize(frame:Design,seconds:number):Design{
  return {...frame,shot:clamp(roundTime(seconds),1,600)}
}

// Each join owns half its duration on either side of the edit. Adjacent
// transitions cannot overlap, even when a preset is trimmed or reordered.
export function join(frames:Design[],index:number){
  const a=frames[index],b=frames[(index+1)%frames.length]
  const max=Math.min(shotLength(a),shotLength(b))
  const kind=a.transition??'pixel'
  const duration=kind==='cut'?0:Math.min(max,a.transitionSeconds??Math.min(5,max/4))
  return {kind,duration,max}
}
export function atJoin(frames:Design[],index:number,local:number){
  const length=shotLength(frames[index])
  const incoming=local<length/2
  const left=incoming?(index+frames.length-1)%frames.length:index
  const {kind,duration}=join(frames,left)
  const distance=incoming?local:length-local
  if(!duration||distance>=duration/2)return
  const u=clamp(distance*2/duration,0,1)
  const smooth=u*u*(3-2*u)
  const sign=incoming?1:-1
  const ramp=kind==='fade'?undefined:{progress:clamp((u-.2)/.8,0,1),dx:kind==='vertical'?0:sign,dy:kind==='vertical'?sign:0}
  return {ramp,opacity:kind==='fade'?smooth:1,weight:.5*(1-smooth),other:incoming?left:(index+1)%frames.length}
}
export function trimBoundary(frame:Design,lane:Lane|'action',i:number,point:number):{frame:Design;at:number}{
  const gap=Math.min(.05,.1/shotLength(frame))
  if(lane==='action'){
    const from=frame.actionIn??0,to=frame.actionOut??1
    const at=i===0?clamp(point,0,Math.max(0,to-gap)):clamp(point,Math.min(1,from+gap),1)
    return {frame:i===0?{...frame,actionIn:at}:{...frame,actionOut:at},at}
  }
  const list=clips(frame,lane)
  const a=list[i-1].at,b=list[i].end
  const pad=Math.min(gap,(b-a)/3)
  const at=clamp(point,a+pad,b-pad)
  const cuts=frame.cuts!.map(c=>c.lane===lane&&c.at===list[i].at?{...c,at}:c).sort((a,b)=>a.at-b.at)
  return {frame:{...frame,cuts},at}
}
