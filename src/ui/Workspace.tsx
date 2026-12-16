import { useEffect, useState, type CSSProperties, type PointerEvent } from 'react'
import { ChevronDown, PanelsTopLeft, PanelLeft, PanelRight, RotateCcw } from 'lucide-react'
import { limit } from '../art/framing'
import { Popup, Toggle } from './parts'

const layouts={side:'左右分栏',wide:'通栏时间轴',monitor:'竖屏预览'}
type Mode=keyof typeof layouts
type Axis='width'|'height'
type Size=Record<Axis,number>
type Layout={mode:Mode;side:'left'|'right';sizes:Partial<Record<Mode,Size>>;dense:boolean;compact:boolean}
const defaults:Layout={mode:'side',side:'right',sizes:{},dense:false,compact:false}
const key='mac-studio.workspace'
function read():Layout{
  try{
    const x=JSON.parse(localStorage.getItem(key)??'null')
    if(!x)return defaults
    const sizes:Layout['sizes']={}
    const valid=(s:Size)=>s&&Number.isFinite(s.width)&&s.width>=0&&Number.isFinite(s.height)&&s.height>=0
    for(const m of Object.keys(layouts) as Mode[])if(valid(x.sizes?.[m]))sizes[m]=x.sizes[m]
    // Keep old manual dimensions available with the original full-width timeline.
    if(valid(x))sizes.wide={width:x.width,height:x.height}
    return {mode:typeof x.mode==='string'&&Object.hasOwn(layouts,x.mode)?x.mode:'side',side:x.side==='left'?'left':'right',
      sizes,dense:x.dense===true,compact:x.compact===true}
  }catch{return defaults}
}

export function useWorkspace(){
  const [layout,set]=useState(read)
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(layout))}catch{/* session only */}},[layout])
  const patch=(part:Partial<Layout>)=>set(old=>({...old,...part}))
  const {mode,sizes}=layout
  const left=layout.side==='left'
  const size=sizes[mode]??{width:0,height:0}
  function resize(axis:Axis,value:number){
    patch({sizes:{...sizes,[mode]:{...size,[axis]:value}}})
  }
  function divider(axis:Axis){
    const horizontal=axis==='height'
    const label=horizontal?(mode==='monitor'?'调整属性栏高度':'调整预览高度'):'调整属性栏宽度'
    function measure(el:HTMLElement){
      const parent=el.closest('main')!
      const pane=parent.querySelector(horizontal&&mode!=='monitor'?'.stage':'.editor')!
      const base=pane.getBoundingClientRect()[axis]
      const max=horizontal?parent.clientHeight-184:Math.min(parent.clientWidth-354,930)
      return (delta:number)=>resize(axis,Math.round(limit(base+delta*(horizontal||left?1:-1),horizontal?220:300,max)))
    }
    function start(e:PointerEvent<HTMLButtonElement>){
      if(e.button!==0||!e.isPrimary)return
      e.preventDefault()
      const el=e.currentTarget,adjust=measure(el),origin=horizontal?e.clientY:e.clientX
      el.setPointerCapture(e.pointerId)
      el.onpointermove=ev=>adjust((horizontal?ev.clientY:ev.clientX)-origin)
      el.onlostpointercapture=()=>{el.onpointermove=null;el.onlostpointercapture=null}
    }
    return <button className={'divider divider-'+axis} aria-label={label} title={label+' · 双击复位'}
      onDoubleClick={()=>resize(axis,0)} onPointerDown={start} onKeyDown={e=>{
        const direction=(horizontal?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight']).indexOf(e.key)
        if(direction===-1)return
        e.stopPropagation();e.preventDefault()
        measure(e.currentTarget)(direction?12:-12)
      }}/>
  }
  return {
    style:{'--sidebar-size':size.width?size.width+'px':undefined,'--stage-size':size.height?size.height+'px':undefined} as CSSProperties,
    className:' layout-'+mode+(left?' dock-left':'')+(layout.dense?' dense':'')+(layout.compact?' compact':'')+(size.height?' sized':''),
    dividers:<>{divider('width')}{divider('height')}</>,
    tools:<Popup label="工作区布局" className="layout-button" trigger={<><PanelsTopLeft size={16}/>工作区<ChevronDown size={13}/></>}>
      <div className="popup-body workspace-options">
        <div className="row"><strong>工作区布局</strong><button className="small-link" onClick={()=>set(defaults)}><RotateCcw size={14}/>恢复默认</button></div>
        <div className={'layout-picker'+(left?' mirror':'')}>
          {(Object.keys(layouts) as Mode[]).map(m=><button key={m} aria-pressed={m===mode} onClick={()=>patch({mode:m})}>
            <span aria-hidden="true" className={'mini-layout mini-'+m}><i/><i/><i/></span>{layouts[m]}
          </button>)}
        </div>
        <div className="binary equal">
          <button aria-pressed={left} onClick={()=>patch({side:'left'})}><PanelLeft size={15}/>属性在左</button>
          <button aria-pressed={!left} onClick={()=>patch({side:'right'})}><PanelRight size={15}/>属性在右</button>
        </div>
        <div className="row">紧凑属性<Toggle label="紧凑属性" value={layout.compact} onChange={compact=>patch({compact})}/></div>
        <div className="row">紧凑轨道<Toggle label="紧凑轨道" value={layout.dense} onChange={dense=>patch({dense})}/></div>
        <small>拖动分隔条调整大小，双击复位。每种布局单独记住尺寸。</small>
      </div>
    </Popup>
  }
}
