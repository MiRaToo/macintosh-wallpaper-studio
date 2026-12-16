import { useState } from 'react'
import { Elements } from './MotionControls'
import { ArrowLeftRight, Check, LockKeyhole, Pencil } from 'lucide-react'
import { LiveIcons } from './LiveIcons'
import { isDynamic } from '../art/actors'
import { Modal, Pixel } from './parts'
import { BUILT_INS, type PixelIcon } from '../art/icons'
import { activeIds, addToPosition, elementOptions, findIcon, removeFromPosition, selectionPatch, substitute, type Design } from '../art/design'
import { type Edit } from '../state'
import PixelEditor from './PixelEditor'

type Props = { dynamic?:boolean; design: Design; id?: string; edit:Edit; close:()=>void }
export default function Library({design:d,id,edit,close,dynamic}:Props) {
  const active=activeIds(d)
  const o=elementOptions(d.layout,active.length)
  const locked=!!id&&isDynamic(id)
  const [mode,show]=useState<'choose'|'draw'|'replace'|'motion'>(locked?'motion':id?'draw':'choose')
  const [draft,adjust]=useState<Partial<Design>>({})
  const [live,setLive]=useState(dynamic??(id?isDynamic(id):true))
  const [group,filter]=useState('全部')
  const [ids,choose]=useState(active)
  const custom=d.custom
  const [source,setSource]=useState<PixelIcon|undefined>(id?findIcon(d,id):undefined)
  const pool=[...custom,...BUILT_INS]
  const dynamicItems=pool.filter(item=>isDynamic(item.id))
  const staticItems=pool.filter(item=>!isDynamic(item.id))
  const options=live?dynamicItems:staticItems.filter(i=>group==='全部'||i.group===group)
  const plain=d.layout==='plain'
  const single=mode==='replace'&&source
  const adding=!source && !o.free
  const position=o.positions[source?active.indexOf(source.id):active.length]
  const removal=source && removeFromPosition(d,source.id)
  const suffix=position?' · '+position:''
  if(adding && !o.canAdd)return null
  function apply(next:string[],own=custom) {
    if((!next.length&&!plain) || new Set(next).size!==next.length)return
    if(!o.free) {
      const patch=addToPosition(d,next[0])
      if(patch) {edit({...patch,custom:own});close()}
      return
    }
    const fresh=next.filter(i=>!active.includes(i))
    const changes:Partial<Design>={...selectionPatch(d,next),custom:own}
    if(fresh.length&&!plain) {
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
      edit({...draft,ids:next,custom:own,x:0,y:0,slots:{},offsets:{}})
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
  function tile(icon:PixelIcon,preview:React.ReactNode){
    const checked=ids.includes(icon.id)
    return <button className="library-icon" aria-pressed={checked} key={icon.id}
      disabled={(!!single||adding)&&checked} onClick={()=>toggle(icon)}>
      {preview}<span>{icon.name}</span>
      {checked&&<i><Check size={11} strokeWidth={3}/></i>}
    </button>
  }
  if(locked && source && mode!=='replace'){
    const preview:Design={...d,...draft,layout:'plain',ids:[source.id],positionCount:undefined}
    return <Modal title={source.name+' · 动作设置'} open close={close} className="actor-dialog">
      <div className="dialog-scroll">
        <div className="actor-art" style={{background:'linear-gradient(155deg,'+d.palette.light+','+d.palette.base+')',color:d.palette.ink}}>
          <LiveIcons design={preview}>{render=>render(source.id)}</LiveIcons>
        </div>
        <div className="motion-panel actor-form">
          <Elements design={preview} only={source.id} change={patch=>adjust(last=>({...last,...patch}))}/>
          <div className="row">
            <div className="lock-info"><LockKeyhole size={13}/>动态图案的像素已锁定</div>
            {!plain&&(o.free||d.layout==='focus')&&(source.id!==active[0]||o.free&&!!d.slots?.[source.id])&&
              <button className="small-link" onClick={()=>update(source,true)}>设为主图</button>}
          </div>
        </div>
      </div>
      <div className="dialog-footer">
        {removal&&<button className="small-link danger" onClick={()=>{edit(removal);close()}}>移除图案</button>}
        <span className="filler"/>
        <button className="button secondary" onClick={()=>show('replace')}><ArrowLeftRight size={15}/>替换图案</button>
        <button className="button primary" onClick={()=>{edit(draft);close()}}>完成</button>
      </div>
    </Modal>
  }
  const title=(mode==='draw' ? (source?'编辑图案':'自制图案') : single?'替换「'+single.name+'」':adding?'添加图案':'图案库')+suffix
  return <Modal title={title} open close={close} className={'library '+(mode==='draw'?'drawing':'')}>
    {mode==='draw' ?
      <PixelEditor source={source} cancel={id?close:()=>{show('choose');setSource(undefined)}} complete={update}
        canPromote={!plain && !!source && (o.free||d.layout==='focus') && (source.id!==active[0]||o.free&&!!d.slots?.[source.id])}
        swap={()=>show('replace')} remove={removal?()=>{edit(removal); close()}:undefined}/>
      : <>
        <div className="library-top">
          <div className="binary library-kinds" role="group" aria-label="图案分组">
            <button aria-pressed={live} onClick={()=>setLive(true)}>动态图案<small>{dynamicItems.length}</small></button>
            <button aria-pressed={!live} onClick={()=>setLive(false)}>静态图案<small>{staticItems.length}</small></button>
          </div>
          {!locked&&<button className="button secondary create-icon" onClick={()=>{if(!single)setSource(undefined);show('draw')}}>
            <Pencil size={15}/>{single?'编辑图案':'自制图案'}
          </button>}
        </div>
        <div className="dialog-scroll library-scroll" key={String(live)}>
          {live?<p className="library-caption">时钟、手表和数字时间可跟随本机时间。添加后点按图案调整动作。</p>:<div className="filter-buttons">
            {['全部','电脑','生活','自然','符号','自制'].map(name=><button key={name} aria-pressed={name===group} onClick={()=>filter(name)}>{name}</button>)}
          </div>}
          {options.length===0 ? <div className="empty-state">
            <Pencil size={30}/><h3>还没有自制图案</h3><p>{locked?'可从图案库创建静态图案。':'绘制像素、输入文字或导入本地图片，制作静态图案。'}</p>
          </div> :
          live?<LiveIcons>{render=><div className="library-grid live-grid">
            {options.map(icon=>tile(icon,render(icon.id)))}
          </div>}</LiveIcons>:<div className="library-grid">
            {options.map(icon=>tile(icon,<Pixel glyph={icon.glyph} size={32}/>))}
          </div>}
        </div>
        <div className="dialog-footer">
          {single ? <>
            <span className="muted">选择一个新图案进行替换</span>
            <button className="button secondary" onClick={()=>show(locked?'motion':'draw')}>返回</button>
          </> : adding ? <>
            <span className="muted">选择 1 个图案填入「{position}」</span>
            <button className="button secondary" onClick={close}>取消</button>
          </> : <>
            <div className="selection"><span>已选 {ids.length} 个</span>
              <button className="small-link" disabled={!ids.length} onClick={()=>choose([])}>清空</button></div>
            <button className="button secondary" onClick={close}>取消</button>
            <button className="button primary" disabled={!plain&&ids.length===0} onClick={()=>apply(ids)}>完成</button>
          </>}
        </div>
      </>}
  </Modal>
}
