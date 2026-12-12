import { useRef, useState } from 'react'
import { FileUp, Heart, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { type Saved } from '../state'
import { readArtworkFile, type Artwork } from '../art/document'
import { dimensions } from '../art/design'
import { Still, Modal } from './parts'

export default function Collection({items,close,open,remove}:{
  items:Saved[];close:()=>void;open:(item:Artwork)=>void;remove:(item:Saved)=>void
}){
  const file=useRef<HTMLInputElement>(null)
  const [error,fail]=useState('')
  async function load(source?:File) {
    if(!source)return
    fail('')
    try {
      open(await readArtworkFile(source))
      toast.success('已载入设计，点按播放可继续预览')
    } catch(e) {fail(e instanceof Error ? e.message:'无法读取文件，请重新选择。')}
  }
  return <Modal open title="我的收藏" className="collection-modal" close={close}>
    <div className="dialog-scroll">
      {items.length>0 ? <div className="collection-grid">
        {items.map(s=>{
          const [w,h]=dimensions(s.design.ratio,440)
          return <div className="saved-item" key={s.id}>
            <button onClick={()=>open(s)} aria-label={'载入'+s.name}>
              <div className="saved-preview" style={{backgroundColor:s.design.palette.base+'26'}}>
                <Still design={s.design} elapsed={s.elapsed} width={w} height={h}/>
              </div>
              <span>{s.name}</span><small>{s.design.ratio}</small>
            </button>
            <button className="remove-item" onClick={()=>remove(s)} aria-label={'移除'+s.name} title="移除收藏"><Trash2 size={16}/></button>
          </div>
        })}
      </div> : <div className="empty-state">
        <Heart size={34} strokeWidth={1.5}/>
        <h3>还没有收藏的壁纸</h3>
        <p>点按预览右下角的爱心，保存当前设计。<br/>也可以导入工坊生成的动态网页，继续编辑。</p>
      </div>}
      {error && <p role="alert" className="error import-error">{error}</p>}
    </div>
    <div className="dialog-footer">
      <span className="muted">{items.length} 个收藏，保存在当前浏览器中</span>
      <input type="file" accept=".html,text/html" ref={file} hidden
        onChange={e=>{load(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
      <button className="button secondary" onClick={()=>file.current?.click()}><FileUp size={16}/>导入动态网页</button>
    </div>
  </Modal>
}
