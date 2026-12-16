import { period, type Design } from './design'

export const EFFECTS={off:'关闭',dissolve:'消散重组',wave:'波浪扫过'}
export const POINTERS={off:'关闭',ripple:'像素涟漪',scatter:'拨散像素',operate:'操作场景'}
export type SceneEffect=keyof typeof EFFECTS
export type PointerEffect=keyof typeof POINTERS
export type Impulse={x:number;y:number;age:number;power:number}
export type MotionFrame={effect:SceneEffect;phase:number;pointer:PointerEffect;impulse?:Impulse}

export function changeSpeed(d:Design,elapsed:number,speed:number){
  return elapsed*d.speed/speed
}
export function stepSpeed(speed:number,step:number){
  return Math.min(4,Math.max(.25,(Math.round(speed*4)+step)/4))
}

// Whole cycles per orbit give video and the screensaver the same join.
// On tour, time a sweep to each crossing between two panels.
function timing(d:Design){
  const tour=d.move==='tour'
  const interval=period(d)/(tour?6:Math.max(1,Math.round(period(d)*d.speed/10)))
  return {interval,start:tour?.34:.16,duration:tour?.32:.42}
}
export function nextSweep(d:Design,elapsed:number){
  const {interval,start}=timing(d)
  return (Math.floor(elapsed/interval)+start)*interval
}
export function motionFrame(d:Design,seconds:number,interaction?:Impulse):MotionFrame{
  const {interval,start,duration}=timing(d)
  const phase=(seconds/interval%1-start)/duration
  const effect=phase>0 && phase<1 ? d.effect??'dissolve':'off'
  const pointer=d.pointer??'ripple'
  return {effect,phase:effect==='off'?0:phase,pointer,impulse:pointer==='off'||pointer==='operate'?undefined:interaction}
}

// Pointer motion belongs to the live viewer. Use real time so that the
// cursor stays responsive even during quarter-speed playback.
export class PointerPulse {
  private x=0
  private y=0
  private born=-Infinity
  private updated=-Infinity
  private power=0
  reset(){this.updated=this.born=-Infinity}
  touch(event:PointerEvent,canvas:HTMLCanvasElement){
    if(event.isPrimary===false)return
    const box=canvas.getBoundingClientRect()
    if(!box.width||!box.height)return
    const x=(event.clientX-box.left)/box.width
    const y=(event.clientY-box.top)/box.height
    if(x<0||y<0||x>1||y>1)return
    this.point(x,y,event.type==='pointerdown',performance.now())
  }
  point(x:number,y:number,pressed:boolean,now:number){
    const dt=now-this.updated
    const distance=Math.hypot(x-this.x,y-this.y)
    if(!pressed&&distance<.0004&&dt<100)return
    if(pressed||dt>190){
      this.born=now
      this.power=pressed?1:.68
    }else{
      this.power=Math.max(this.power*Math.exp(-dt/180),Math.min(.91,.56+distance*180/Math.max(1,dt)))
      this.born=Math.max(this.born,now-165)
    }
    this.x=x;this.y=y;this.updated=now
  }
  sample(now=performance.now()):Impulse|undefined{
    const age=Math.max(0,(now-this.born)/1350)
    if(age>=1)return
    return {x:this.x,y:this.y,age,power:this.power}
  }
}
