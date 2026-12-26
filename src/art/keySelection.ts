import { cueTime, cursorPoint, doubleGap, enablePath, type MouseCue } from './mouse'
import { keyTime, minTime, overwrite, phase, removeKey, sliceRegion, validScore, type Key, type Region, type Score } from './score'
import { clamp } from './timeline'
import { lanes, type Lane } from './tracks'

// Marks are references into one immutable score revision. A drag (including
// one that crosses a cut) never looks up a key by its changing array index.
export type Mark=Key|MouseCue
export type Sheet=Record<Lane,Region[]>
type Part={
  lane:Lane;source:Region;keys:Key[];events:MouseCue[]
  start:number;end:number;whole:boolean
}
export type Selection={parts:Part[];start:number;end:number;count:number}
export type Batch={score:Score;marks:Set<Mark>;lane:Lane;time:number}
export type Result=Batch|{error:string}
const eps=1e-7
const near=(a:number,b:number)=>Math.abs(a-b)<eps
export const allMarks=(r:Region):Mark[]=>[...r.keys,...(r.mouse?.events??[])]
export function collect(sheet:Score,marks:Set<Mark>):Selection|undefined{
  if(!marks.size)return
  const parts:Part[]=[]
  let start=Infinity,end=-Infinity,count=0
  for(const lane of lanes)for(const source of sheet[lane]??[]){
    const keys=source.keys.filter(k=>marks.has(k))
    const events=source.mouse?.events.filter(c=>marks.has(c))??[]
    if(!keys.length&&!events.length)continue
    const whole=keys.length===source.keys.length&&events.length===(source.mouse?.events.length??0)
    const first=Math.min(keys.length?keyTime(source,keys[0]):Infinity,events.length?cueTime(source,events[0]):Infinity)
    let last=keys.length?keyTime(source,keys.at(-1)!):-Infinity
    const c=events.at(-1)
    if(c){
      // Keep presses inside the exclusive out point, including the second
      // press of a double click. A drag already has an explicit out point.
      const gap=c.type==='double'?doubleGap(source,source.mouse!.events.indexOf(c)):0
      const release=cueTime(source,c,true)+gap
      if(c.type==='drag')last=Math.max(last,release)
      else if(last<=release+eps)last=Math.min(source.end,release+.15)
    }
    parts.push({lane,source,keys,events,start:first,end:last,whole})
    start=Math.min(start,first)
    end=Math.max(end,last)
    count+=keys.length+events.length
  }
  if(count)return {parts,start,end,count}
}

function without(list:Region[],part:Part):Region[]{
  const {source,keys,events,whole}=part
  if(whole)return list.filter(r=>r!==source)
  // The two boundary samples are required by the renderer. Partial edits
  // retain them as anchors, while a full selection carries its clip with it.
  let r=source
  for(let i=source.keys.length-2;i>0;i--)if(keys.includes(source.keys[i]))r=removeKey(r,i)
  if(events.length)r={...r,mouse:{...r.mouse,events:r.mouse!.events.filter(c=>!events.includes(c))}}
  return list.map(old=>old===source?r:old)
}

function erase(sheet:Sheet,score:Score|undefined,selection:Selection){
  const next={...score}
  for(const part of selection.parts){
    const lane=part.lane
    next[lane]=without(next[lane]??sheet[lane],part)
  }
  return next
}
export function deleteSelection(sheet:Sheet,score:Score|undefined,selection:Selection):Result{
  const next=erase(sheet,score,selection)
  if(!selection.parts.some(p=>p.whole||p.events.length||p.keys.some(k=>k.at>0&&k.at<1)))
    return {error:'片段需要保留起点和终点。选整段可连同片段一起删除。'}
  return {score:next,marks:new Set(),lane:selection.parts[0].lane,time:selection.start}
}

// The same mapping is used for all four lanes. Only explicit "fit" scales
// intervals. No intermediate frame is rounded, including recorded gestures.
export function placeSelection(sheet:Sheet,score:Score|undefined,selection:Selection,total:number,
  time:number,mode:'move'|'paste',factor=1):Result{
  const {parts,start,end}=selection
  if(!Number.isFinite(time)||!Number.isFinite(factor)||factor<=0||time< -eps||time+(end-start)*factor>total+eps)
    return {error:'剩余时间不足。请前移播放头，或在「粘至预设」中选「适配时长」。'}
  const map=(t:number)=>clamp(time+(t-start)*factor,0,total)
  const next=mode==='move'?erase(sheet,score,selection):{...score}
  const conflict={error:'目标位置有重叠的按键动作，请移动选区或先移开冲突动作。'}
  // Two clips can share a boundary but the left out point and right in
  // point are distinct.
  let previous:Part|undefined
  for(const part of parts){
    const {source,lane,keys,events,whole}=part
    let list=next[lane]??sheet[lane]
    const a=map(part.start),b=map(part.end)
    const outPoint=keys.length===1&&keys[0].at===1&&!events.length
    const seam=previous?.lane===lane&&near(previous.end,part.start)&&
      previous.keys.at(-1)?.at===1&&keys[0]?.at===0
    previous=part
    if(seam){
      // Two different poses at the same project time need a real cut.
      list=list.flatMap(r=>r.start<a-eps&&a<r.end-eps?
        [sliceRegion(r,r.start,a),sliceRegion(r,a,r.end)]:[r])
    }
    const room=list.filter(r=>a>=r.start-eps&&b<=r.end+eps&&(!seam||r.start>=a-eps))
    const dest=outPoint?room[0]:room.at(-1)
    const local=dest&&near(dest.start,source.start)&&near(dest.end,source.end)&&mode==='move'
    const compatible=dest&&source.move===dest.move&&source.effect===dest.effect&&
      (source.ease??0)===(dest.ease??0)&&source.angle===dest.angle&&source.returning===dest.returning
    const simple=keys.length+events.length===1
    const merge=dest&&!whole&&(local||simple||!keys.length&&dest.mouse||
      compatible&&!events.length&&(!source.mouse||!!dest.mouse))
    let target:Region
    if(merge)target=source.mouse?enablePath(dest):dest
    else if(whole)target={...source,start:a,end:b}
    else {
      // An empty gap or a different effect needs a carrier for the copied
      // keys, with sampled boundaries but no unselected actions.
      const left=list.findLast(r=>r.end<=a+eps)?.end??0
      const right=list.find(r=>r.start>=a-eps)?.start??total
      const backwards=outPoint&&a>left+eps
      const lo=b>a+eps?a:backwards?Math.max(left,a-minTime):Math.max(left,Math.min(a,right-minTime))
      const hi=b>a+eps?b:backwards?a:Math.min(right,lo+minTime)
      if(hi-lo<eps)return {error:'此处没有足够的时间放置关键帧。'}
      if(part.end-part.start>eps){
        const slice=sliceRegion(source,part.start,part.end)
        target={...slice,start:lo,end:hi,keys:[slice.keys[0],slice.keys.at(-1)!]}
      }else{
        const k=keys[0]??source.keys.at(-1)!
        target={...source,start:lo,end:hi,keys:[{...k,at:0},{...k,at:1}]}
      }
      if(target.mouse)target.mouse={...target.mouse,events:[]}
    }
    const fraction=(t:number)=>near(t,target.start)?0:near(t,target.end)?1:phase(target,t)
    const placed=keys.map(k=>{
      const at=fraction(map(keyTime(source,k)))
      const key={...k,at}
      if(target.mouse&&!key.point){
        // A response-only key pasted onto an animated path keeps its pose.
        key.point=cursorPoint(target,keyTime(target,key))
      }
      return key
    })
    const cues=events.map(c=>{
      const at=fraction(map(cueTime(source,c)))
      const cue:MouseCue=c.type==='drag'?{...c,at,end:fraction(map(cueTime(source,c,true)))}:
        c.type==='double'&&(!whole||factor!==1)?{...c,at,interval:Math.min(1,doubleGap(source,source.mouse!.events.indexOf(c))*factor)}:{...c,at}
      return cue
    })
    if(whole)target.keys=placed
    else{
      const keep=target.keys.filter(k=>!placed.some(p=>near(keyTime(target,p),keyTime(target,k))))
      target={...target,keys:[...keep,...placed].sort((a,b)=>a.at-b.at)}
    }
    if(target.mouse){
      const keep=whole?[]:target.mouse.events.filter(c=>!cues.some(p=>near(cueTime(target,p),cueTime(target,c))))
      target={...target,mouse:{...target.mouse,events:[...keep,...cues].sort((a,b)=>a.at-b.at)}}
      if(target.mouse!.events.some((c,i,list)=>{
        const prev=list[i-1]
        return prev?.type==='drag'&&c.at<prev.end-1e-9
      }))return conflict
    }
    next[lane]=merge?list.map(r=>r===dest?target:r):overwrite(list,undefined,target)
  }
  if(!validScore(next,total))return {error:'无法放置整组选区。请检查片段边界、动作重叠或关键帧数量上限。'}
  // Later overwrites can slice a clip placed earlier and recreate every
  // key object. Rebind to the final score, with both sides of cuts intact.
  const marks=new Set<Mark>()
  for(const part of parts){
    const {lane,keys,events,source}=part
    const list=next[lane]!
    for(const k of keys){
      const at=map(keyTime(source,k))
      const inside=(r:Region)=>r.start<=at+eps&&at<=r.end+eps
      const r=k.at===1?list.find(inside):list.findLast(inside)
      const key=r?.keys.find(p=>near(keyTime(r,p),at))
      if(key)marks.add(key)
    }
    for(const c of events){
      const at=map(cueTime(source,c))
      const r=list.findLast(r=>r.start<=at+eps&&r.end>at)
      const cue=r?.mouse?.events.find(p=>p.type===c.type&&near(cueTime(r,p),at))
      if(cue)marks.add(cue)
    }
  }
  if(marks.size!==selection.count)return {error:'目标切点无法容纳所有标记。请调整位置后重试。'}
  return {score:next,marks,lane:parts[0].lane,time:map(start)}
}
