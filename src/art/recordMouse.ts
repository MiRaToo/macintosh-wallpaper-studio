import type { CursorPoint, MouseCue } from './mouse'
import { maxKeys, minTime, sample, type Region } from './score'
import { clamp } from './timeline'

type Mark=CursorPoint & {time:number;pinned:boolean}

// Simplify by error at the recorded TIME, not just distance to a line.
// A pause and a change of speed on a straight line should both survive.
function simplify(points:Mark[]){
  const keep=points.flatMap((p,i)=>p.pinned?[i]:[])
  function gap(left:number,right:number){
    const a=points[left],b=points[right]
    let error=.22,index=-1
    for(let i=left+1;i<right;i++){
      const p=points[i],f=(p.time-a.time)/(b.time-a.time)
      const distance=Math.hypot(p.x-a.x-(b.x-a.x)*f,p.y-a.y-(b.y-a.y)*f)
      if(distance>error){error=distance;index=i}
    }
    return {error,index,left,right}
  }
  const gaps=keep.slice(1).map((j,i)=>gap(keep[i],j))
  while(keep.length<maxKeys){
    let best=-1,error=0
    for(const [i,g] of gaps.entries())if(g.index>=0&&g.error>error){best=i;error=g.error}
    if(best<0)break
    const {index,left,right}=gaps[best]
    gaps.splice(best,1,gap(left,index),gap(index,right))
    keep.push(index)
  }
  return keep.sort((a,b)=>a-b).map(i=>points[i])
}

// A take is local to the preview canvas. Only the resulting paths and
// button timings enter the document, and only after the user accepts.
export class MouseTake {
  private points:Mark[]=[]
  private events:MouseCue[]=[]
  private pressed?:Mark
  private moved=false
  readonly start:number
  readonly duration:number
  readonly mode:ReturnType<typeof sample>
  constructor(private region:Region,at:number){
    this.start=clamp(at,region.start,region.end-minTime)
    this.duration=region.end-this.start
    this.mode=sample(region,this.start)
  }
  get full(){return this.events.length>=(maxKeys-2)/2}
  add(seconds:number,point:CursorPoint,type:'move'|'down'|'up'){
    if(this.full||!Number.isFinite(seconds)||!Number.isFinite(point.x)||!Number.isFinite(point.y))return
    const prev=this.points.at(-1)
    const time=clamp(seconds,prev?.time??0,this.duration)
    const x=clamp(point.x,0,100),y=clamp(point.y,0,100)
    const next={x,y,time,pinned:!prev||type!=='move'}
    if(prev&&time-prev.time>.08)this.points.push({...prev,time:time-1/60,pinned:false})
    // Coalesce high frequency trackpads, keeping the button edges exact.
    if(prev&&time-prev.time<1e-6){
      if(type==='move'&&prev.pinned)return
      this.points.pop()
    }else if(prev&&time-prev.time<1/90&&!prev.pinned&&type==='move'&&
      time-this.points[this.points.length-2].time<1/60)this.points.pop()
    this.points.push(next)
    if(type==='down'&&!this.pressed){this.pressed=next;this.moved=false}
    if(this.pressed&&Math.hypot(this.pressed.x-x,this.pressed.y-y)>.85)this.moved=true
    if(type==='up')this.release(time)
  }
  private release(time:number){
    if(!this.pressed)return
    const at=this.pressed.time
    this.pressed=undefined
    const previous=this.events.at(-1)
    if(at>=this.duration-1e-6||previous&&at<=previous.at+1e-6)return
    this.events.push((this.moved||time-at>.32)&&time>at+1e-6?{type:'drag',at,end:time}:{type:'click',at})
  }
  finish(seconds:number):Region|undefined{
    const first=this.points[0],last=this.points.at(-1)
    if(!first||!last)return
    const length=clamp(Math.max(seconds,last.time),Math.min(minTime,this.duration),this.duration)
    this.release(length)
    if(last.time<length-1e-6)this.points.push({...last,time:length,pinned:true})
    else{last.time=length;last.pinned=true}
    first.time=0
    const keys=simplify(this.points).map(({x,y,time})=>({at:time/length,point:{x,y},value:this.mode}))
    const events=this.events.filter(c=>c.at<length-1e-6).map(c=>{
      const at=c.at/length
      return c.type==='drag'?{...c,at,end:c.end/length}:{...c,at}
    })
    return {start:this.start,end:Math.min(this.region.end,this.start+length),keys,ease:0,
      mouse:{...this.region.mouse,hidden:false,events}}
  }
}
