import { animateTriple, pressButton, tripleFrame, type TriplePress } from './triple'
import { Bitmap, fitGlyph, type Point } from './bitmap'
import { cameraProgress, period, easing, progressAt, type Design, type Layout } from './design'
import { actionPhase } from './tracks'
import { BY_ID } from './icons'
import { pixelText, sizedText } from './typography'
import type { Plane, Placement } from './compose'

// A scene's actions have a normalized 20-second score independent of its
// lens. Local time starts at the center, including when played on its own.
export function actionTime(d:Design,time:number){
  return Math.round(((time/period(d)+.5)%1)*20e9)/1e9
}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const ease=(x:number)=>1-(1-clamp(x))**3
const mix=(a:number,b:number,f:number)=>Math.round(a+(b-a)*f)

export function tracking(d:Design,time:number,aspect:number,span:number,travel?:number){
  const {layout}=d
  if(layout==='triple'){
    const {cos,sin,squash,half,roomX,roomY}=tripleFrame(d.angle,aspect)
    const a=2*Math.PI*progressAt(cameraProgress(d,time),easing(d))
    // Move in screen space. The two axes never reverse at the same time.
    const dx=roomX*Math.sin(a),dy=roomY*Math.cos(a)/squash
    return {x:d.x+dx*cos+dy*sin,y:d.y+dy*cos-dx*sin,span:2*half*100/d.size,cos,sin,squash,tilt:0}
  }
  const phase=progressAt(actionTime(d,time)/20,easing(d))
  const t=20*clamp(travel===undefined ? .5+(phase-.5)*(d.cameraSpeed??1) : progressAt(clamp(travel),easing(d)))
  // Aim at the active control, keeping the cursor on screen during its
  // stroke. Camera coordinates remain fractional, sprite coordinates don't.
  const k=t/20-.5
  let x=0,y=0,width=span,sign=1
  switch(layout){
    case 'control': x=-14;y=35-4.5*t;width=137;sign=-1;break
    case 'write': x=-26+3.4*t;y=-30+2.9*t;width=162;sign=-1;break
    case 'desktop': x=4+139*(smooth((t-2)/16)-.5);y=27;width=148;break
    case 'paint': x=-53+56*ease((t-3)/12)+13*smooth((t-12)/4);y=-3;width=166;sign=-1;break
    case 'time': x=82*k;y=4;width=141;break
    case 'hello': x=92*k;break
    case 'focus': case 'plain': x=64*k;break
    default: x=200*k
  }
  const free=['scatter','grid','focus','patterns'].includes(layout)
  width*=free?Math.max(.58,Math.min(1.18,Math.sqrt(aspect/1.78))):Math.max(.85,aspect*.56)
  const rad=sign*d.angle*Math.PI/180
  return {x:x+d.x,y:y+d.y,span:width*100/d.size,cos:Math.cos(rad),sin:Math.sin(rad),squash:Math.SQRT1_2,tilt:0}
}

// A front of growing/shrinking cells passes through the frame in the
// direction of travel. At the cut every cell on both sheets is recessed.
export function curtain(d:Design,time:number){
  const layout=d.layout,t=actionTime(d,time)
  const vertical=layout==='control'
  const progress=clamp((Math.min(t,20-t)-.5)/2)
  const direction=(t<10?1:-1)*(vertical?-1:1)
  return {progress,dx:vertical?0:direction,dy:vertical?direction:0}
}

export const insidePaper=([x,y]:Point)=>x>=47&&x<=206&&y>=31&&y<=126
export const penCursor='url("data:image/svg+xml,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="black" stroke="white" d="M1 23L3 16 17 2Q19 0 22 3Q24 5 22 7L8 21Z"/><path stroke="white" d="M3 16L8 21M15 4L20 9M5 16L15 6"/></svg>')+'") 1 22, crosshair'

export type Gesture={start:Point;point:Point;down:boolean;target?:Placement;ink?:Bitmap;alternate?:boolean;triple?:TriplePress;panel?:number}
export function gesture(layout:Layout,start:Point,target?:Placement,previous?:Gesture,press?:{time:number;density:number;hold?:number}):Gesture|undefined {
  const [x,y]=start
  const g:Gesture={start,point:start,down:true,target}
  if(layout==='triple'){
    const triple=pressButton(start,press?.density??60,press?.time??0,previous?.triple,press?.hold)
    return triple?{...g,triple}:undefined
  }
  if(layout==='control')return x>=57&&x<=98&&y>=39&&y<=106?g:undefined
  if(layout==='write')return x>=50&&x<=201&&y>=60&&y<=155?g:undefined
  if(layout==='paint' && x>=13&&x<=42&&y>=65&&y<=81){
    g.ink=previous?.ink??new Bitmap(224,168)
    return g
  }
  if(layout==='paint' && insidePaper(start)){
    g.ink=previous?.ink??new Bitmap(224,168)
    g.ink.circle(x,y,1,'ink',true)
    return g
  }
  if(layout==='time' && x>=45&&x<=179&&y>=54&&y<=115)return {...g,alternate:!previous?.alternate}
  return target?g:undefined
}

export function dragGesture(g:Gesture,point:Point){
  if(g.ink){
    const x=Math.max(47,Math.min(206,point[0])),y=Math.max(31,Math.min(126,point[1]))
    if(insidePaper(g.point))brush(g.ink,g.point,[x,y])
    else if(!insidePaper(point))return
    g.point=[x,y]
  }else g.point=point
}

function reverse(b:Bitmap,x:number,y:number,w:number,h:number){
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)b.data[b.index(x+i,y+j)]^=1
}

function cursor(b:Bitmap,x:number,y:number,kind:'arrow'|'text'|'cross'='arrow',height=Infinity){
  if(kind==='arrow'){
    // Shrink the departing arrow before it reaches a scrolling panel's edge.
    if(height<6)return
    const glyph=fitGlyph(BY_ID.pointer.glyph,Infinity,height)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)b.paste(glyph,x+i,y+j,1,'clear')
    b.paste(glyph,x,y)
  }else if(kind==='text'){
    reverse(b,x-3,y-8,7,1)
    reverse(b,x,y-7,1,15)
    reverse(b,x-3,y+8,7,1)
  }else{
    reverse(b,x-6,y,13,1)
    reverse(b,x,y-6,1,13)
    b.dot(x,y)
  }
}

function volume(b:Bitmap,t:number,show:boolean,d:Design,g?:Gesture){
  const start=d.volumeFrom===undefined?90:94-.51*d.volumeFrom
  const end=d.volumeTo===undefined?50:94-.51*d.volumeTo
  const amount=(ease((t-6)/1.3)+ease((t-9.5)/1.5))/2
  const level=g?Math.max(43,Math.min(94,g.point[1]-5)):
    mix(start,end,amount)
  b.fill(60,41,35,65,'clear').fill(71,43,12,61,'check').rect(70,42,14,63)
  for(let i=0;i<6;i++)b.fill(61,47+i*10,6,1)
  const pressed=g?.down??((t>=5.7&&t<7.6)||(t>=9.2&&t<11.3))
  b.fill(61,level,32,10,pressed?'ink':'clear').rect(61,level,32,10,1)
    .fill(63,level+7,28,1,pressed?'clear':'ink')
  const bars=Math.round((94-level)/10)
  for(let i=0;i<5;i++)b.fill(122+i*11,91-i*2,7,2+i*2,i<bars?'ink':'light')
  if(!g&&show){
    const offset=1-ease((t-3)/2.4)+smooth((t-12)/2)
    cursor(b,77+Math.round(offset*49),level+5+Math.round(22*offset),'cross')
  }
}

function manuscript(b:Bitmap,d:Design,type:ReturnType<typeof sizedText>,t:number,g?:Gesture){
  b.fill(50,60,157,100,'clear')
  const start=58, top=Math.min(79,149-(type?.height??15))
  const length=type?.stops.flat().length??0
  const typed=g?length:Math.floor(length*clamp((t-4)/6))
  let y=top,x=start,count=0
  if(!type){if(t%1<.55)b.fill(x,y,1,15);return}
  for(const [i,line] of type.lines.entries()){
    const stops=type.stops[i]
    const n=Math.min(typed-count,stops.length)
    x=start+(stops[n-1]??0)
    b.paste(line,start,y).fill(x,y,201-x,line.length,'clear')
    count+=stops.length
    if(typed<=count)break
    y+=line.length+type.gap
  }
  if(!g && t<11 && ((t*(d.actors?.caret??1))%1<.55||t>4&&t<10))b.fill(x+1,y-1,1,(type?.size??13)+4)
  const first=type?.lines[0]
  if(!first)return
  const w=first[0].length
  const from=g?Math.max(start,Math.min(start+w,g.start[0])):start
  const to=g?Math.max(start,Math.min(start+w,g.point[0])):start+Math.round(w*(d.selectText===false?0:smooth((t-12)/3.4)))
  if(from!==to)reverse(b,Math.min(from,to),top-2,Math.abs(to-from),first.length+4)
  else if(g)b.fill(from,top-1,1,first.length+2)
  if(!g&&d.showCursor!==false&&d.selectText!==false&&t>10)cursor(b,to+Math.round(55*(1-ease((t-10)/2))),top+Math.round(first.length/2+28*(1-ease((t-10)/2))),'text')
}

function finder(b:Bitmap,items:Placement[],t:number,show:boolean,from:number,g?:Gesture){
  const source=g?.target??items[from],bin=items[4]
  if(!source||!bin||source.key!==items[from]?.key){
    if(g?.target)select(b,g.target)
    return
  }
  const {left,top,w,h}=source
  const sx=left+Math.floor(w/2), sy=top+Math.floor(h/2)
  const bx=bin.left+Math.floor(bin.w/2),by=bin.top+Math.floor(bin.h/2)
  const f=smooth((t-6)/8)
  const [x,y]=g?.point??[mix(sx,bx,f),mix(sy,by,f)-Math.round(13*Math.sin(Math.PI*f))]
  const over=Math.abs(x-bx)<19 && Math.abs(y-by)<20
  const held=g?.down??(t>=5.7&&t<14.3)
  if(held){
    select(b,source)
    if(over)select(b,bin)
    const l=x-Math.floor(w/2),u=y-Math.floor(h/2)
    b.rect(l,u,w,h,1,'check')
  }else if(over){
    b.fill(sx-25,top-2,51,h+4,'clear').fill(sx-27,sy+18,54,16,'clear')
    b.fill(bin.left+4,bin.top-4,bin.w-8,5,'check').line(bin.left,bin.top,bin.left+bin.w,bin.top-5)
    b.fill(12,18,49,14,'clear').paste(pixelText('4 items',49,10),14,19)
  }else if(g)select(b,source)
  if(!g&&show)cursor(b,x+Math.round(32*(1-ease((t-3)/2.5)+ease((t-15)/2))),y+Math.round(27*(1-ease((t-3)/2.5))))
}

function select(b:Bitmap,p:Placement){
  reverse(b,p.left-1,p.top-1,p.w+2,p.h+2)
}

function brush(b:Bitmap,[x,y]:Point,[u,v]:Point){
  for(const [i,j] of [[0,0],[1,0],[0,1],[-1,0],[0,-1]])b.line(x+i,y+j,u+i,v+j)
}

// A continuous pen stroke, sampled by distance rather than vertex count.
const hello:Point[]=[
  [58,95],[68,86],[79,68],[81,58],[79,54],[75,55],[71,62],[63,97],
  [71,83],[78,77],[83,78],[84,82],[81,93],[83,97],[88,96],[103,86],
  [106,80],[104,77],[99,77],[94,82],[92,90],[94,95],[99,97],[106,95],
  [116,86],[126,69],[128,58],[126,54],[122,55],[118,62],[112,87],[113,94],
  [117,97],[124,94],[137,78],[144,64],[144,56],[141,54],[137,57],[132,71],
  [129,90],[131,96],[136,97],[143,92],[151,80],[157,77],[163,78],[166,82],
  [165,89],[161,95],[155,97],[150,95],[148,90],[151,81],[156,77],[163,82],[169,85],[178,82],
]
// Trace connected ink pixels in reading order. Pen-up travel is timed
// separately so there is no line between distinct letters or strokes.
function lettering(text:string):Point[][]{
  if(text==='hello')return [hello]
  const setting=sizedText(text,'classic','write',32,146,72)
  if(!setting)return []
  const paths:Point[][]=[]
  let y=79-Math.floor(setting.height/2)
  for(const line of setting.lines){
    const width=line[0].length
    const x=127-Math.floor(width/2)
    const ink=new Set<number>()
    for(let i=0;i<width;i++)for(let j=0;j<line.length;j++)if(line[j][i]==='#')ink.add(i+j*256)
    while(ink.size){
      let cell=ink.values().next().value!
      const path:Point[]=[]
      while(ink.delete(cell)){
        path.push([x+cell%256,y+Math.floor(cell/256)])
        const next=[256,1,-256,-1,257,255,-255,-257].find(step=>ink.has(cell+step))
        if(next===undefined)break
        cell+=next
      }
      paths.push(path)
    }
    y+=line.length+setting.gap
  }
  return paths
}

export function drawing(d:Design){
  const paths=d.strokes?.length?d.strokes:lettering(d.paintText??'hello')
  const thin=!d.strokes?.length&&d.paintText!==undefined&&d.paintText!=='hello'
  const steps:{point:Point;distance:number;lift:boolean}[]=[]
  let distance=0
  for(const path of paths)for(const [i,point] of path.entries()){
    const prev=steps.at(-1)?.point??point
    const length=Math.hypot(prev[0]-point[0],prev[1]-point[1])
    distance+=i?length:Math.max(1,Math.min(length,thin?3:18))
    steps.push({point,distance,lift:i===0})
  }
  return {steps,distance,thin}
}

function paint(b:Bitmap,t:number,show:boolean,plan:ReturnType<typeof drawing>,g?:Gesture){
  reverse(b,13,t<4&&!g?83:65,29,17)
  if(g?.ink){
    for(let i=0;i<b.data.length;i++)b.data[i]|=g.ink.data[i]
    return
  }
  const distance=plan.distance*clamp((t-5.5)/10)
  const start=plan.steps[0]?.point??[58,95]
  let tip:Point=start,previous=0
  for(const step of plan.steps){
    if(distance<=previous)break
    const f=clamp((distance-previous)/(step.distance-previous))
    const end:Point=[mix(tip[0],step.point[0],f),mix(tip[1],step.point[1],f)]
    if(!step.lift||f===1){
      if(plan.thin)b.dot(...end)
      else brush(b,step.lift?end:tip,end)
    }
    previous=step.distance
    tip=end
  }
  if(!show)return
  if(t<5.5){
    const slide=ease((t-4.2)/1.3)
    tip=[mix(27,start[0],slide),mix(73,start[1],slide)+Math.round(18*(1-ease((t-2)/1.8)))]
  }
  if(insidePaper(tip))b.paste(BY_ID.pen.glyph,tip[0],tip[1]-BY_ID.pen.glyph.length+1)
  else cursor(b,...tip)
}

// The original sheet stays immutable. Write one compact, unpadded scene
// into the middle of the portrait backing sheet only when its bits change.
export function performanceLayer(d:Design,base:Plane){
  const {map,placements=[]}=base
  const original=base.idle?.data??map.data.slice()
  const b=new Bitmap(map.width,map.height,!base.single)
  const type=d.layout==='write'?sizedText(d.text,d.letterFace,'write',d.fontSize??13):undefined
  const plan=d.layout==='paint'?drawing(d):undefined
  const automatic=['write','paint','control','desktop','triple'].includes(d.layout)
  let manual=false
  return (t:number,now:Date,g?:Gesture)=>{
    if(!automatic&&!g&&!manual)return false
    manual=!!g
    b.data.set(original)
    t=actionPhase(d,t)
    const show=d.autoAction!==false&&d.showCursor!==false
    const rate=d.autoAction===false?0:d.actionRate??1
    // Center slow actions on their main gesture. Fast actions finish
    // early and hold their result instead of jumping back mid-shot.
    const step=rate===0?0:rate<1?10+(t-10)*rate:Math.min(20,2+Math.max(0,t-2)*rate)
    switch(d.layout){
      case 'triple':{
        // The three-button loop has its own entrance and exit. Its first
        // pose has no cursor, including while waiting for the action in point.
        const beat=rate>=1?Math.min(20,t*rate):rate===0?0:Math.min(t*2,Math.max(20-(20-t)*2,step))
        const tip=animateTriple(b,placements,beat,g?.triple)
        if(tip&&show)cursor(b,...tip,'arrow',b.height-tip[1]-1)
        break
      }
      case 'control':volume(b,step,show,d,g);break
      case 'write':manuscript(b,d,type,step,g);break
      case 'desktop':finder(b,placements,step,show,d.dragFrom??3,g);break
      case 'paint':paint(b,step,show,plan!,g);break
      case 'time':
        if(g?.alternate)b.fill(104,80,69,22,'clear').paste(pixelText(now.toLocaleDateString('en-US',{month:'short',day:'numeric'}),68,13),106,85)
        break
      default:if(g?.target)select(b,g.target)
    }
    if(!b.data.some((bit,i)=>bit!==map.data[i]))return false
    map.data.set(b.data)
    return true
  }
}
