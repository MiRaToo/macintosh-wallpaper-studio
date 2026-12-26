import type { Point } from './bitmap'
import { compose, type Placement } from './compose'
import { aspect, type Design, type Layout } from './design'
import { type CursorPoint, type MouseCue } from './mouse'
import { screenPoint, shotCamera } from './mouseScene'
import type { Region, Score } from './score'
import { clamp, schedule } from './timeline'
import { sizedText } from './typography'

export const basicPaths={click:'移到 B 后单击',double:'移到 B 后双击',drag:'从 A 拖到 B'}
export type PathTemplate=keyof typeof basicPaths|'scene'
export function sceneAction(layout:Layout){
  switch(layout){
    case 'triple':return '长按点赞，一键三连'
    case 'control':return '拖动音量滑块'
    case 'write':return '拖选首行文字'
    case 'paint':return '选画笔并画勾'
    case 'desktop':return '拖到废纸篓'
    case 'time':return '切换日期'
    default:return '选中可见图案'
  }
}
function center(p:Placement,padding=0):Point{
  return [p.left+Math.floor(p.w/2),p.top+Math.floor(p.h/2)-padding]
}
const visible=({x,y}:CursorPoint)=>x>=0&&x<=100&&y>=0&&y<=100

// Only replace the overlap with the current shot. Authored content in
// earlier and later presets stays in place even on a single long track.
export function templatePath(frames:Design[],score:Score|undefined,r:Region,time:number,kind:PathTemplate,now=new Date()):Region|undefined{
  const span=schedule(frames).spans.find(s=>s.start<=time&&time<s.end)!
  const base=span.frame
  const start=Math.max(r.start,span.start),end=Math.min(r.end,span.end)
  const atTime=(at:number)=>start+at*(end-start)
  const keys:Region['keys']=[]
  const events:MouseCue[]=[]
  const add=(at:number,point:CursorPoint,value='operate')=>keys.push({at,point,value})
  const result:Region={start,end,keys,ease:55,mouse:{...r.mouse,hidden:false,events}}
  if(kind!=='scene'){
    const a=r.keys[0].point??{x:23,y:67},b=r.keys.at(-1)!.point??{x:77,y:33}
    const mode=base.pointer==='operate'?'operate':'ripple'
    add(0,a,mode)
    if(kind==='drag'){
      add(.18,a,mode)
      events.push({type:'drag',at:.18,end:.7})
    }else events.push({type:kind,at:.75})
    add(.7,b,mode)
    add(1,b,mode)
    return result
  }
  const ratio=aspect(base.ratio)
  const plane=compose({...base,script:true},now,0,ratio)
  function project(at:number,p:Point){
    const cam=shotCamera(frames,score,base,span.start,atTime(at),plane,ratio)
    return screenPoint(plane,cam,ratio,p)
  }
  const put=(at:number,p:Point)=>add(at,project(at,p))
  const items=plane.placements??[]
  const padding=plane.padding??0
  switch(base.layout){
    case 'triple':{
      if(!items[0])return
      const [x,y]=center(items[0],padding)
      for(const f of [.27,.39,.51])put(f,[x+5,y+6])
      events.push({type:'drag',at:.27,end:.51})
      break
    }
    case 'control':{
      const from=base.volumeFrom===undefined?95:99-.51*base.volumeFrom
      const to=base.volumeTo===undefined?55:99-.51*base.volumeTo
      for(const f of [0,.25,.5,.75,1])put(.28+f*.4,[77,Math.round(from+(to-from)*f)])
      result.ease=0
      events.push({type:'drag',at:.28,end:.68})
      break
    }
    case 'write':{
      const text=sizedText(base.text,base.letterFace,'write',base.fontSize??13)
      if(!text?.lines[0]?.length)return
      const y=Math.min(79,149-text.height)+Math.floor(text.lines[0].length/2)
      put(.52,[58,y])
      put(.76,[Math.min(200,58+text.lines[0][0].length),y])
      events.push({type:'drag',at:.52,end:.76})
      break
    }
    case 'paint':
      put(.18,[27,73])
      put(.33,[71,76])
      put(.48,[97,101])
      put(.74,[153,49])
      events.push({type:'click',at:.18},{type:'drag',at:.33,end:.74})
      break
    case 'desktop':{
      const source=items[base.dragFrom??3],bin=items[4]
      if(!source||!bin)return
      const a=center(source,padding),b=center(bin,padding)
      put(.28,a)
      put(.48,[(a[0]+b[0])/2,(a[1]+b[1])/2-15])
      put(.7,b)
      events.push({type:'drag',at:.28,end:.7})
      break
    }
    case 'time':
      put(.42,[118,87])
      events.push({type:'click',at:.42})
      break
    default:{
      // Prefer a nearby, fully visible item, even with a panned camera.
      const points=items.map(p=>project(.54,center(p,padding))).filter(visible)
      const distance=(p:CursorPoint)=>Math.hypot(p.x-50,p.y-50)
      const target=points.sort((a,b)=>distance(a)-distance(b))[0]
      if(!target)return
      add(.54,target)
      events.push({type:'click',at:.54})
    }
  }
  if(!keys.every(k=>visible(k.point!)))return
  const a=keys[0].point!,b=keys.at(-1)!.point!
  keys.unshift({at:0,point:{x:clamp(a.x+(a.x<50?20:-20),5,95),y:clamp(a.y+12,5,95)},value:'operate'})
  add(1,{x:clamp(b.x+10,5,95),y:clamp(b.y+8,5,95)})
  return result
}
