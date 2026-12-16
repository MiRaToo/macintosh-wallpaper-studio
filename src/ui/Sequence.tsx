import { useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, Plus, Trash2, Clapperboard } from 'lucide-react'
import { reorder } from '../art/timeline'
import { activeIds, period, playlist, type Design } from '../art/design'
import { asScene, catalog, classicSequence, sceneName, scenePreset } from '../art/playlist'
import { Modal, Still } from './parts'
import ClipEditor, { type Transport, type Update } from './ClipEditor'
import Gallery from './Gallery'
import type { Saved } from '../state'

type Props={
  transport:Transport; example:()=>void;
  onPicking:(picking:boolean)=>void; program:Design; index:number; saved:Saved[]
  update:Update
  solo:()=>void; selectPreset:(n:number)=>void
}
export default function Sequence({transport,example,onPicking,program,index,saved,update,solo,selectPreset}:Props){
  const [picker,setPicker]=useState<'add'|'replace'|null>(null)
  function show(value:typeof picker){
    onPicking(!!value)
    setPicker(value)
  }
  const frames=playlist(program)
  const active=frames?.[index]
  const classic=()=>update(classicSequence(program.ratio),0,undefined,undefined,true)
  const demo=<button className="small-link" onClick={example} title="打开一分钟四轨示例，可撤销">跨幕示例</button>
  const current=()=>update([...(program.sequence??[]),asScene(program)],program.sequence?.length??0)
  const full=(program.sequence?.length??0)>=24
  return <section className="arrangement">
    <div className="mode-row">
      <div className="binary equal sequence-tabs" role="group" aria-label="创作模式">
        <button aria-pressed={!frames} onClick={()=>{if(frames)solo()}}>单幕预设</button>
        <button aria-pressed={!!frames} onClick={()=>{if(!frames)program.sequence?update(program.sequence,0):current()}}>
          轮播编排{program.sequence?' · '+program.sequence.length:''}</button>
      </div>
      {!frames&&<div className="sequence-start">
        <button className="small-link" disabled={full} onClick={current}><Plus size={14}/>加入编排</button>
        <button className="small-link" onClick={classic}><Clapperboard size={15}/>六幕示例</button>{demo}
      </div>}
      {frames&&<small>{frames.length} 幕 · 播放 {Number(period(program).toFixed(1))} 秒</small>}
    </div>
    {!frames?<Gallery selected={program.preset} select={selectPreset} count={activeIds(program).length}/>:active&&<>
      <div className="scene-head">
        <button className="small-link" disabled={full} onClick={()=>show('add')}><Plus size={15}/>添加预设</button>
        <button className="small-link" onClick={classic}>六幕示例</button>{demo}
        <div className="scene-tools">
          {([-1,1] as const).map(step=>{
            const next=index+step, label=step<0?'前移':'后移'
            return <button key={step} disabled={!frames[next]} title={label} aria-label={label} onClick={()=>{
              update(reorder(frames,index,next),next)
            }}>{step<0?<ArrowLeft/>:<ArrowRight/>}</button>
          })}
          <button onClick={()=>show('replace')}>替换</button>
          <button title="复制本幕" aria-label="复制本幕" disabled={full} onClick={()=>{
            const list=frames.slice()
            list.splice(index+1,0,{...active})
            update(list,index+1)
          }}><Copy/></button>
          <button title="移除本幕" aria-label="移除本幕" disabled={frames.length===1}
            onClick={()=>update(frames.filter((_,i)=>i!==index),Math.min(frames.length-2,index))}><Trash2/></button>
        </div>
      </div>
      <ClipEditor {...transport} program={program} frames={frames} index={index} update={update}/>
      {picker&&<Modal title={picker==='add'?'添加到末尾':'替换第 '+(index+1)+' 幕'} open close={()=>show(null)} className="collection-modal">
        <div className="dialog-scroll scene-picker">
          {[...catalog.map(i=>({design:scenePreset(i,program.ratio),name:''})),...saved.filter(s=>!playlist(s.design))].map(({design,name},i)=>
            <button key={i} onClick={()=>{
              const next=frames.slice(),at=picker==='add'?frames.length:index
              next[at]=asScene({...design,ratio:program.ratio})
              update(next,at)
              show(null)
            }}><span className="thumbnail"><Still design={design} height={238}/></span>
            <span>{name?'收藏 · '+name:sceneName(design)}</span></button>)}
        </div>
      </Modal>}
    </>}
  </section>
}
