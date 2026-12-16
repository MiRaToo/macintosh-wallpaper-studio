import { useEffect, useState, type CSSProperties, type PointerEvent } from 'react'
import { PanelsTopLeft, PanelLeft, PanelRight, RotateCcw } from 'lucide-react'
import { limit } from '../art/framing'
import { Popup, Toggle } from './parts'

type Layout={side:'left'|'right';width:number;height:number;dense:boolean}
const defaults:Layout={side:'right',width:0,height:0,dense:false}
const key='mac-studio.workspace'
function read():Layout{
  try{
    const x=JSON.parse(localStorage.getItem(key)??'null')
    if(x&&['left','right'].includes(x.side)&&Number.isFinite(x.width)&&Number.isFinite(x.height)&&typeof x.dense==='boolean')return x
  }catch{/* optional browser storage */}
  return defaults
}
export function useWorkspace(){
  const [layout,set]=useState(read)
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(layout))}catch{/* session only */}},[layout])
  const patch=(part:Partial<Layout>)=>set(old=>({...old,...part}))
  const left=layout.side==='left'
  function adjust(axis:'width'|'height',base:number,delta:number){
    patch({[axis]:Math.round(axis==='width'?limit(base+delta*(left?1:-1),292,560):limit(base+delta,230,innerHeight*.82))})
  }
  function divider(axis:'width'|'height'){
    const horizontal=axis==='height'
    const label=horizontal?'调整预览高度':'调整属性栏宽度'
    const size=(el:HTMLElement)=>el.closest('main')!.querySelector('.editor')!.getBoundingClientRect()[axis]
    function start(e:PointerEvent<HTMLButtonElement>){
      if(e.button!==0)return
      e.preventDefault()
      const el=e.currentTarget,base=size(el),origin=horizontal?e.clientY:e.clientX
      el.setPointerCapture(e.pointerId)
      el.onpointermove=ev=>adjust(axis,base,(horizontal?ev.clientY:ev.clientX)-origin)
      el.onlostpointercapture=()=>{el.onpointermove=null;el.onlostpointercapture=null}
    }
    return <button className={'divider divider-'+axis} aria-label={label} title={label+' · 双击复位'}
      onDoubleClick={()=>patch({[axis]:0})} onPointerDown={start} onKeyDown={e=>{
        const direction=(horizontal?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight']).indexOf(e.key)
        if(direction===-1)return
        e.stopPropagation();e.preventDefault()
        adjust(axis,size(e.currentTarget),direction?12:-12)
      }}/>
  }
  return {
    style:{'--sidebar-size':layout.width?layout.width+'px':undefined,'--stage-size':layout.height?layout.height+'px':undefined} as CSSProperties,
    className:(left?' dock-left':'')+(layout.dense?' dense':''),
    dividers:<>{divider('width')}{divider('height')}</>,
    tools:<Popup label="工作区布局" className="layout-button" trigger={<><PanelsTopLeft size={15}/>工作区</>}>
      <div className="popup-body workspace-options">
        <div className="row"><strong>工作区布局</strong><button className="small-link" onClick={()=>set(defaults)}><RotateCcw size={14}/>恢复默认</button></div>
        <div className="binary equal">
          <button aria-pressed={left} onClick={()=>patch({side:'left'})}><PanelLeft size={15}/>属性在左</button>
          <button aria-pressed={!left} onClick={()=>patch({side:'right'})}><PanelRight size={15}/>属性在右</button>
        </div>
        <div className="row">紧凑轨道<Toggle label="紧凑轨道" value={layout.dense} onChange={dense=>patch({dense})}/></div>
        <small>拖动预览区旁边或下方的分隔条调整大小。双击分隔条复位。布局保存在这台设备上。</small>
      </div>
    </Popup>
  }
}
