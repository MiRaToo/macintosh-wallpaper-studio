import { clockHands, digits, localTime } from './clock'
import { Bitmap } from './bitmap'
import { activeIds, period, selectedIcons, type Actor, type Design } from './design'
import { computer } from './icons'

export const isDynamic=(id:string)=>['speaker','digital','mac','pointer','dog','watch','clock'].includes(id)
export const localWatch=(d:Design)=>d.watchMode?d.watchMode==='local':d.actors?.watch===undefined
export function available(d:Design,id:Actor){
  if(id==='caret')return d.layout==='write'
  if(id==='clock' && (d.move==='tour'||d.layout==='time'))return true
  return activeIds(d).includes(id)
}

// Integer repeats make every sprite meet its starting pose across a movie seam.
export function pose(d:Design,now:Date,seconds:number){
  const duration=period(d), phase=(seconds/duration)%1
  function cycle(id:Actor,span:number){
    const rate=d.actors?.[id]??1
    if(!rate||!available(d,id))return 0
    return phase*Math.max(1,Math.round(duration*d.speed*rate/span))%1
  }
  const p=cycle('pointer',6)*6
  const out=(x:number)=>1-(1-Math.min(1,x))**3
  const travel=p<3?out(p/1.5):1-out((p-3)/1.5)
  const click=p>=1.6&&p<1.85
  const dx=-Math.round(8*travel), dy=Math.round(3*travel)+(click?1:0)
  const blink=Math.abs(cycle('mac',5.33)-.5)<.019
  const caret=cycle('caret',1)<.52
  const tail=[0,1,2,1,0,1,2,1,0,0,0,0][Math.floor(cycle('dog',2.4)*12)]
  const watch=localWatch(d)&&available(d,'watch')?now.getSeconds():Math.floor(cycle('watch',6)*12)
  const colon=!activeIds(d).includes('digital') || now.getSeconds()%2===0
  const second=available(d,'clock') && d.actors?.clock!==0 ? now.getSeconds():-1
  const volume=Math.round(1.5-1.5*Math.cos(2*Math.PI*cycle('speaker',3.6)))
  return {volume,dx,dy,click,blink,caret,tail,watch,second,colon,local:localWatch(d)}
}
export type Pose=ReturnType<typeof pose>
export function animatedIcons(d:Design,f:Pose,now:Date){
  return selectedIcons(d).map(item=>{
    const {id,glyph}=item
    if(id==='speaker' && d.actors?.speaker!==0){
      const b=new Bitmap(glyph[0].length,glyph.length).paste(glyph,0,0)
      if(d.volumeStyle==='meter'){
        b.fill(9,0,10,13,'clear')
        for(let i=0;i<3;i++)b.fill(11+3*i,8-2*i,2,3+2*i,i<f.volume?'ink':'light')
      }else if(f.volume<3){
        const limit=[10,13,16][f.volume]
        b.fill(limit,0,19-limit,13,'clear')
      }
      return {...item,glyph:b.glyph(false)}
    }
    if(id==='digital')return {...item,glyph:digits(localTime(now),f.colon)}
    if(id==='mac'&&f.blink)return {...item,glyph:computer(true).glyph()}
    if(!(id==='pointer'&&f.click || id==='dog'&&f.tail || id==='watch'&&(localWatch(d)||f.watch) || id==='clock'))return item
    const b=new Bitmap(glyph[0].length,glyph.length).paste(glyph,0,0)
    if(id==='dog'){
      b.fill(23,0,5,6,'clear')
      if(f.tail===1)b.path([[22,5],[23,2],[24,1],[25,2],[25,6]])
      else b.path([[22,5],[21,1],[22,0],[23,1],[25,6]])
    }else if(id==='pointer'){
      for(let y=3;y<=10;y++)b.fill(1,y,y-2,1,'clear')
    }else{
      const hand=(x:number,y:number,u:number,r:number)=>b.line(x,y,x+Math.round(Math.sin(u*2*Math.PI)*r),y-Math.round(Math.cos(u*2*Math.PI)*r))
      const [hour,minute,second]=clockHands(now)
      if(id==='watch'){
        b.line(8,7,8,12,'clear').line(8,12,12,14,'clear')
        if(localWatch(d)){
          hand(8,12,hour,3)
          hand(8,12,minute,5)
          b.dot(8+Math.round(5*Math.sin(second*2*Math.PI)),12-Math.round(5*Math.cos(second*2*Math.PI)))
        }else{
          hand(8,12,f.watch/12,5)
          hand(8,12,1/3,4)
        }
      }else{
        b.line(7,8,12,12,'clear').line(12,12,19,7,'clear').fill(11,11,3,3)
        hand(12,12,hour,6)
        hand(12,12,minute,9)
        if(f.second>=0)hand(12,12,f.second/60,10)
      }
    }
    return {...item,glyph:b.glyph(false)}
  })
}
