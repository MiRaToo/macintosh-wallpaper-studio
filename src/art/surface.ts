import { activeControls, atRegion, sample } from './score'
import { atJoin, projectTime } from './timeline'
import { locate, sceneSeconds } from './playlist'
import { actionTime, insidePaper, penCursor, curtain, dragGesture, gesture, type Gesture } from './story'
import { playlist, shotLength } from './design'
import { pose } from './actors'
import { compose, hit, patternKey, type Plane } from './compose'
import { scoreCamera, clipCamera, colors, pointOnPlane, topCamera, type TopView, type Camera, type RGB } from './camera'
import { aspect, type Design } from './design'
import { FRAGMENT, VERTEX } from './shaders'
import { clipMotion, resolveClips } from './tracks'
import { type Impulse } from './motion'
import { fields, movingPath, noise, type Fields } from './effectMath'

type Shades = ReturnType<typeof colors>

// Fade the paper to the same midpoint color on either side of a cut.
// Use the neighbor's boundary color, even when it cycles its palette.
function paper(d:Design,t:number,frames:Design[]|undefined,cut:ReturnType<typeof atJoin>){
  const shades=colors(d,t)
  if(!frames||frames.length<2)return shades
  if(!cut)return shades
  const other=frames[cut.other]
  const neighbor=colors(other,shotLength(other)/other.speed/2)
  const weight=cut.weight
  for(const k of ['ink','light','base'] as const){
    shades[k]=shades[k].map((c,i)=>c+(neighbor[k][i]-c)*weight) as RGB
  }
  return shades
}

// Add a separable Gaussian approximation on a torus. The alpha field is
// generated once per change to the composition, never per display frame.
function pixels(plane: Plane, expanded:Uint8Array, row:Uint8Array, fresh:boolean) {
  const b = plane.map, w=b.width,h=b.height
  const bits=b.data
  for(let y=0; y<h; y++) {
    const start=y*w
    for(let x=0; x<w; x++) {
      const i=start+x
      expanded[4*i]=bits[i]*255
      row[i]=bits[x>=2?i-2:i-2+w]+4*bits[x?i-1:i-1+w]+6*bits[i]
        +4*bits[x<w-1?i+1:i+1-w]+bits[x<w-2?i+2:i+2-w]
    }
  }
  for(let y=0; y<h; y++) {
    const a=b.index(0,y-2), c=b.index(0,y-1), e=b.index(0,y+1), f=b.index(0,y+2)
    for(let x=0; x<w; x++) {
      const i=y*w+x
      expanded[4*i+1]=Math.min(255,row[a+x]+4*row[c+x]+6*row[i]+4*row[e+x]+row[f+x])
      if(fresh){expanded[4*i+2]=noise(i); expanded[4*i+3]=255}
    }
  }
  return expanded
}

class GLRenderer {
  gl: WebGLRenderingContext
  uniforms: Record<string,WebGLUniformLocation|null> = {}
  constructor(gl: WebGLRenderingContext) {
    this.gl = gl
    const fragment=gl.getExtension('OES_standard_derivatives')? FRAGMENT :
      FRAGMENT.replace('#extension GL_OES_standard_derivatives : enable','')
        .replace('fwidth(p)','vec2(lens.x / viewport.x) * 1.3')
    const program = gl.createProgram()!
    for(const [kind,source] of [[gl.VERTEX_SHADER,VERTEX],[gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader=gl.createShader(kind)!
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) || 'Shader error')
      gl.attachShader(program,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)||'Program error')
    gl.useProgram(program)
    for(const key of ['singlePanel','viewport','paper','light','ink','plane','origin','rotation','lens','finish','sweep','curtain','pointerField']) {
      this.uniforms[key]=gl.getUniformLocation(program,key)
    }
    const position = gl.getAttribLocation(program,'position')
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 3,-1, -1,3]),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  }
  private width=0
  private height=0
  private rgba=new Uint8Array()
  private blur=new Uint8Array()
  update(plane: Plane) {
    const {gl}=this
    const {width:w,height:h}=plane.map
    const fresh=this.width!==w||this.height!==h
    if(fresh){
      this.width=w;this.height=h
      this.rgba=new Uint8Array(w*h*4)
      this.blur=new Uint8Array(w*h)
    }
    const data=pixels(plane,this.rgba,this.blur,fresh)
    if(fresh)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
    else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
  }
  paint(d: Design, plane: Plane, cam: Camera, shades: Shades,fx:Fields) {
    const {gl,uniforms:u}=this
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    gl.viewport(0,0,w,h)
    gl.uniform2f(u.viewport,w,h)
    gl.uniform1i(u.singlePanel,plane.single?1:0)
    gl.uniform2f(u.plane,plane.map.width,plane.map.height)
    gl.uniform2f(u.origin,cam.x,cam.y)
    gl.uniform2f(u.rotation,cam.cos,cam.sin)
    gl.uniform3f(u.lens,cam.span,cam.squash,cam.tilt)
    gl.uniform3f(u.finish,d.gap/100,d.strength/100,d.relief/100)
    const ramp=fx.transition
    gl.uniform3f(u.curtain,ramp?.dx??0,ramp?.dy??0,ramp?.progress??1)
    gl.uniform2f(u.sweep,fx.dissolve,fx.wave)
    gl.uniform4f(u.pointerField,fx.x,fx.y,fx.radius,fx.power)
    gl.uniform3fv(u.paper,shades.base)
    gl.uniform3fv(u.light,shades.light)
    gl.uniform3fv(u.ink,shades.ink)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}

const cssColor = (components: RGB) => 'rgb('+components.map(c=>Math.round(c*255)).join(',')+')'

// Accessible fallback for browsers with hardware acceleration turned off.
// A repeated vector path remains sharp even when exporting at print sizes.
class ClassicRenderer {
  private cache=new Map<number,Path2D>()
  constructor(readonly ctx: CanvasRenderingContext2D) {}
  update() {this.cache.clear()}
  // A tour can cover a million cells in total. Materialise
  // vector paths only for the visible part of the repeating sheet.
  private paths(plane:Plane,cam:Camera,scale:number,w:number,h:number,inset:number) {
    const {map}=plane,{width:tw,height:th}=map
    const dx=plane.single?cam.x+tw/2:(cam.x+tw/2)%tw, dy=plane.single?cam.y+th/2:(cam.y+th/2)%th
    const rx=Math.abs(cam.cos), ry=Math.abs(cam.sin)
    const ex=(rx*w+ry*h/cam.squash)/(2*scale)+4
    const ey=(ry*w+rx*h/cam.squash)/(2*scale)+4
    const size=64
    const path=new Path2D()
    for(let a=Math.floor((dx-ex)/tw);a<=Math.floor((dx+ex)/tw);a++)
      for(let b=Math.floor((dy-ey)/th);b<=Math.floor((dy+ey)/th);b++){
        if(plane.single&&(a||b))continue
        const x=a*tw-dx, y=b*th-dy
        const left=Math.max(0,Math.floor((-ex-x)/size)*size)
        const top=Math.max(0,Math.floor((-ey-y)/size)*size)
        const right=Math.min(tw,ex-x), bottom=Math.min(th,ey-y)
        for(let t=top;t<bottom;t+=size)for(let l=left;l<right;l+=size){
          const key=t*tw+l
          let tile=this.cache.get(key)
          if(!tile){
            tile=new Path2D()
            for(let r=t;r<Math.min(t+size,th);r++)for(let c=l;c<Math.min(l+size,tw);c++)
              if(map.data[r*tw+c])tile.rect(c+inset,r+inset,1-2*inset,1-2*inset)
            if(this.cache.size>120)this.cache.clear()
            this.cache.set(key,tile)
          }
          path.addPath(tile,{e:x,f:y})
        }
      }
    return path
  }
  paint(d: Design,plane: Plane,cam: Camera,shades: Shades,fx:Fields) {
    const {ctx:c}=this,{width:w,height:h}=c.canvas
    const scale = w/cam.span
    const gradient=c.createLinearGradient(0,0,w*.03,h)
    gradient.addColorStop(0,cssColor(shades.light)); gradient.addColorStop(1,cssColor(shades.base))
    c.fillStyle=gradient
    c.fillRect(0,0,w,h)
    c.save()
    c.translate(w/2,h/2)
    c.scale(scale,scale*cam.squash)
    c.transform(cam.cos,cam.sin,-cam.sin,cam.cos,0,0)
    c.fillStyle=cssColor(shades.ink)
    c.globalAlpha=d.strength/100
    c.shadowColor=cssColor(shades.ink).replace('rgb','rgba').replace(')',','+d.relief/200+')')
    c.shadowOffsetY=scale*.42
    c.shadowBlur=scale*1.1
    const moving=fx.transition || fx.dissolve!==-2 || fx.wave!==-2 || fx.power!==0
    c.fill(moving ? movingPath(plane,cam,w,h,d.gap/200,fx) : this.paths(plane,cam,scale,w,h,d.gap/200))
    c.restore()
  }
}

export class Surface {
  private engine: GLRenderer|ClassicRenderer
  private key = ''
  private layer?: Plane
  private input?:Gesture
  private contact?:number
  private tick=-1
  private scene?:Design
  private currentIndex=-1
  private lastPhase=0
  resetGesture(){
    if(this.canvas.style.cursor.startsWith('url('))this.canvas.style.removeProperty('cursor')
    this.contact=undefined
    this.input=undefined
    this.tick=-1
  }
  private eventPoint(e:PointerEvent){
    const cam=this.current,layer=this.layer
    if(!cam||!layer)return
    const box=this.canvas.getBoundingClientRect()
    if(!box.width)return
    const dx=(e.clientX-box.left-box.width/2)/box.width
    const dy=(e.clientY-box.top-box.height/2)/box.width
    const p=pointOnPlane(cam,dx,dy)
    const wrap=(n:number,w:number)=>Math.floor(((n+w/2)%w+w)%w)
    const padding=layer.padding??0
    const point:[number,number]=[wrap(p.x+cam.x,layer.map.width),wrap(p.y+cam.y,layer.map.height)-padding]
    return {point,dx,dy}
  }
  get pointer(){return this.currentPointer}
  private currentPointer:Design['pointer']
  operate(e:PointerEvent){
    if(!this.scene||!e.isPrimary||this.pointer!=='operate')return false
    const location=this.eventPoint(e)
    if(!location)return false
    const {point,dx,dy}=location
    const down=e.type==='pointerdown'
    const pen=this.scene.layout==='paint'&&insidePaper(point)
    if(this.scene.layout==='paint'){
      if(pen)this.canvas.style.setProperty('cursor',penCursor,'important')
      else this.canvas.style.removeProperty('cursor')
    }
    if(down?e.button!==0:e.pointerId!==this.contact)return pen&&e.type==='pointermove'
    if(down){
      const target=this.pick(dx,dy)
      if(target)target.top-=this.layer?.padding??0
      const g=gesture(this.scene.layout,point,target,this.input)
      if(!g)return false
      this.input=g
      this.contact=e.pointerId
      this.canvas.setPointerCapture(e.pointerId)
    }else if(this.input){
      if(e.type==='pointercancel'||e.type==='lostpointercapture')this.resetGesture()
      else {
        dragGesture(this.input,point)
        if(e.type==='pointerup'){
          this.input.down=false
          this.contact=undefined
        }
      }
    }
    this.tick=-1
    return true
  }
  current?: Camera
  frame?: Camera
  lost = false
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:'low-power'})
    if(gl) {
      this.engine=new GLRenderer(gl)
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); this.lost=true})
      canvas.addEventListener('webglcontextrestored',()=>{
        this.engine=new GLRenderer(gl);this.key='';this.lost=false
      })
    } else {
      const ctx=canvas.getContext('2d',{alpha:false})
      if(!ctx) throw Error('画布不可用，请重新打开页面')
      this.engine=new ClassicRenderer(ctx)
    }
  }
  draw(d: Design, width: number, height: number, seconds = 0, now = new Date(),top?:TopView,interaction?:Impulse,framing=false) {
    if(this.lost || width<1 || height<1) return
    const program=d
    const frames=playlist(program)
    const score=frames&&!top?program.score:undefined
    const time=frames&&score?projectTime(frames,seconds,program.speed):0
    const at=locate(program,seconds)
    if(frames){
      d=at.design
      seconds=sceneSeconds(d,at.local)
    }
    const base=d
    const fraction=frames?at.local/shotLength(d):actionTime(d,seconds)/20
    if(!top)d=resolveClips(base,fraction)
    const artwork=d
    if(score?.pointer)d={...d,...activeControls({pointer:score.pointer},time)}
    const phase=d.script?fraction*20:0
    if(this.scene&&(phase<this.lastPhase||this.currentIndex!==at.index||this.scene!==base||d.pointer!==this.currentPointer||top))this.resetGesture()
    this.currentPointer=d.pointer??'ripple'
    this.lastPhase=phase
    this.currentIndex=at.index
    this.scene=d.script&&!top?base:undefined
    const ratio=top?aspect(d.ratio):width/height
    if(top&&d.script)d={...d,script:false}
    const t=top?0:seconds
    const stamp=top?new Date(Math.floor(now.getTime()/60000)*60000):now
    const key = Object.values(pose(d,stamp,t)).join(',')+'|'+patternKey(d.script===artwork.script?artwork:d,stamp,t,ratio)+(this.engine instanceof ClassicRenderer?'/'+d.gap:'')
    if(this.key!==key || !this.layer) {
      this.layer=compose(d,stamp,t,ratio)
      this.tick=-1
    }
    let changed=this.key!==key
    if(this.layer.perform){
      // Quantize real shot time, so a two-minute action has 2,880
      // updates instead of stretching the original 480 samples.
      const samples=Math.max(480,Math.ceil(shotLength(d)*24))
      const tick=Math.floor(fraction*samples)
      if(tick!==this.tick){
        changed=this.layer.perform(tick*20/samples,stamp,this.input)||changed
        this.tick=tick
      }
    }
    if(changed)this.engine.update(this.layer)
    this.key=key
    const {canvas}=this
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    this.frame=frames&&score&&(score.move||score.cameraSpeed)?scoreCamera(frames,score,time,d,this.layer,ratio):clipCamera(top?d:base,this.layer,seconds,ratio,fraction)
    if(this.engine instanceof ClassicRenderer)this.frame.tilt=0
    this.current=top?topCamera(d.layout,this.layer,this.frame,width/height,top,ratio):this.frame
    const cut=frames&&!top&&!framing?atJoin(frames,at.index,at.local):undefined
    const ramp=frames?cut?.ramp:!top&&(d.cuts?.length||d.framing||d.script||d.move==='track')?curtain(d,seconds):undefined
    const motion=top||framing?undefined:clipMotion(d,seconds,fraction,interaction)
    if(motion&&score?.effect){
      const r=atRegion(score.effect,time)
      motion.effect=r?.effect??'off'
      motion.phase=r?(sample(r,time) as number)/100:0
    }
    const fx=fields(motion,ramp)
    const alpha=cut?.opacity??1
    const finish=top?{...d,relief:0}:alpha<1?{...d,relief:d.relief*alpha,strength:d.strength*alpha}:d
    this.engine.paint(finish,this.layer,this.current,paper(d,seconds,frames,cut),fx)
  }
  pick(dx:number,dy:number){
    if(!this.current||!this.layer?.placements)return
    const p=pointOnPlane(this.current,dx,dy)
    const x=p.x+this.current.x,y=p.y+this.current.y
    const item=hit(this.layer,x,y)
    if(!item)return
    const nearest=(n:number,start:number,length:number)=>start-length/2+Math.floor((n-start+length/2)/length)*length
    return {...item,x:nearest(x,item.left,this.layer.map.width),y:nearest(y,item.top,this.layer.map.height)}
  }
  get tile(){return this.layer?.map}
  get vacancy(){return this.layer?.vacancy}
  get mode(){return this.engine instanceof GLRenderer ? 'gl' : 'classic'}
  get complete() {
    if(this.lost)return false
    if(this.engine instanceof ClassicRenderer)return true
    const {gl}=this.engine
    return !gl.isContextLost() && gl.drawingBufferWidth===this.canvas.width && gl.drawingBufferHeight===this.canvas.height
  }
}
