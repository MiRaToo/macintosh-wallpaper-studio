import type { Camera } from './camera'
import type { Plane } from './compose'
import type { curtain } from './story'
import type { MotionFrame } from './motion'

const smooth=(t:number)=>{
  const n=Math.min(1,Math.max(0,t))
  return n*n*(3-2*n)
}

// The screen-space bands enter and leave entirely outside the image.
// Pointer distances are fractions of the short edge on every aspect ratio.
export function fields(frame?:MotionFrame,transition?:ReturnType<typeof curtain>){
  const impulse=frame?.impulse
  const age=impulse?.age??1
  const scatter=frame?.pointer==='scatter'
  const power=impulse && frame?.pointer!=='off'?impulse.power*(1-smooth((age-.12)/.88)):0
  return {
    transition:transition && transition.progress<1?transition:undefined,
    dissolve:frame?.effect==='dissolve'?frame.phase*1.8-.4:-2,
    wave:frame?.effect==='wave'?frame.phase*1.8-.4:-2,
    x:impulse?.x??0, y:impulse?.y??0,
    radius:scatter ? .14+.12*age : .05+.36*age*(2-age),
    power:scatter?-power:power,
  }
}
export type Fields=ReturnType<typeof fields>

// One threshold per tile cell, stable across frames, pans and tile seams.
// The GPU stores these bytes in the spare blue channel of its tile.
export function noise(i:number){
  let n=Math.imul(i+1,0x9e3779b1)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return (n^(n>>>16))&255
}

// Canvas 2D projects the actual squares forwards. Keep the same sweep,
// falloff functions and random thresholds as the inverse WebGL projection.
export function movingPath(plane:Plane,cam:Camera,w:number,h:number,inset:number,f:Fields){
  const {map}=plane, {width:tw,height:th,data}=map
  const cx=cam.x+tw/2,cy=cam.y+th/2
  const short=Math.min(w,h),scale=w/cam.span
  const sx=scale,sy=scale*cam.squash
  const margin=.06*short+scale
  const limitX=w/2+margin,limitY=h/2+margin
  const rx=Math.abs(cam.cos),ry=Math.abs(cam.sin)
  const ex=rx*limitX/sx+ry*limitY/sy,ey=ry*limitX/sx+rx*limitY/sy
  const left=Math.max(plane.single?0:-Infinity,Math.floor(cx-ex))
  const top=Math.max(plane.single?0:-Infinity,Math.floor(cy-ey))
  const right=plane.single?Math.min(tw,cx+ex):cx+ex
  const bottom=plane.single?Math.min(th,cy+ey):cy+ey
  const path=new Path2D()
  const initial=((left%tw)+tw)%tw
  for(let row=top;row<bottom;row++){
    const start=((row%th+th)%th)*tw
    const dy=row-cy+.5
    let column=initial
    for(let col=left;col<right;col++){
      const i=start+column
      if(++column===tw)column=0
      const bit=data[i]
      if(!bit && !f.power)continue
      const dx=col-cx+.5
      const x=(dx*cam.cos-dy*cam.sin)*sx
      const y=(dx*cam.sin+dy*cam.cos)*sy
      if(Math.abs(x)>limitX || Math.abs(y)>limitY)continue
      const lane=.5+.68*x/w+.32*y/h
      let ox=0,oy=0,ring=0
      let loss=f.dissolve===-2?0:1-smooth((Math.abs(lane-f.dissolve)-.02)/.37)
      if(f.wave!==-2){
        const t=lane-f.wave
        oy=.033*(1-smooth(Math.abs(t)/.39))*Math.sin(t*16)
      }
      if(f.power){
        const a=(x+(.5-f.x)*w)/short,b=(y+(.5-f.y)*h)/short
        const r=Math.sqrt(a*a+b*b)
        const d=r-f.radius
        const push=f.power>0
          ? .019*f.power*(1-smooth(Math.abs(d)/.075))
          : -.061*f.power*(1-smooth(r/f.radius))
        ox+=a*push/Math.max(.075,r)
        oy+=b*push/Math.max(.075,r)
        ring=Math.abs(f.power)*(1-smooth(Math.abs(d)/.033))
        if(f.power<0)loss=Math.max(loss,-f.power*(1-smooth(r/f.radius)))
      }
      if(!bit && !ring)continue
      const random=noise(i)/255
      const shrink=loss?smooth((loss-.84*random)/.36):0
      const ramp=f.transition
      const scaleCell=ramp?smooth((1.55*ramp.progress-.5-ramp.dx*x/w-ramp.dy*y/h)/.55):1
      const size=scaleCell*(1-2*inset)*(bit?1-shrink:ring*smooth((random-.34)/.55)*.58)
      if(size<.02)continue
      const tx=ox*short/sx,ty=oy*short/sy
      const drift=shrink*(random-.5)*.75
      path.rect(dx+tx*cam.cos+ty*cam.sin+drift-size/2,
        dy+ty*cam.cos-tx*cam.sin-drift-size/2,size,size)
    }
  }
  return path
}
