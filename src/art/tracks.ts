import { validFraming, type Framing } from './framing'
import { MOVES, type Design } from './design'
import { EFFECTS, POINTERS, motionFrame, type Impulse } from './motion'

export const lanes=['move','cameraSpeed','effect','pointer'] as const
export type Lane=typeof lanes[number]
export type Cut={ [K in Lane]:{lane:K;at:number;value:NonNullable<Design[K]>;framing?:Framing} }[Lane]
export const maxCuts=32

// Clip positions are fractions of the shot. Resizing a shot preserves
// synchronization. The existing scene setting supplies the first clip.
export function validCuts(cuts:unknown):cuts is Cut[]{
  if(!Array.isArray(cuts)||cuts.length>maxCuts)return false
  const last=new Map<Lane,number>()
  return cuts.every(c=>{
    if(!c||!Number.isFinite(c.at)||c.at<=0||c.at>=1||c.at<=(last.get(c.lane)??0))return false
    if(c.framing!==undefined&&(c.lane!=='move'||!validFraming(c.framing)))return false
    last.set(c.lane,c.at)
    switch(c.lane){
      case 'move':return typeof c.value==='string'&&c.value!=='tour'&&Object.hasOwn(MOVES,c.value)
      case 'cameraSpeed':return Number.isFinite(c.value)&&c.value>=0&&c.value<=4
      case 'effect':return typeof c.value==='string'&&Object.hasOwn(EFFECTS,c.value)
      case 'pointer':return typeof c.value==='string'&&Object.hasOwn(POINTERS,c.value)
      default:return false
    }
  })
}

export function clips(d:Design,lane:Lane){
  const value=d[lane]??({move:'wander',effect:'dissolve',pointer:'ripple',cameraSpeed:1} as const)[lane]
  const starts=[{at:0,value},...(d.cuts??[]).filter(c=>c.lane===lane)]
  return starts.map(({at,value},i)=>({at,value,end:starts[i+1]?.at??1}))
}

export function clipAt(d:Design,lane:Lane,fraction:number){
  const list=clips(d,lane)
  return list.find(c=>fraction<c.end)??list[list.length-1]
}

export function editAt(d:Design,fraction:number,patch:Partial<Design>){
  if(!d.cuts?.length)return {...d,...patch}
  const next={...patch}
  const cuts=d.cuts.slice()
  for(const lane of lanes){
    if(next[lane]===undefined)continue
    const at=clipAt(d,lane,fraction).at
    if(!at)continue
    const i=cuts.findIndex(c=>c.lane===lane&&c.at===at)
    cuts[i]={...cuts[i],lane,at,value:next[lane]} as Cut
    delete next[lane]
  }
  return {...d,cuts,...next}
}

// Cache only one resolved design per distinct group of active clips.
// Rendering a frame must not rebuild the bitmap or reset an ongoing drag.
const resolved=new WeakMap<Design,Map<number,Design>>()
export function resolveClips(d:Design,fraction:number):Design{
  if(!d.cuts?.length)return d
  let count=0
  for(const c of d.cuts)if(c.at<=fraction)count++
  if(!count)return d
  let cache=resolved.get(d)
  if(!cache){cache=new Map();resolved.set(d,cache)}
  let result=cache.get(count)
  if(!result){
    result={...d}
    for(const c of d.cuts)if(c.at<=fraction)Object.assign(result,{[c.lane]:c.value})
    cache.set(count,result)
  }
  return result
}

// Integrate each previous rate over its own span so speed cuts never
// teleport the lens. Zero is a hold at the last reached position.
export function lensTravel(d:Design,fraction:number){
  let travel=0,from=0,rate=d.cameraSpeed??1
  for(const c of d.cuts??[]){
    if(c.lane!=='cameraSpeed'||c.at>fraction)continue
    travel+=(c.at-from)*rate
    from=c.at
    rate=c.value
  }
  return travel+(fraction-from)*rate
}

export function clipMotion(d:Design,time:number,fraction:number,interaction?:Impulse){
  const frame=motionFrame(d,time,interaction)
  if(d.cuts?.some(c=>c.lane==='effect')){
    const {at,end}=clipAt(d,'effect',fraction)
    frame.effect=d.effect??'dissolve'
    frame.phase=(fraction-at)/(end-at)
  }
  return frame
}

export function actionPhase(d:Design,t:number){
  const from=d.actionIn??0,to=d.actionOut??1
  // The renderer uses a normalized score, not a fixed 20-second timer.
  const progress=(t/20-from)/(to-from)
  if(progress<=0||d.autoAction===false)return 0
  if(progress>=1)return 20
  return 20*(progress*(d.actionRepeat??1)%1)
}
