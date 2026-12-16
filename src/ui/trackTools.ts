import { toast } from 'sonner'
import type { Design } from '../art/design'
import { lanes, type Lane } from '../art/tracks'
import { clamp, schedule, type Focus } from '../art/timeline'
import { atKey, atRegion, combine, keyTime, maxKeys, maxRegions, minTime, newRegion, overwrite, regions, sample, setKey, shiftKey, sliceRegion, trimRegion, type KeyValue, type Region, type Score } from '../art/score'

export type PreviewRange={start:number;end:number}
export const isLane=(key:Focus):key is Lane=>lanes.includes(key as Lane)
export const names={move:'运镜',cameraSpeed:'速度',effect:'特效',pointer:'互动'}
export type Tools=ReturnType<typeof trackTools>
export function trackTools(frames:Design[],score:Score|undefined,focus:Focus,time:number,
  write:(score:Score,group?:string)=>void,
  go:(lane:Lane,t:number,pose?:boolean)=>void,
  preview:(range:PreviewRange)=>void,loop?:PreviewRange){
  const {total,spans}=schedule(frames)
  const lane=isLane(focus)?focus:'move'
  const items=(key:Lane)=>regions(frames,score,key)
  const list=items(lane)
  const r=isLane(focus)?atRegion(list,time):undefined
  const i=r?list.indexOf(r):-1
  const k=r?atKey(r,time):-1
  const inside=r&&k>0&&k<r.keys.length-1
  const left=i>0?list[i-1]:undefined,right=list[i+1]
  const neighbor=r&&left&&Math.abs(left.end-r.start)<1e-6?left:
    r&&right&&Math.abs(right.start-r.end)<1e-6?right:undefined
  function commit(key:Lane,next:Region[],t:number,group?:string,pose=false){
    if(next.length>maxRegions||next.some(c=>c.keys.length>maxKeys)){
      toast.warning('片段或关键帧已满，请先删减或分割')
      return
    }
    write({...score,[key]:next},group&&key+':'+group)
    go(key,clamp(t,0,total-1e-6),pose&&key==='move')
  }
  function put(key:Lane,old:Region|undefined,next:Region,t:number,group?:string,pose=false){
    commit(key,overwrite(items(key),old,next),clamp(t,next.start,next.end-1e-6),group,pose)
  }
  function change(next:Region,t=time,group?:string,pose=false){
    if(r)put(lane,r,next,t,group&&r.start+':'+group,pose)
  }
  function trim(key:Lane,old:Region,mode:Parameters<typeof trimRegion>[1],value:number,duplicate=false,gesture=''){
    const next=trimRegion(old,mode,value,total)
    const at=mode==='start'?next.start:mode==='move'?(next.start+next.end)/2:next.end
    put(key,duplicate?undefined:old,next,at,'trim'+mode+gesture)
  }
  function add(t=time){
    const nextStart=list.find(c=>c.start>t)?.start??total
    const start=clamp(t,0,total-minTime)
    const end=Math.min(total,start+5,Math.max(start+minTime,nextStart))
    const next=newRegion(lane,start,end)
    put(lane,undefined,next,(start+end)/2)
  }
  function remove(){
    if(r)commit(lane,overwrite(list,r),time)
  }
  function split(){
    if(!r||r.end-r.start<2*minTime)return
    const t=time-r.start<minTime||r.end-time<minTime?(r.start+r.end)/2:time
    const next=list.slice()
    next.splice(i,1,sliceRegion(r,r.start,t),sliceRegion(r,t,r.end))
    commit(lane,next,t)
  }
  function merge(){
    if(!neighbor||!r)return
    const first=neighbor===left?i-1:i,next=list.slice()
    next.splice(first,2,combine(list[first],list[first+1]))
    commit(lane,next,time)
  }
  function editKey(value:KeyValue,group?:string,whole=false){
    if(!r)return
    if(!whole&&k<0&&r.keys.length>=maxKeys){toast.warning('单段最多 128 个关键帧');return}
    const next=whole?{...r,keys:r.keys.map(p=>({...p,value}))}:setKey(r,time,value)
    change(next,time,group,true)
  }
  function toggleKey(at=time){
    const c=atRegion(list,at)
    if(!c)return
    const n=atKey(c,at)
    if(n===0||n===c.keys.length-1){toast('拖动播放头到片段中间添加关键帧');return}
    const next=n<0?setKey(c,at):{...c,keys:c.keys.filter((_,j)=>j!==n)}
    if(next===c){toast.warning('单段最多 128 个关键帧');return}
    put(lane,c,next,at,undefined,n<0)
  }
  function keyAt(key:Lane,c:Region,n:number){
    go(key,Math.min(c.end-1e-6,keyTime(c,c.keys[n])),true)
  }
  function retimeKey(key:Lane,c:Region,n:number,t:number){
    const next=shiftKey(c,n,t)
    put(key,c,next,keyTime(next,next.keys[n]),'key'+c.start+'-'+n,true)
  }
  return {time,total,spans,lane,items,list,r,i,k,inside,neighbor,change,trim,add,remove,
    split,merge,editKey,toggleKey,keyAt,retimeKey,go,preview,loop}
}
