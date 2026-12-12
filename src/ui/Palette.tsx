import { useState } from 'react'
import { ArrowLeftRight, Check } from 'lucide-react'
import { type Design, PALETTES, type Palette as Colors } from '../art/design'
import { type Edit } from '../state'
import { Modal, Range, SaveCancel, Still, Toggle } from './parts'

function Field({label,color,set}:{label:string;color:string;set:(color:string)=>void}) {
  const [entry,setEntry]=useState<string>()
  function parse(input:string){
    const v=input.replace(/^#/,'')
    if(/^[\da-f]{6}$/i.test(v)) set('#'+v)
  }
  return <label className="hex">
    {label}
    <div className="hex-field">
      <input type="color" aria-label={label} value={color} onChange={e=>{set(e.target.value);setEntry(undefined)}}/>
      <input type="text" spellCheck={false} aria-label={label+'色值'} value={entry??color.toUpperCase()} maxLength={7}
        onChange={e=>{const s=e.target.value;setEntry(s);parse(s)}} onBlur={()=>setEntry(undefined)}
        onFocus={e=>e.currentTarget.select()} onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur()}}/>
    </div>
  </label>
}
export default function Palette({design,edit,close,elapsed}:{design:Design;edit:Edit;close:()=>void;elapsed:number}){
  const [draft,update]=useState(design)
  const change:Edit=patch=>update(d=>({...d,...patch}))
  const color=(changeSet:Partial<Colors>)=>change({spectrum:false,palette:{...draft.palette,...changeSet,name:'自定义'}})
  const p=draft.palette
  return <Modal open title="配色与质感" close={close} className="palette-dialog">
    <div className="dialog-scroll">
      <div className="palette-content">
        <Still design={draft} width={960} height={390} elapsed={elapsed}/>
        <div className="palette extended">
          {PALETTES.map(option=><button key={option.name} aria-label={option.name} title={option.name}
            className="color-dot" style={{background:'linear-gradient(155deg,'+option.light+','+option.base+')'}}
            onClick={()=>change({palette:option,spectrum:false})}>
            {option.name===p.name && !draft.spectrum && <Check size={16} color="white" strokeWidth={2.6}/>}
          </button>)}
        </div>
        <div className="color-fields">
          <Field label="背景顶部" color={p.light} set={light=>color({light})}/>
          <button className="icon-button" onClick={()=>color({light:p.base,base:p.light})} aria-label="反转渐变" title="反转渐变"><ArrowLeftRight size={15}/></button>
          <Field label="背景底部" color={p.base} set={base=>color({base})}/>
          <Field label="图案颜色" color={p.ink} set={ink=>color({ink})}/>
        </div>
        <Range label="图案浓度" value={draft.strength} min={10} max={100} unit="%" change={strength=>change({strength})}/>
        <Range label="像素间距" value={draft.gap} min={0} max={36} unit="%" change={gap=>change({gap})}/>
        <Range label="投影强度" value={draft.relief} min={0} max={100} unit="%" change={relief=>change({relief})}/>
        <div className="row"><span>光谱循环</span><Toggle value={draft.spectrum} label="光谱循环" onChange={spectrum=>change({spectrum})}/></div>
      </div>
    </div>
    <SaveCancel close={close} save={()=>{edit(draft);close()}}/>
  </Modal>
}
