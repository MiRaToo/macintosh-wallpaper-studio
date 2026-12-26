import { Bitmap, type Point } from './bitmap'
import { clipCamera, panelPoint, pointOnPlane, scoreCamera, type Camera } from './camera'
import { hit, type Plane } from './compose'
import { aspect, shotLength, type Design } from './design'
import { cueTime, cursorPoint, activePath, doubleGap, type CursorFrame, type CursorPoint } from './mouse'
import { sceneSeconds } from './playlist'
import { keyTime, sample, type Region, type Score } from './score'
import { dragGesture, gesture, type Gesture } from './story'
import { schedule } from './timeline'
import { resolveClips } from './tracks'

// Live input, the path editor and offline playback share one coordinate
// system. Portrait paper has a backing margin that isn't part of the scene.
export function scenePoint(plane:Plane,cam:Camera,dx:number,dy:number){
  const {x,y,panel}=panelPoint(cam,dx,dy)
  const pixel=(n:number,w:number)=>Math.floor(plane.single?n+w/2:((n+w/2)%w+w)%w)
  const padding=plane.padding??0
  const point:Point=[pixel(x,plane.map.width),pixel(y,plane.map.height)-padding]
  const item=hit(plane,x,y)
  return {point,target:item&&{...item,top:item.top-padding},panel}
}

export function screenPoint(plane:Plane,cam:Camera,ratio:number,[px,py]:Point):CursorPoint{
  const x=px+.5-plane.map.width/2-cam.x,y=py+.5+(plane.padding??0)-plane.map.height/2-cam.y
  return projectScreen(cam,ratio,x,y)
}

function projectScreen(cam:Camera,ratio:number,x:number,y:number){
  const qx=x*cam.cos-y*cam.sin,qy=(x*cam.sin+y*cam.cos)*cam.squash
  const scale=100/(cam.span-cam.tilt*qy)
  return {x:50+qx*scale,y:50+qy*scale*ratio}
}

export function shotCamera(frames:Design[],score:Score|undefined,base:Design,start:number,t:number,plane:Plane,ratio:number){
  const local=t-start,fraction=local/shotLength(base)
  return score&&(score.move||score.cameraSpeed)
    ?scoreCamera(frames,score,t,resolveClips(base,fraction),plane,ratio)
    :clipCamera(base,plane,sceneSeconds(base,local),ratio,fraction)
}

type Press={r:Region;at:number;end?:number}
function presses(list:Region[],start:number,end:number){
  const actions:Press[]=[]
  for(const r of list){
    if(r.start>=end)break
    if(r.end<=start||!activePath(r))continue
    for(const [i,c] of r.mouse!.events.entries()){
      const first=cueTime(r,c)
      for(const at of c.type==='double'?[first,first+doubleGap(r,i)]:[first]){
        if(at<start||at>=end||sample(r,at)!=='operate')continue
        actions.push({r,at,end:c.type==='drag'?cueTime(r,c,true):undefined})
      }
    }
  }
  return actions
}

// Compile each scene's button presses once. Seeking back reconstructs the
// state from the shot boundary. Forward playback reuses completed strokes.
export class MouseReplay {
  private frames?:Design[]
  private score?:Score
  private index=-1
  private start=0
  private actions:Press[]=[]
  private plane?:Plane
  private classic=false
  private last=-1
  private next=0
  private completed?:Gesture
  private points=new Map<number,Point>()
  prepare(frames:Design[],score:Score,index:number){
    if(this.frames!==frames||this.score!==score||this.index!==index){
      const {start,end}=schedule(frames).spans[index]
      this.frames=frames
      this.score=score
      this.index=index
      this.start=start
      this.actions=presses(score.pointer!,start,end)
      this.plane=undefined
    }
    return this.actions.length>0
  }
  // A full-screen player can have a different aspect ratio than the editor.
  // Resolve a scene gesture on the authored paper, then project the cursor
  // through the viewer's lens. Otherwise a text selection starts on the
  // wrong letter, and a folder drop can miss entirely on a portrait screen.
  fit(frame:CursorFrame,plane:Plane,t:number,ratio:number,cam:Camera,classic:boolean){
    const frames=this.frames!,base=frames[this.index],original=aspect(base.ratio)
    if(Math.abs(original-ratio)<1e-6)return frame
    const project=(p:CursorPoint,time:number,dest:Camera)=>{
      const src=shotCamera(frames,this.score,base,this.start,time,plane,original)
      if(classic)src.tilt=dest.tilt=0
      const {x,y}=pointOnPlane(src,p.x/100-.5,(p.y/100-.5)/original)
      return projectScreen(dest,ratio,x+src.x-dest.x,y+src.y-dest.y)
    }
    const press=t-frame.age
    const hit=frame.hit&&press>=this.start?project(frame.hit,press,shotCamera(frames,this.score,base,this.start,press,plane,ratio)):undefined
    return {...frame,...project(frame,t,cam),hit}
  }
  sample(plane:Plane,t:number,classic=false){
    const frames=this.frames!,base=frames[this.index],ratio=aspect(base.ratio)
    if(this.plane!==plane||this.classic!==classic||t<this.last){
      this.plane=plane
      this.classic=classic
      this.next=0
      this.completed=undefined
      this.points.clear()
    }
    this.last=t
    let g=this.completed
    for(let i=this.next;i<this.actions.length;i++){
      const {r,at,end}=this.actions[i]
      if(at>t+1e-8)break
      const project=(time:number)=>{
        const cam=shotCamera(frames,this.score,base,this.start,time,plane,ratio)
        if(classic)cam.tilt=0
        const {x,y}=cursorPoint(r,time)
        return scenePoint(plane,cam,x/100-.5,(y/100-.5)/ratio)
      }
      const {point,target,panel}=project(at)
      // A partial stroke must not change the saved canvas for previous strokes.
      if(g?.ink){
        const ink=new Bitmap(g.ink.width,g.ink.height)
        ink.data.set(g.ink.data)
        g={...g,ink}
      }
      const active=gesture(base.layout,point,target,g?.panel===panel?g:undefined,{time:at,density:base.density,hold:Math.min(1,(r.end-r.start)*.2)})
      if(active){
        if(panel!==undefined)active.panel=panel
        g=active
        if(end!==undefined){
          const until=Math.min(t,end)
          if(g.ink){
            // Include corners exactly, even on very short, fast brush strokes.
            const n=Math.min(180,Math.ceil((end-at)*24))
            const times=r.keys.map(k=>keyTime(r,k)).filter(u=>u>at&&u<until)
            for(let j=1;j<n&&at+j*(end-at)/n<until;j++)times.push(at+j*(end-at)/n)
            for(const time of times.sort((a,b)=>a-b)){
              let p=this.points.get(time)
              if(!p){p=project(time).point;this.points.set(time,p)}
              dragGesture(g,p)
            }
          }
          dragGesture(g,project(until).point)
        }
        const gap=(this.actions[i+1]?.at??Infinity)-at
        g.down=end===undefined?t-at<Math.min(.095,gap*.55):t<end-1e-8
        if(g.triple&&!g.down)g.triple.up=end??at+Math.min(.095,gap*.55)
        if(g.down)break
      }
      this.completed=g
      this.next=i+1
      this.points.clear()
    }
    return g?.triple?{...g,triple:{...g.triple,time:t}}:g
  }
}
