import type { Design, Ratio } from './design'
import { classicSequence, demoDesign } from './playlist'
import { templatePath } from './mouseTemplates'
import { regions, type Score } from './score'

export function keyframeExample(ratio:Ratio){
 const [icons,volume,write,,paint]=classicSequence(ratio)
 const sequence:Design[]=[
   {...icons,shot:12,transition:'fade',transitionSeconds:1.2},
   {...paint,shot:18,transition:'vertical',transitionSeconds:1.5,paintText:'Hello, Mac!',actionIn:.07,actionOut:.94},
   {...volume,shot:12,transition:'cut',volumeFrom:95,volumeTo:25,volumeStyle:'meter'},
   {...write,shot:18,transition:'pixel',transitionSeconds:2,text:'Macintosh Studio'}
 ]
 const key=(at:number,x:number,y:number,zoom:number)=>({at,value:{x,y,zoom}})
 const score:Score={
   move:[
     {start:0,end:7,move:'wander',ease:55,keys:[key(0,0,0,100),key(.6,-5,2,115),key(1,0,0,100)]},
     {start:7,end:34,move:'fixed',ease:80,keys:[key(0,0,0,100),key(.14,-5,-2,140),key(.23,0,0,94),key(.5,-6,0,108),key(.8,7,-4,114),key(1,0,0,102)]},
     {start:34,end:60,move:'wander',ease:35,keys:[key(0,0,0,102),key(.22,6,-8,118),key(.4,-3,0,98),key(.8,5,-5,112),key(1,0,0,100)]}
   ],
   cameraSpeed:[{start:0,end:60,keys:[{at:0,value:1},{at:.15,value:1.6},{at:.46,value:0},{at:.71,value:1.1},{at:1,value:1}]}],
   effect:[
     {start:8,end:16,effect:'wave',keys:[{at:0,value:0},{at:.22,value:38},{at:.42,value:18},{at:1,value:100}]},
     {start:40,end:44,effect:'dissolve',keys:[{at:0,value:0},{at:.5,value:54},{at:1,value:100}]}
   ],
   pointer:[{start:0,end:60,keys:[{at:0,value:'ripple'},{at:.10,value:'scatter'},{at:.2,value:'operate'},{at:1,value:'operate'}]}]
 }
 return {sequence,score}
}

// Use the same editable regions as the inspector. No demo-only playback
// code, and the original two-minute live/automatic example stays intact.
export function mouseExample(ratio:Ratio='16:9'):Design{
  const demo=demoDesign(ratio)
  const sequence=demo.sequence!.map(frame=>({...frame,shot:5,transitionSeconds:.5}))
  const pointer=regions(sequence,undefined,'pointer').map((r,i)=>{
    const kind=i===0?'click':'scene'
    const next=templatePath(sequence,undefined,r,r.start,kind)
    if(!next)return r
    if(!i){
      next.keys.forEach(k=>{k.value='ripple'})
      next.mouse!.trail=true
    }
    return next
  })
  return {...demo,sequence,score:{pointer}}
}
