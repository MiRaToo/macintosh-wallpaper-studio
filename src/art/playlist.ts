import { EMPTY, START, TRIPLE, PRESETS, period, usedDesign, playlist, preset, shotLength, type Design, type Ratio } from './design'

// Stable numbers keep old HTML, favorites and drafts readable. The gallery
// offers one of each composition instead of several scatter/color variants.
export const classic=[0,6,12,13,5,3]
export const interactive=[TRIPLE,...classic]
export const catalog=[START,EMPTY,...interactive,1,4,8,14]
// Open as the hold begins, once all three icons and labels are on screen.
export const scenePreviewStart=(d:Design)=>period(d)*(d.layout==='triple'?.8:.65)
export function sceneName(d:Design){
  return PRESETS[d.preset]?.layout===d.layout?PRESETS[d.preset].name:'自定画面'
}

export function scenePreset(index:number,ratio:Ratio='16:9'):Design{
  const d=preset(index,ratio)
  if(!classic.includes(index))return d
  const desktop=d.layout==='desktop'
  return {...d,script:true,move:'track',shot:20,angle:-22.5,size:100,pointer:'operate',effect:'off',
    ids:desktop?['mac','disk','file','folder','trash']:d.ids}
}

export function classicSequence(ratio:Ratio='16:9'){
  return classic.map(i=>scenePreset(i,ratio))
}

export function demoDesign(ratio:Ratio='16:10'){
  return usedDesign({...preset(EMPTY,ratio),sequence:classicSequence(ratio)})
}

export function asScene(d:Design):Design {
  const {sequence,solo,score,...frame}=d
  return {...frame,move:frame.move==='tour'?'track':frame.move,shot:shotLength(d),speed:1}
}

// Time zero is the middle of the opening shot. The two half-shots join
// without a cut. All other cuts happen under the pixel curtain.
export function locate(d:Design,elapsed:number){
  const frames=playlist(d)
  if(!frames)return {index:0,design:d,local:elapsed}
  const loop=frames.reduce((sum,frame)=>sum+shotLength(frame),0)
  let local=Math.round(((elapsed*d.speed+shotLength(frames[0])/2)%loop)*1e9)/1e9
  if(local>=loop)local=0
  let index=0
  while(index<frames.length-1 && local>=shotLength(frames[index])){
    local=Math.round((local-shotLength(frames[index++]))*1e9)/1e9
  }
  return {index,design:frames[index],local}
}

// Keep pans continuous across the center of a scene. Only the action
// clock wraps, while the lens follows the same path past the midpoint.
export function sceneSeconds(scene:Design,local:number){
  return (local+shotLength(scene)/2)/scene.speed
}

export function seekScene(d:Design,index:number,fraction=.5){
  const frames=playlist(d)
  if(!frames)return 0
  const i=(index+frames.length)%frames.length
  const t=frames.slice(0,i).reduce((sum,item)=>sum+shotLength(item),0)
    +shotLength(frames[i])*fraction-shotLength(frames[0])/2
  const loop=period(d)
  return (t/d.speed+loop)%loop
}

// The experimental six-shot file predates the editable sequence format.
// Its preset number overlaps the deployed centered Mac, so check the move.
export function upgrade(value:unknown):unknown{
  if(!value||typeof value!=='object'||(value as {move?:string}).move!=='story')return value
  const old=value as Design
  const frames=classicSequence(old.ratio).map(frame=>({...frame,palette:old.palette,spectrum:old.spectrum,
    text:frame.layout==='write'?old.text:frame.text}))
  const i=frames.findIndex(frame=>frame.layout===old.layout)
  const index=i<0?0:i
  frames.splice(index,1)
  const first={...old,move:'track' as const,preset:old.preset===15?0:old.preset,script:true,shot:20,speed:1}
  return {...preset(EMPTY,old.ratio),speed:old.speed,sequence:[first,...frames]}
}
