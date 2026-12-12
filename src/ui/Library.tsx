import { useState } from 'react'
import { Check, Pencil } from 'lucide-react'
import { Modal, Pixel } from './parts'
import { BUILT_INS, type PixelIcon } from '../art/icons'
import { activeIds, addToPosition, elementOptions, findIcon, removeFromPosition, selectionPatch, substitute, type Design } from '../art/design'
import { type Edit } from '../state'
import PixelEditor from './PixelEditor'

type Props = { design: Design; id?: string; edit:Edit; close:()=>void }
export default function Library({design:d,id,edit,close}:Props) {
  const active=activeIds(d)
  const o=elementOptions(d.layout,active.length)
  const [mode,show]=useState<'choose'|'draw'|'replace'>(id?'draw':'choose')
  const [group,filter]=useState('全部')
  const [ids,choose]=useState(active)
  const custom=d.custom
  const [source,setSource]=useState<PixelIcon|undefined>(id?findIcon(d,id):undefined)
  const pool=[...custom,...BUILT_INS]
  const options=group==='全部'?pool:pool.filter(i=>i.group===group)
  const single=mode==='replace'&&source
  const adding=!source && !o.free
  const position=o.positions[source?active.indexOf(source.id):active.length]
  const removal=source && removeFromPosition(d,source.id)
  const suffix=position?' · '+position:''
  if(adding && !o.canAdd)return null
  function apply(next:string[],own=custom) {
    if(!next.length || new Set(next).size!==next.length)return
    if(!o.free) {
      const patch=addToPosition(d,next[0])
      if(patch) {edit({...patch,custom:own});close()}
      return
    }
    const fresh=next.filter(i=>!active.includes(i))
    const changes:Partial<Design>={...selectionPatch(d,next),custom:own}
    if(fresh.length) {
      changes.ids=[...fresh,...next.filter(i=>d.ids.includes(i))]
      changes.x=0; changes.y=0
    }
    edit(changes);close()
  }
  function update(item:PixelIcon,hero=false) {
    const own=item.group==='自制'?[item,...custom.filter(c=>c.id!==item.id)]:custom
    if(!source) return apply([item.id,...ids],own)
    if(hero && (o.free||d.layout==='focus')) {
      const next=o.free?[item.id,...ids.filter(i=>i!==source.id)]:
        d.ids.map(current=>current===source.id?ids[0]:current===ids[0]?item.id:current)
      edit({ids:next,custom:own,x:0,y:0,slots:{},offsets:{}})
    } else if(o.free && item.lettering && source.id===item.id && !d.slots?.[item.id]) {
      // A freely added initial can grow into a word. Don't give it a
      // permanent replacement slot with the width of the original letter.
      edit({custom:own})
    } else if(item!==source) {
      edit({...substitute(d,source.id,item.id),custom:own})
    }
    close()
  }
  function toggle(item:PixelIcon) {
    if(single||adding) return update(item)
    choose(s=>s.includes(item.id)?s.filter(k=>k!==item.id):[...s,item.id])
  }
  const title=(mode==='draw' ? (source?'编辑图案':'自制图案') : single?'替换「'+single.name+'」':adding?'添加图案':'图案库')+suffix
  return <Modal title={title} open close={close} className={'library '+(mode==='draw'?'drawing':'')}>
    {mode==='draw' ?
      <PixelEditor source={source} cancel={id?close:()=>{show('choose');setSource(undefined)}} complete={update}
        canPromote={!!source && (o.free||d.layout==='focus') && (source.id!==active[0]||o.free&&!!d.slots?.[source.id])}
        swap={()=>show('replace')} remove={removal?()=>{edit(removal); close()}:undefined}/>
      : <>
        <div className="library-top">
          <div className="filter-buttons">
            {['全部','电脑','生活','自然','符号','自制'].map(name=><button key={name} aria-pressed={name===group} onClick={()=>filter(name)}>{name}</button>)}
          </div>
          <button className="button secondary create-icon" onClick={()=>{if(!single)setSource(undefined);show('draw')}}>
            <Pencil size={15}/>{single?'编辑图案':'自制图案'}
          </button>
        </div>
        <div className="dialog-scroll library-scroll">
          {options.length===0 ? <div className="empty-state">
            <Pencil size={30}/><h3>在这里找到自己的图案</h3><p>选择「{single?'编辑图案':'自制图案'}」，绘制像素、输入文字或导入本地图片。</p>
          </div> :
          <div className="library-grid">
            {options.map(icon=>{
              const checked=ids.includes(icon.id)
              return <button className="library-icon" aria-pressed={checked} key={icon.id}
                disabled={(!!single||adding)&&checked} onClick={()=>toggle(icon)}>
                <Pixel glyph={icon.glyph} size={32}/>
                <span>{icon.name}</span>
                {checked&&<i><Check size={11} strokeWidth={3}/></i>}
              </button>
            })}
          </div>}
        </div>
        <div className="dialog-footer">
          {single ? <>
            <span className="muted">选择一个新图案进行替换</span>
            <button className="button secondary" onClick={()=>show('draw')}>返回</button>
          </> : adding ? <>
            <span className="muted">选择 1 个图案填入「{position}」</span>
            <button className="button secondary" onClick={close}>取消</button>
          </> : <>
            <div className="selection"><span>已选 {ids.length} 个</span>
              <button className="small-link" disabled={!ids.length} onClick={()=>choose([])}>清空</button></div>
            <button className="button secondary" onClick={close}>取消</button>
            <button className="button primary" disabled={ids.length===0} onClick={()=>apply(ids)}>完成</button>
          </>}
        </div>
      </>}
  </Modal>
}
