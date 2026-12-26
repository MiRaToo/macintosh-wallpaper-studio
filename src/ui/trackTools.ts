import { useState } from 'react'
import { allMarks, collect, type Selection } from '../art/keySelection'
import { toast } from 'sonner'
import type { Design } from '../art/design'
import { templatePath, type PathTemplate } from '../art/mouseTemplates'
import { addCue, cueAt, cueTime, enablePath, maxCues, pressTime, retimeCue, slideCue, withEvents, type CursorPoint, type MouseCue } from '../art/mouse'
import { lanes, type Lane } from '../art/tracks'
import { clamp, schedule, type Focus } from '../art/timeline'
import { atKey, atRegion, combine, keyTime, maxKeys, maxRegions, minTime, newRegion, overwrite, regions, removeKey, sample, setCursorPoint, setKey, shiftKey, sliceRegion, trimRegion, type KeyValue, type Region, type Score } from '../art/score'

export type MouseTab='path'|'events'|'reaction'
export type PreviewRange={start:number;end:number}
export const isLane=(key:Focus):key is Lane=>lanes.includes(key as Lane)
export const names={move:'运镜',cameraSpeed:'速度',effect:'特效',pointer:'互动'}
// Keep the inspector's per-lane memory. A complete clip copied in either
// surface can also be pasted from the other, even after changing presets.
export function useTrackClipboard(){
  const [packet,setPacket]=useState<Selection>()
  const [clips,setClips]=useState<Partial<Record<Lane,Region>>>({})
  function store(s:Selection){
    setPacket(s)
    const part=s.parts[0]
    if(s.parts.length===1&&part.whole)setClips(prev=>({...prev,[part.lane]:part.source}))
  }
  return {packet,clips,store}
}
export type Tools=ReturnType<typeof trackTools>
export function trackTools(frames:Design[],score:Score|undefined,focus:Focus,playhead:()=>number,playing:boolean,
  write:(score:Score,group?:string)=>void,
  go:(lane:Lane,t:number,pose?:boolean)=>void,
  preview:(range:PreviewRange)=>void,loop:PreviewRange|undefined,mouseTab:MouseTab,setMouseTab:(tab:MouseTab)=>void,
  clipboard:ReturnType<typeof useTrackClipboard>){
  const time=playhead()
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
    if(next.length>maxRegions||next.some(c=>c.keys.length>maxKeys||(c.mouse?.events.length??0)>maxCues)){
      toast.warning('片段、关键帧或鼠标动作已满，请先删减或分割')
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
  function copyClip(r:Region){
    clipboard.store(collect({[lane]:[r]},new Set(allMarks(r)))!)
  }
  function trim(key:Lane,old:Region,mode:Parameters<typeof trimRegion>[1],value:number,duplicate=false,gesture=''){
    const next=trimRegion(old,mode,value,total)
    const at=mode==='start'?next.start:mode==='move'?(next.start+next.end)/2:next.end
    put(key,duplicate?undefined:old,duplicate?structuredClone(next):next,at,'trim'+mode+gesture)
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
    if(lane==='pointer'&&n<0)setMouseTab('path')
    const next=n<0?setKey(lane==='pointer'?enablePath(c):c,at):removeKey(c,n)
    if(next===c){toast.warning('单段最多 128 个关键帧');return}
    put(lane,c,next,at,undefined,n<0)
  }
  function keyAt(key:Lane,c:Region,n:number){
    if(key==='pointer'&&mouseTab==='events')setMouseTab('path')
    go(key,Math.min(c.end-1e-6,keyTime(c,c.keys[n])),true)
  }
  function retimeKey(key:Lane,c:Region,n:number,t:number){
    const next=shiftKey(c,n,t)
    put(key,c,next,keyTime(next,next.keys[n]),'key'+c.start+'-'+n,true)
  }
  function useRecording(next:Region){
    setMouseTab('path')
    put('pointer',undefined,next,next.start)
  }
  function applyPath(kind:PathTemplate){
    if(!r||lane!=='pointer')return
    const next=templatePath(frames,score,r,time,kind)
    if(!next){
      toast('当前镜头内找不到操作目标。可调整取景，或在预览上手动布点。')
      return
    }
    setMouseTab('path')
    put('pointer',undefined,next,cueTime(next,next.mouse!.events[0]))
  }
  function holdPoint(at=playhead()){
    const c=atRegion(items('pointer'),at)
    if(!c?.mouse)return
    const previous=c.keys.findLast(k=>keyTime(c,k)<at-1e-5)
    if(!previous||atKey(c,at)>=0){toast('把播放头移到两帧之间，再按 H 让鼠标停到这里');return}
    const next=setCursorPoint(c,at,previous.point!)
    if(next===c){toast.warning('单段最多 128 个关键帧');return}
    setMouseTab('path')
    put('pointer',c,next,at)
  }
  function placePoint(point:CursorPoint,at=time,group?:string,click=false,independent=false){
    if(!r||lane!=='pointer')return
    const next=click?addCue(r,at,'click'):r
    if(!next){toast.warning('拖动期间无法添加单击，请先移动播放头',{id:'cue-conflict'});return}
    const stamp=click?pressTime(r,at):at
    const linked=!independent&&(atKey(r,stamp)>=0||!click&&cueAt(r,stamp)>=0)
    const positioned=setCursorPoint(next,stamp,point,linked)
    if(positioned===next){toast.warning('单段最多 128 个关键帧',{id:'key-limit'});return}
    change(positioned,stamp,group)
  }
  const cue=r&&lane==='pointer'?cueAt(r,time):-1
  function selectCue(c:Region,n:number,up=false){
    setMouseTab('events')
    go('pointer',Math.min(c.end-1e-6,cueTime(c,c.mouse!.events[n],up)))
  }
  function addMouseCue(type:MouseCue['type'],at=playhead()){
    const c=atRegion(items('pointer'),at)
    if(!c){toast('请先在互动轨道添加片段');return}
    const next=addCue(c,at,type)
    if(!next){toast.warning('这里已有拖动动作，或本段已满。请移动播放头再添加。');return}
    setMouseTab('events')
    const t=pressTime(c,at)
    if(t!==at)toast('出点属于下一段，已将动作放在 '+Number(t.toFixed(2))+' 秒')
    put('pointer',c,next,t)
  }
  function moveCue(c:Region,n:number,t:number,edge:'down'|'up'|'both',group?:string){
    const next=edge==='both'?slideCue(c,n,t):retimeCue(c,n,t,edge==='up')
    setMouseTab('events')
    put('pointer',c,next,cueTime(next,next.mouse!.events[n],edge==='up'),'cue'+c.start+'-'+n+edge+(group??''))
  }
  function removeCue(c=r,n=cue){
    if(!c?.mouse||n<0)return
    put('pointer',c,withEvents(c,c.mouse.events.filter((_,i)=>i!==n)),cueTime(c,c.mouse.events[n]))
  }
  return {time,playhead,playing,total,spans,lane,items,list,r,i,k,inside,neighbor,change,trim,add,remove,
    frames,score,write,clipboard,copyClip,useRecording,cue,mouseTab,setMouseTab,applyPath,holdPoint,placePoint,selectCue,addMouseCue,moveCue,removeCue,
    split,merge,editKey,toggleKey,keyAt,retimeKey,go,preview,loop}
}
