import { cameraPosition, flowing, cameraProgress, easing, progressAt, PALETTES, period, tripleSpacing, type Design, type Layout, type Palette } from './design'
import { regions, regionBefore, atRegion, travel, sample, type Score } from './score'
import { type FramingPoint, framingAt, interpolate, moveProgress, poseProgress } from './framing'
import { lensTravel, resolveClips } from './tracks'
import { tracking } from './story'
import { tripleFrame } from './triple'
import { type Plane } from './compose'

export type RGB = [number, number, number]
function rgb(hex: string): RGB {
  return [parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255]
}
function blend(a: string,b: string, t: number): RGB {
  const first=rgb(a), last=rgb(b)
  return first.map((v,i)=>v+(last[i]-v)*t) as RGB
}

export function colors(d: Design, seconds: number) {
  let a = d.palette, b = a, f = 0
  if(d.spectrum) {
    const sequence = [0,1,2,8,3,4,9,5,11].map(i => PALETTES[i])
    const index = sequence.findIndex(p => p.name === d.palette.name)
    const list: Palette[] = index < 0 ? [d.palette,...sequence] : [...sequence.slice(index),...sequence.slice(0,index)]
    const n = (seconds / period(d)) % 1 * list.length
    a = list[Math.floor(n)]
    b = list[(Math.floor(n)+1)%list.length]
    f = n % 1
    f = f*f*(3-2*f)
  }
  return { light:blend(a.light,b.light,f), base:blend(a.base,b.base,f), ink:blend(a.ink,b.ink,f) }
}

// The dial follows the image on screen. Undo the paper's rotation and
// foreshortening, then move the lens in the opposite direction.
export function slideVector(direction:number,tilt:number){
  const heading=direction*Math.PI/180,rotation=tilt*Math.PI/180
  const dx=-Math.cos(heading),dy=-Math.sin(heading)/.805
  return {x:dx*Math.cos(rotation)+dy*Math.sin(rotation),
          y:dy*Math.cos(rotation)-dx*Math.sin(rotation)}
}
function slideDistance(d:Design,time:number){
  const turn=cameraPosition(d,time)
  return 224*(Math.floor(turn)+progressAt(turn-Math.floor(turn),easing(d)))
}

// A single column of windows follows the direction dial. Project the window
// and its shadow onto the travel axis to leave a gap at every tilt.
function windowSlide(d:Design,time:number,direction:number){
  const v=slideVector(direction,d.angle)
  const length=Math.hypot(v.x,v.y)
  const x=v.x/length,y=v.y/length
  // Older artwork has no spacing setting and used the smallest gap.
  const pitch=204*Math.abs(x)+112*Math.abs(y)+(d.windowGap??tripleSpacing.min)
  // Keep the acting window central during the hold. Change copies only
  // at the start of a new action, when the icons are idle.
  const position=cameraPosition(d,time)
  const phase=progressAt(position-Math.floor(position),easing(d))
  const pass=Math.floor(phase+.5)
  const repeat={x:x*pitch,y:y*pitch,turn:Math.floor(position)+pass}
  const offset=phase-pass
  return {x:repeat.x*offset,y:repeat.y*offset,repeat}
}
// Rebase on the current frame before changing the path. This also lets a
// pre-direction artwork adopt the new controls without losing its crop.
export function switchPath(d:Design,time:number,slideReturn:boolean,live:Pick<Camera,'x'|'y'>,slideAngle=d.slideAngle??180):Partial<Design>{
  return {slideReturn,slideAngle,x:live.x,y:live.y,
    cameraOffset:-time/period(d)*(d.cameraSpeed??1)}
}
export function turnSlide(d:Design,seconds:number,slideAngle:number):Partial<Design>{
  if(!flowing(d))return {slideAngle}
  if(d.layout==='triple'){
    const old=windowSlide(d,seconds,d.slideAngle!),next=windowSlide(d,seconds,slideAngle)
    return {slideAngle,x:d.x+old.x-next.x,y:d.y+old.y-next.y}
  }
  const old=slideVector(d.slideAngle!,d.angle),next=slideVector(slideAngle,d.angle)
  const distance=slideDistance(d,seconds)
  return {slideAngle,x:d.x+(old.x-next.x)*distance,y:d.y+(old.y-next.y)*distance}
}

// An arbitrary heading need not hit a tile boundary exactly. A recorded
// loop retraces the selected axis, starting at the live viewing position.
export function movieCamera(d:Design,time:number):Partial<Design>{
  if(!flowing(d)||d.layout==='triple')return {}
  const v=slideVector(d.slideAngle!,d.angle)
  const distance=slideDistance(d,time)
  return {slideReturn:true,cameraOffset:0,x:d.x+v.x*distance,y:d.y+v.y*distance}
}

export type Camera = ReturnType<typeof tracking> & {repeat?:{x:number;y:number;turn:number}}

export function camera(d: Design, plane: Plane, time: number, aspect: number):Camera {
  if(d.move==='track')return tracking(d,time,aspect,plane.span)
  if(d.layout==='triple'&&flowing(d)){
    const {cos,sin,squash,half}=tripleFrame(d.angle,aspect)
    const {x,y,repeat}=windowSlide(d,time,d.slideAngle!)
    return {x:d.x+x,y:d.y+y,repeat,span:2*half*100/d.size,cos,sin,squash,tilt:0}
  }
  const u = cameraProgress(d,time)
  const phase = plane.stops?u:progressAt(u,easing(d))
  const a = phase * 2 * Math.PI
  let angle = d.angle, scale = 1
  let x = d.x, y = d.y
  const r = plane.travel
  const fit=(layout:string)=>{
    if(layout==='triple')return Math.max(1,aspect*.56)
    if(layout==='plain')return Math.max(.82,aspect*.55)
    if(['hello','time','write','focus','patterns'].includes(layout))return Math.max(1,aspect*.54)
    if(layout==='desktop'||layout==='control'||layout==='paint')return Math.max(1,aspect*.54,1.25-aspect*.2)
    return Math.max(.6,Math.min(1.25,Math.sqrt(aspect/1.77778)))
  }
  let view = plane.span*fit(d.layout)
  if (plane.stops) {
    const stops=plane.stops
    const index=Math.floor(phase*stops.length)
    const current=stops[index], next=stops[(index+1)%stops.length]
    const p=phase*stops.length-index
    const t=progressAt(p,easing(d))
    const end=next.x+(index===stops.length-1?plane.map.width:0)
    x+=current.x+(end-current.x)*t
    y+=5*Math.sin(2*Math.PI*t)
    angle*=(index%2===1?-1:1)*Math.cos(t*Math.PI)
    view=current.span*fit(current.layout)*(1-t)+next.span*fit(next.layout)*t
    scale=1-.15*Math.sin(t*Math.PI)**2
  } else if (d.move === 'wander') {
    x += 9 * r * Math.sin(a)
    y += 4.5 * r * Math.sin(2*a)
    angle += r * 2.4 * Math.sin(a)
    scale = 1 + .04 * Math.sin(a)
  } else if (d.move === 'slide') {
    if(d.slideAngle===undefined){
      // Older artworks keep their original one-tile horizontal orbit.
      x += plane.single?plane.span*.2*Math.sin(a):plane.map.width*phase
      y += 4*r*Math.sin(a)
    }else{
      const vector=slideVector(d.slideAngle,d.angle)
      const distance=flowing(d)?slideDistance(d,time):Math.sin(a)*(plane.single?plane.span*.16:224/(2*Math.PI))
      x+=vector.x*distance
      y+=vector.y*distance
      if(!plane.single){
        x%=plane.map.width
        y%=plane.map.height
      }
    }
  } else {
    scale = 1 + .125*Math.sin(a)
    angle += 3.5*Math.sin(a)
    x += 2 * Math.sin(a*2)
  }
  // Retain the original head-on framing of older, untilted triple presets.
  if(d.layout==='triple'&&d.angle!==0&&!plane.stops){
    const {cos,sin,squash,half}=tripleFrame(angle,aspect)
    return {x,y,span:2*half*100/(scale*d.size),cos,sin,squash,tilt:0}
  }
  // Keep a favourite readable on phone crops as well as wide displays.
  const span = view / (scale * d.size / 100)
  const rad = angle*Math.PI/180
  return { span, cos:Math.cos(rad), sin:Math.sin(rad), x,y, squash:d.layout==='triple'?1:.805, tilt:d.layout==='triple'?0:.135 }
}

// Scene-following pans use the action clock. A closed orbit keeps the
// continuous lens clock through speed changes and split timeline clips.
function cameraAtTravel(d:Design,plane:Plane,ratio:number,initial:number,travel:number){
  return d.move==='track'&&d.layout!=='triple'
    ?tracking(d,0,ratio,plane.span,.5-initial/2+travel)
    :camera({...d,cameraSpeed:1},plane,(initial/2+travel)*period(d),ratio)
}

export function clipCamera(base:Design,plane:Plane,seconds:number,ratio:number,fraction:number):Camera{
  const d=resolveClips(base,fraction)
  const rates=base.cuts?.some(c=>c.lane==='cameraSpeed')
  const edited=base.framing||base.cuts?.some(c=>c.framing)
  if(!rates&&!edited)return camera(d,plane,seconds,ratio)
  const speed=base.cameraSpeed??1
  let travel=lensTravel(base,fraction)
  let offset
  if(edited){
    const {clip,start,end,data}=framingAt(base,fraction)
    const [a,b]=data.source??[clip.at,clip.end]
    const u=moveProgress(base,start,end,fraction)
    // Preserve the source path when a trimmed move is split across speed cuts.
    const first=lensTravel(base,a)
    travel=first+(lensTravel(base,b)-first)*u
    offset=interpolate(data.from,data.to,poseProgress(base,a,b,u))
    const source=a+(b-a)*u
    seconds=(.5+Math.min(source,.99999999))*period(d)
  }
  const lens=rates?cameraAtTravel(d,plane,ratio,speed,travel):camera(d,plane,seconds,ratio)
  return offset?{...lens,x:lens.x+offset.x,y:lens.y+offset.y,span:lens.span*100/offset.zoom}:lens
}

export function pointOnPlane(cam: Camera, dx: number, dy: number) {
  const perspective = cam.span/(1 + dy*cam.tilt)
  const px = dx * perspective, py = dy * perspective / cam.squash
  return { x:px*cam.cos + py*cam.sin, y:py*cam.cos - px*cam.sin }
}

// Match the shader's choice of copy for both live hits and recorded paths.
export function panelPoint(cam:Camera,dx:number,dy:number){
  const p=pointOnPlane(cam,dx,dy)
  const x=p.x+cam.x,y=p.y+cam.y,r=cam.repeat
  const n=r?Math.round((x*r.x+y*r.y)/(r.x*r.x+r.y*r.y)):0
  const ox=r?n*r.x:0,oy=r?n*r.y:0
  return {x:x-ox,y:y-oy,ox,oy,panel:r?r.turn+n:undefined}
}

// Keep a held button on the same window as it crosses the loop boundary.
export function activePanel(cam:Camera,panel?:number):Camera{
  const r=cam.repeat
  if(!r||panel===undefined||panel===r.turn)return cam
  const n=panel-r.turn
  return {...cam,x:cam.x-n*r.x,y:cam.y-n*r.y}
}

// These are workspace units, kept out of Design, undo history and exports.
export type TopView = {zoom:number;panX:number;panY:number;guide?:boolean}
export const homeView:TopView={zoom:1,panX:0,panY:0}
export function zoomView(view:TopView,zoom:number,x=0,y=0):TopView {
  const clamped=Math.max(.5,Math.min(4,zoom))
  if(clamped===view.zoom)return view
  // Keep the point below the fingers stationary on a trackpad pinch.
  const shift=1-view.zoom/clamped
  return {...view,zoom:clamped,panX:view.panX+x*shift,panY:view.panY+y*shift}
}
// Single panels open with the complete composition visible. Repeating
// arrangements use the entire workspace and may extend beyond its edges.
export const boardSize:Partial<Record<Layout,[number,number]>>={
  triple:[208,118],hello:[214,138], time:[216,136], paint:[224,160], control:[206,158],
  desktop:[224,168], write:[224,168], patterns:[180,128],
}
export function boardDimensions(layout:Layout,span:number):[number,number] {
  return boardSize[layout]??(layout==='focus'?[span*1.04,span*.64]:[span*1.36,span*.93])
}
export function topCamera(layout:Layout,plane:Plane,frame:Camera,ratio:number,view:TopView,outputRatio:number):Camera {
  const [width,height]=boardDimensions(layout,plane.span)
  const free=layout==='plain'||layout==='scatter'||layout==='grid'
  let span=Math.max(width,ratio*height)
  if(view.guide){
    // Fit the entire real crop, including tall phone wallpapers, without
    // changing the wallpaper's own camera or the user's temporary pan.
    const x=free?0:frame.x-plane.map.width*Math.round(frame.x/plane.map.width)
    const y=free?0:frame.y-plane.map.height*Math.round(frame.y/plane.map.height)
    for(const dx of [-.5,.5])for(const dy of [-.5,.5]){
      const p=pointOnPlane(frame,dx,dy/outputRatio)
      span=Math.max(span,2.12*Math.abs(p.x+x),2.12*Math.abs(p.y+y)*ratio)
    }
  }
  return {
    span:span/view.zoom,cos:1,sin:0,squash:1,tilt:0,
    x:(free?frame.x:0)+view.panX, y:(free?frame.y:0)+view.panY,
  }
}

// Project the four corners of the tilted output back onto the flat sheet.
// The result uses coordinates in [0,1] relative to the editing canvas.
export function frameCorners(frame:Camera,ratio:number,top:Camera,workspaceRatio:number){
  const half=.5/ratio
  return [[-.5,-half],[.5,-half],[.5,half],[-.5,half]].map(([dx,dy])=>{
    const pt=pointOnPlane(frame,dx,dy)
    return [.5+(pt.x+frame.x-top.x)/top.span,.5+(pt.y+frame.y-top.y)*workspaceRatio/top.span]
  })
}

// A shot supplies the artwork and its native framing. All animation clocks
// below are project clocks, so a scene cut never restarts a pan or zoom.
export function scoreCamera(frames:Design[],score:Score,t:number,d:Design,plane:Plane,ratio:number):Camera{
  const moves=regions(frames,score,'move')
  const r=regionBefore(moves,t)??moves[0]
  if(!r)return camera({...d,cameraSpeed:0},plane,0,ratio)
  const time=Math.min(r.end,Math.max(r.start,t))
  const speed=regions(frames,score,'cameraSpeed')
  const [a,b]=r.source??[0,1]
  const rate=(b-a)/(r.end-r.start)
  // Reconstruct the original clock across a split, including speed ramps
  // which began in the portion to the left of this region.
  const origin=rate?r.start-a/rate:r.start
  const first=atRegion(speed,Math.max(0,origin))
  const initial=first?sample(first,Math.max(0,origin)) as number:1
  const delta=rate?rate*(travel(speed,Math.max(0,origin),time)-Math.min(origin,0)*initial):a*initial
  const fixed=r.move==='fixed'
  const view={...d,move:r.move==='fixed'||!r.move?'wander' as const:r.move,slideAngle:r.angle,slideReturn:r.returning,
    cameraSpeed:fixed?0:1,ease:r.ease,cameraOffset:fixed?0:d.cameraOffset}
  const base=fixed?camera(view,plane,0,ratio):cameraAtTravel(view,plane,ratio,initial,delta)
  const point=sample(r,time) as FramingPoint
  return {...base,x:base.x+point.x,y:base.y+point.y,span:base.span*(100/point.zoom)}
}
