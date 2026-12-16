export type Bounds={min:number;max:number;step:number}
export function bounded(n:number,min:number,max:number){
  return Math.min(max,Math.max(min,Number(n.toFixed(3))))
}

// Integrate pointer deltas so changing modifiers midway never jumps the
// value. Drop excess at the bounds so reversing direction works immediately.
export function scrubber(start:number,{min,max,step}:Bounds){
  const pixels=step>=1?2:3
  let anchor=start,ticks=0
  return (dy:number,shift:boolean,alt:boolean)=>{
    const rate=alt ? .2 : shift ? 10 : 1
    ticks+=dy*rate/pixels
    const value=anchor+ticks*step
    if(value>=max-1e-8||value<=min+1e-8){
      anchor=value>=max-1e-8?max:min
      ticks=0
      return anchor
    }
    const amount=Math.sign(ticks)*Math.floor(Math.abs(ticks)+1e-7)
    return amount===0 ? anchor : bounded(anchor+amount*step,min,max)
  }
}
