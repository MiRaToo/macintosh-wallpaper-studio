import { Bitmap, sprite, type Point } from './bitmap'
import type { Placement } from './compose'

// Original 1-bit icons. Derive the idle contours from the filled shapes
// so a press never changes the position of the outside edge.
function shape(vertices:Point[]){
  const b=new Bitmap(31,31)
  for(let y=0;y<31;y++){
    const xs:number[]=[]
    for(let i=0;i<vertices.length;i++){
      const [x1,y1]=vertices[i],[x2,y2]=vertices[(i+1)%vertices.length]
      if((y1>y)!==(y2>y))xs.push(x1+(x2-x1)*(y-y1)/(y2-y1))
    }
    xs.sort((a,b)=>a-b)
    // Include half-cell ties on both sides to keep mirrored edges alike.
    for(let i=0;i<xs.length;i+=2)b.line(Math.ceil(xs[i]-.5),y,Math.floor(xs[i+1]+.5),y)
  }
  return b
}
function contour(b:Bitmap){
  const edge=new Bitmap(b.width,b.height)
  const offsets=[[2,0],[-2,0],[0,2],[0,-2],[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[-1,2],[1,-2],[-1,-2]]
  for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)
    if(b.data[b.index(x,y)]&&offsets.some(([dx,dy])=>!b.data[b.index(x+dx,y+dy)]))edge.dot(x,y)
  return edge
}
const thumb=shape([[9,12],[13,8],[16,0],[19,0],[21,2],[21,6],[19,11],[27,11],[29,13],
  [29,16],[26,26],[23,29],[14,29],[9,26]])
  .fill(0,12,8,16).fill(1,11,6,18)
const star=shape([[14,1],[16,1],[20,9],[29,11],[30,12],[30,13],[22,20],[24,28],
  [22,30],[15,26],[8,30],[6,28],[8,20],[0,13],[0,12],[1,11],[10,9]])
function coin(on:boolean){
  // Sample at pixel centres with a half-cell outer radius. All four
  // extremes end in the same short arc instead of a single raised dot.
  const b=new Bitmap(29,29)
  for(let y=0;y<29;y++)for(let x=0;x<29;x++){
    const r=Math.hypot(x-14,y-14)
    if(r<14.5&&(r>=12.25||on&&r<10.75))b.dot(x,y)
  }
  const f=on?'clear':'ink'
  return b.fill(8,8,8,2,f).fill(15,7,6,2,f).fill(13,9,3,13,f)
    .fill(8,12,13,2,f).fill(8,14,2,6,f).fill(19,14,2,6,f).fill(17,18,2,2,f)
}
export const buttons=[
  {id:'thumb-up',name:'点赞',idle:contour(thumb).glyph(),lit:thumb.glyph()},
  {id:'coin',name:'投币',idle:coin(false).glyph(),lit:coin(true).glyph()},
  {id:'favorite',name:'收藏',idle:contour(star).glyph(),lit:star.glyph()}
]
export const rowY=81
export const buttonX=(i:number,density:number)=>112+(i-1)*Math.round(50+density*.16)

// Reserve room for the rotated 200 × 108 window, its shadow and the orbit.
// Keeping the same crop when switching to a fixed shot avoids a zoom jump.
export function tripleFrame(angle:number,aspect:number){
  const rad=angle*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad),squash=.805
  const w=102*Math.abs(cos)+56*Math.abs(sin)
  const h=(102*Math.abs(sin)+56*Math.abs(cos))*squash
  const half=Math.max(w+26,(h+15)*aspect)
  return {cos,sin,squash,half,roomX:Math.min(32,half-w-8),roomY:Math.min(32,half/aspect-h-6)}
}

// A connected bowl on the two lowercase b's at the title bar's native size.
export const tripleTitle=sprite(`
##.......##..##..##
##.......##..##..##
##...........##....
######...##..##..##
#######..##..##..##
##...##..##..##..##
##...##..##..##..##
#######..##..##..##
######...##..##..##
`).map(row=>row+'..'+row)

// The six small labels stay legible even on players without Chinese fonts.
const dian=new Bitmap(15,15).fill(6,0,1,6).fill(7,2,7,1).rect(2,5,11,6)
  .line(2,12,0,14).line(5,12,6,14).line(9,12,10,14).line(12,12,14,14)
const zan=new Bitmap(15,15)
for(const x of [0,8])zan.line(x+1,0,x,2).fill(x+1,1,5,1).fill(x,3,7,1).fill(x+3,0,1,4)
  .line(x+2,4,x,6).path([[x+4,4],[x+4,5],[x+6,5]])
zan.path([[3,12],[3,7],[11,7],[11,12]]).path([[7,9],[7,11],[5,13],[1,14]]).line(8,12,13,14)
const tou=new Bitmap(15,15).fill(0,4,6,1).path([[3,0],[3,13],[2,14],[1,14]]).line(0,9,5,6)
  .path([[6,6],[8,4],[8,1],[12,1],[12,5],[14,5]]).path([[6,7],[13,7],[11,10],[8,13],[5,14]])
  .path([[7,8],[11,12],[14,14]])
const bi=new Bitmap(15,15).line(1,2,12,0).fill(7,1,1,14)
  .path([[2,12],[2,5],[12,5],[12,11],[11,12],[10,12]])
const shou=new Bitmap(15,15).path([[1,3],[1,10],[5,8]]).fill(5,0,1,15).line(10,0,7,6)
  .fill(9,4,6,1).path([[13,4],[11,9],[9,12],[6,14]]).path([[8,5],[10,10],[14,14]])
const cang=new Bitmap(15,15).fill(0,1,15,1).fill(4,0,1,3).fill(10,0,1,3)
  .path([[0,14],[2,11],[2,4],[14,4]]).dot(0,5).fill(0,8,3,1)
  .path([[9,6],[4,6],[4,12],[8,12]]).rect(4,8,5,3).dot(6,7).dot(6,11)
  .path([[10,3],[10,7],[11,11],[13,14],[14,12]]).dot(13,3).line(13,6,8,14)
export const labels=[[dian,zan],[tou,bi],[shou,cang]].map(([a,b])=>
  new Bitmap(32,15).paste(a.glyph(false),0,0).paste(b.glyph(false),17,0).glyph(false))

export type TriplePress={slot:number;before:number;start:number;time:number;up?:number;hold:number}
export function tripleState(p:TriplePress){
  const elapsed=(p.up??p.time)-p.start
  const won=p.slot===0&&elapsed>=p.hold-1e-8
  const mask=won?7:p.up===undefined?p.before:p.before^(1<<p.slot)
  const age=won?p.time-p.start-p.hold:p.up===undefined?-1:p.time-p.up
  const progress=p.slot===0&&!won&&p.up===undefined?elapsed/p.hold:0
  return {mask,age,progress,won,slot:p.slot,pressed:p.up===undefined&&!won}
}
export function tripleSlot(point:Point,density:number){
  if(point[1]<rowY-23||point[1]>rowY+42)return -1
  return buttons.findIndex((_,i)=>Math.abs(point[0]-buttonX(i,density))<=24)
}
export function pressButton(point:Point,density:number,start:number,previous?:TriplePress,hold=1):TriplePress|undefined{
  const slot=tripleSlot(point,density)
  if(slot<0)return
  return {slot,start,time:start,before:previous?tripleState({...previous,time:start}).mask:0,hold}
}

// One continuous annulus, sorted clockwise once for all three indicators.
const arc:{x:number;y:number;phase:number}[]=[]
for(let y=-22;y<=22;y++)for(let x=-22;x<=22;x++){
  const r=Math.hypot(x,y)
  if(r>=20.5&&r<22.5)arc.push({x,y,phase:(1+Math.atan2(x,-y)/(2*Math.PI))%1})
}
arc.sort((a,b)=>a.phase-b.phase)
function ring(b:Bitmap,x:number,y:number,f:number){
  for(const p of arc){
    if(p.phase>f)break
    b.dot(x+p.x,y+p.y)
  }
}
function burst(b:Bitmap,x:number,t:number){
  const u=t/.62
  for(let j=0;j<7;j++){
    const a=-.45+j*.67,r=18+10*(1-(1-u)**3)
    const px=x+Math.round(Math.cos(a)*r),py=rowY-Math.round(Math.sin(a)*r)
    if(j%2===0)b.fill(px,py,2,2)
    else{
      const n=u<.62?2:1
      b.line(px-n,py,px+n,py).line(px,py-n,px,py+n)
    }
  }
}
const smooth=(x:number)=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u)}
// Both scripted and manually authored actions draw into the same bitmap.
// Time here is the normalized action clock, independent of the camera.
export function animateTriple(b:Bitmap,items:Placement[],t:number,press?:TriplePress):Point|undefined{
  const time=t*.3
  const auto:TriplePress={slot:0,start:1.62,time,up:time>=3.08?3.08:undefined,before:0,hold:1.1}
  const state=tripleState(press??auto)
  const active=!!press||time>=auto.start
  for(const [i,p] of items.entries()){
    const x=p.left+Math.floor(p.w/2)
    const age=state.age-(state.won?i*.055:0)
    const on=!!(state.mask&(1<<i))&&(!!press||time<5.24+i*.11)
    const hot=active&&state.pressed&&state.slot===i
    const jump=on&&(state.won||state.slot===i)&&age>=0&&age<.62
    const y=rowY+(hot?2:jump?-Math.round(8*Math.sin(2*Math.PI*age/.62)*(1-age/.62)**2):0)
    if(state.progress>.01)ring(b,x,rowY,state.progress)
    if(jump)burst(b,x,age)
    if(!on&&!hot)continue
    const button=buttons.find(s=>s.id===p.id)
    if(button){
      b.fill(p.left,p.top,p.w,p.h,'clear')
      const g=on?button.lit:button.idle
      b.paste(g,x-Math.floor(g[0].length/2),y-Math.floor(g.length/2))
    }else if(on){
      // Invert custom artwork in place instead of replacing it on activation.
      for(let dy=-18;dy<=18;dy++)for(let dx=-18;dx<=18;dx++)b.data[b.index(x+dx,rowY+dy)]^=1
    }
  }
  if(press||time<.24||time>=4.6||!items[0])return
  const flight=1-smooth((time-.24)/1.33)+smooth((time-3.2)/1.4)
  return [items[0].left+Math.floor(items[0].w/2)+6+Math.round(56*flight),
    rowY+6+Math.round(82*flight-16*Math.sin(Math.PI*flight))+(state.pressed&&active?2:0)]
}
