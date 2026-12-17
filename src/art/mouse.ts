import type { Impulse } from './motion'
import { progressAt } from './design'
import { clamp } from './timeline'
import type { Region } from './score'

// Coordinates are percentages of the visible picture, not the surrounding
// stage. Positions and button cues share the clip clock but are independent.
export type CursorPoint={x:number;y:number}
export type MouseCue={at:number;type:'click'}|{at:number;type:'double';interval?:number}|{at:number;type:'drag';end:number}
export type MousePath={events:MouseCue[];hidden?:boolean;size?:number;feedback?:boolean;trail?:boolean;strength?:number}
export const maxCues=128
export const cueLabels={click:'单击',double:'双击',drag:'拖动'}
const span=(r:Region)=>r.end-r.start
export const cueTime=(r:Region,c:MouseCue,up=false)=>r.start+span(r)*(c.type==='drag'&&up?c.end:c.at)
export const activePath=(r?:Region)=>!!r?.mouse&&!r.mouse.hidden
const fraction=(r:Region,t:number)=>clamp((t-r.start)/span(r),0,1)
const percent=(n:number)=>Number.isFinite(n)&&n>=0&&n<=100

export function validMouse(r:Region){
  if(!Array.isArray(r.keys))return false
  const m=r.mouse
  if(m===undefined)return r.keys.every(k=>k?.point===undefined)
  if(!m||typeof m!=='object'||Array.isArray(m)||!Array.isArray(m.events)||m.events.length>maxCues||
    m.size!==undefined&&(!Number.isFinite(m.size)||m.size<50||m.size>250)||
    m.hidden!==undefined&&typeof m.hidden!=='boolean'||
    m.strength!==undefined&&(!Number.isFinite(m.strength)||m.strength<0||m.strength>200)||
    m.trail!==undefined&&typeof m.trail!=='boolean'||
    m.feedback!==undefined&&typeof m.feedback!=='boolean')return false
  return r.keys.every(k=>k?.point&&percent(k.point.x)&&percent(k.point.y))&&m.events.every((c,i,list)=>{
    if(!c||!Number.isFinite(c.at)||c.at<0||c.at>=1)return false
    if('interval' in c&&(c.type!=='double'||!Number.isFinite(c.interval)||c.interval!<=0||c.interval!>1))return false
    const prev=list[i-1]
    if(prev&&(c.at<=prev.at||prev.type==='drag'&&c.at<prev.end-1e-9))return false
    return c.type==='drag'?Number.isFinite(c.end)&&c.end>c.at&&c.end<=1:
      (c.type==='click'||c.type==='double')&&!('end' in c)
  })
}

export function enablePath(r:Region):Region{
  if(r.mouse)return r.mouse.hidden?{...r,mouse:{...r.mouse,hidden:false}}:r
  return {...r,mouse:{events:[]},keys:r.keys.map(k=>({...k,point:{x:25+50*k.at,y:50}}))}
}

export function cursorPoint(r:Region,t:number):CursorPoint{
  const u=fraction(r,t)
  if(!r.mouse)return {x:25+50*u,y:50}
  const i=r.keys.findIndex(k=>k.at>=u)
  if(i<=0)return r.keys[i===0?0:r.keys.length-1].point!
  const a=r.keys[i-1],b=r.keys[i],start=a.point!,end=b.point!
  const p=(u-a.at)/(b.at-a.at)
  const [lo,hi]=a.curve??[0,1],ease=r.ease??0
  const from=progressAt(lo,ease),to=progressAt(hi,ease)
  const v=to-from<1e-9?p:(progressAt(lo+(hi-lo)*p,ease)-from)/(to-from)
  return {x:start.x+(end.x-start.x)*v,y:start.y+(end.y-start.y)*v}
}

export function withEvents(r:Region,events:MouseCue[]):Region{
  const path=r.mouse?r:enablePath(r)
  return {...path,mouse:{...path.mouse,events}}
}
export function cueAt(r:Region,t:number){
  const list=r.mouse?.events??[]
  const down=list.findIndex(c=>Math.abs(cueTime(r,c)-t)<1e-5)
  return down>=0?down:list.findIndex(c=>c.type==='drag'&&Math.abs(cueTime(r,c,true)-t)<1e-5)
}

// Dragging a starting edge keeps the release fixed. Both markers stay inside
// their own gap, even when the clip has been stretched down to a few frames.
export function cueBounds(r:Region,i:number,up=false){
  const list=r.mouse!.events,c=list[i]
  const prev=list[i-1],next=list[i+1]
  const end=c.type==='drag'&&!up?cueTime(r,c,true):next?cueTime(r,next):r.end
  const start=c.type==='drag'&&up?cueTime(r,c):prev?cueTime(r,prev,true):r.start
  const pad=Math.min(.01,(end-start)/3)
  return {min:start+(prev||up?pad:0),max:end-(next||!up?pad:0)}
}
export function retimeCue(r:Region,i:number,t:number,up=false){
  const {min,max}=cueBounds(r,i,up)
  const at=fraction(r,clamp(t,min,max))
  const events=r.mouse!.events.map((c,j)=>j!==i?c:c.type==='drag'&&up?{...c,end:at}:{...c,at})
  return withEvents(r,events)
}

export function slideCue(r:Region,i:number,t:number){
  const list=r.mouse!.events,c=list[i]
  if(c.type!=='drag')return retimeCue(r,i,t)
  const duration=cueTime(r,c,true)-cueTime(r,c)
  const min=cueBounds(r,i).min,max=cueBounds(r,i,true).max-duration
  if(max<min)return r
  const start=clamp(t,min,max)
  return withEvents(r,list.map((entry,j)=>j===i?{...c,at:fraction(r,start),end:fraction(r,start+duration)}:entry))
}

// A press exactly at the exclusive out point would never be painted.
export const pressTime=(r:Region,t:number)=>t>=r.end-1e-5?r.end-Math.min(.15,span(r)*.2):Math.max(r.start,t)
export function addCue(r:Region,t:number,type:MouseCue['type']):Region|undefined{
  const list=r.mouse?.events??[]
  const length=span(r)
  const at=fraction(r,pressTime(r,t))
  const same=list.findIndex(c=>Math.abs(c.at-at)*length<1e-5)
  if(same<0&&list.length>=maxCues)return
  const others=list.filter((_,i)=>i!==same)
  if(others.some(c=>c.type==='drag'&&c.at<at&&c.end>at))return
  const limit=others.find(c=>c.at>at)?.at??1
  const next=r.keys.find(k=>k.at>at+1e-6)?.at
  const end=Math.min(limit,next??(at+1/length))
  if(type==='drag'&&end-at<1e-8)return
  const cue:MouseCue=type==='drag'?{at,type,end}:{at,type}
  return withEvents(enablePath(r),[...others,cue].sort((a,b)=>a.at-b.at))
}

export function sliceMouse(r:Region,start:number,end:number):MousePath{
  const events:MouseCue[]=[]
  const local=(t:number)=>clamp((t-start)/(end-start),0,1)
  const inside=(t:number)=>t>=start-1e-9&&t<end-1e-9
  for(const [i,c] of r.mouse!.events.entries()){
    const a=cueTime(r,c)
    if(c.type==='drag'){
      const b=cueTime(r,c,true)
      if(a<end-1e-9&&b>start+1e-9)events.push({at:local(a),type:'drag',end:local(b)})
    }else if(c.type==='double'){
      const interval=doubleGap(r,i),b=a+interval
      if(inside(a)&&inside(b))events.push({at:local(a),type:'double',interval})
      else if(inside(a)||inside(b))events.push({at:local(inside(a)?a:b),type:'click'})
    }else if(inside(a))events.push({at:local(a),type:c.type})
  }
  return {...r.mouse,events}
}
export function joinedMouse(a:Region,b:Region):MousePath{
  const events:MouseCue[]=[]
  const local=(t:number)=>clamp((t-a.start)/(b.end-a.start),0,1)
  for(const r of [a,b])for(const c of r.mouse?.events??[]){
    const at=local(cueTime(r,c)),prev=events.at(-1)
    if(c.type==='drag'){
      const end=local(cueTime(r,c,true))
      if(prev?.type==='drag'&&Math.abs(prev.end-at)<1e-9)prev.end=end
      else events.push({at,type:'drag',end})
    }else events.push({...c,at})
  }
  return {...(a.mouse??b.mouse),events}
}

// All button states are sampled by time. No timers or DOM click dispatch,
// so jumping backwards, exporting out of order and looping are reproducible.
export function maxInterval(r:Region,i:number){
  const list=r.mouse!.events
  const room=((list[i+1]?.at??1)-list[i].at)*span(r)
  return Math.min(1,room<.02?room/2:room-.01)
}
export function doubleGap(r:Region,i:number){
  const cue=r.mouse!.events[i]
  const gap=cue.type==='double'?cue.interval:undefined
  return Math.min(gap??.18,maxInterval(r,i))
}
export function setIntervalTime(r:Region,i:number,seconds:number){
  const max=maxInterval(r,i)
  const interval=clamp(seconds,Math.min(max,.01),max)
  return withEvents(r,r.mouse!.events.map((c,j)=>j===i&&c.type==='double'?{...c,interval}:c))
}
export function cursorFrame(r:Region|undefined,t:number){
  if(!r||!activePath(r)||t<r.start||t>=r.end)return
  const path=r.mouse!,list=path.events
  const pos=cursorPoint(r,t)
  const i=list.findLastIndex(c=>cueTime(r,c)<=t+1e-8)
  const cue=list[i]
  let down=false,age=Infinity,press=t
  if(cue){
    press=cueTime(r,cue)
    if(cue.type==='double'&&t>=press+doubleGap(r,i)-1e-8)press+=doubleGap(r,i)
    age=Math.max(0,t-press)
    const gap=cue.type==='double'?doubleGap(r,i):((list[i+1]?.at??1)-cue.at)*span(r)
    down=cue.type==='drag'?t<cueTime(r,cue,true)-1e-8:age<Math.min(.095,gap*.55)
    if(cue.type==='drag'&&!down){press=cueTime(r,cue,true);age=Math.max(0,t-press)}
  }
  return {...pos,down,size:path.size??100,feedback:path.feedback!==false,age,
    hit:age<1.35?cursorPoint(r,press):undefined}
}
export type CursorFrame=NonNullable<ReturnType<typeof cursorFrame>>

// A short backwards sample gives a deterministic motion response. A click
// stays at its original position, with priority over the moving field.
export function pointerImpulse(r:Region|undefined,t:number,frame?:CursorFrame,live?:Impulse):Impulse|undefined{
  if(!r?.mouse||!frame)return live
  const strength=(r.mouse.strength??100)/100
  if(live)return {...live,power:live.power*strength}
  if(frame.hit&&(!r.mouse.trail||frame.age<.68)){
    return {x:frame.hit.x/100,y:frame.hit.y/100,age:frame.age/1.35,power:strength}
  }
  if(!r.mouse.trail)return
  const p=cursorPoint(r,t-.14)
  const power=Math.min(.85,Math.hypot(p.x-frame.x,p.y-frame.y)*.7)
  if(power<.001)return
  return {x:frame.x/100,y:frame.y/100,age:.065,power:power*strength}
}
