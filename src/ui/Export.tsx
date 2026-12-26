import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, Check, ChevronDown, Film, Image, MonitorPlay, Monitor } from 'lucide-react'
import { playlist, flowing, dimensions, cameraLoop, RATIOS, type Design, type Ratio } from '../art/design'
import { artworkName } from '../art/artworkName'
import { Modal, Still } from './parts'
import { exportWallpaper, macAvailable, type Kind } from '../output'

const TYPES = [
  {mode:'image', title:'静态图片', icon:Image},
  {mode:'html', title:'动态网页', icon:MonitorPlay},
  {mode:'video', title:'循环视频', icon:Film},
  {mode:'mac', title:'屏幕保护', icon:Monitor},
] as const
const SIDES = [1280,1920,2560,3840,5120]
const pixels = (r:Ratio,n:number) => dimensions(r,n).join(' × ')
type Result={ url:string;name:string;size:string }

type ExportProps={
  design:Design;close:()=>void;elapsed:number;now:number
  suggestedName:string;rememberName:(name:string)=>void
}
export default function Export({design,close,elapsed,now,suggestedName,rememberName}:ExportProps) {
  const [mode,choose]=useState<'image'|'html'|'video'|'mac'>('image')
  const [windowsSelected,selectWindows]=useState(()=>/Windows/i.test(navigator.userAgent))
  const [title,setTitle]=useState(()=>artworkName(suggestedName))
  const [format,changeFormat]=useState<'png'|'jpg'>('png')
  const [ratio,changeRatio]=useState(design.ratio)
  const [res,changeRes]=useState(3840)
  const [duration,setDuration]=useState(()=>cameraLoop(design))
  const [progress,setProgress]=useState<number>()
  const [result,done]=useState<Result>()
  const [error,fail]=useState('')
  const controller=useRef<AbortController|null>(null)
  const busy=progress!==undefined
  const kind:Kind=mode==='image'?format:mode==='mac'&&windowsSelected?'windows':mode
  const html=kind==='html', video=kind==='video', mac=kind==='mac'
  const windows=kind==='windows'
  const named=html||mac||windows
  const name=named?artworkName(title):undefined
  const missing=named&&!name
  const file=name+(html?'.html':'.zip')
  const unavailable=mac?!macAvailable:video && (typeof VideoEncoder==='undefined' || !window.isSecureContext)
  const r=named ? design.ratio:ratio
  const [w,h]=dimensions(r,860)
  const art=useMemo(()=>({...design,ratio:r}),[design,r])
  const loop=cameraLoop(design)

  useEffect(()=>()=>{
    controller.current?.abort()
    if(result) {
      const url=result.url
      window.setTimeout(()=>URL.revokeObjectURL(url),45000)
    }
  },[result])
  function clear(){
    fail('');done(undefined)
  }
  async function save(){
    if(busy||missing||unavailable)return
    const job=new AbortController()
    controller.current=job
    setProgress(0);fail('')
    try{
      const out=await exportWallpaper({design:art,elapsed,now,longSide:res,kind,duration,name},job.signal,setProgress)
      if(job.signal.aborted)return
      const url=URL.createObjectURL(out.blob)
      const link=document.createElement('a')
      link.href=url;link.download=out.name
      document.body.appendChild(link);link.click();link.remove()
      if(name){setTitle(name);rememberName(name)}
      const size=out.blob.size>1048576?(out.blob.size/1048576).toFixed(1)+' MB':Math.ceil(out.blob.size/1024)+' KB'
      done({url,name:out.name,size})
    } catch(e) {
      if(!job.signal.aborted) fail(e instanceof Error ? e.message:'导出遇到问题，请重新尝试。')
    } finally{
      setProgress(undefined);controller.current=null
    }
  }

  return <Modal title="导出壁纸" close={close} open className="export-dialog" busy={busy}>
    <div className="dialog-scroll">
      {!(result&&(mac||windows))&&<div className="export-art">
        <Still design={art} width={w} height={h} elapsed={elapsed} now={now}/>
      </div>}
      <fieldset className="export-options" disabled={busy}>
        <div className="export-types">
          {TYPES.map(t=><button key={t.mode} aria-pressed={t.mode===mode} onClick={()=>{
            if(t.mode===mode)return
            choose(t.mode);clear();changeRes(t.mode==='video'?1920:3840)
          }}><t.icon size={16}/>{t.title}</button>)}
        </div>
        {mode==='mac'&&<div className="binary" role="group" aria-label="屏保系统">
          <button aria-pressed={mac} onClick={()=>{selectWindows(false);clear()}}>macOS</button>
          <button aria-pressed={windows} onClick={()=>{selectWindows(true);clear()}}>Windows</button>
        </div>}
        {named && !unavailable && <div className="export-name">
          <div className="row">
            <label htmlFor="out-name">作品名称</label>
            <input className="text-field" type="text" id="out-name" value={title} maxLength={96}
              spellCheck={false} autoComplete="off" placeholder="例如 月夜漫游"
              aria-invalid={missing} aria-describedby="out-filename"
              onFocus={e=>e.currentTarget.select()}
              onChange={e=>{clear();setTitle(e.currentTarget.value)}}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}/>
          </div>
          <div id="out-filename" className={missing?'error':'muted'}>
            {missing?'请输入有效的作品名称':(name!==title.trim()?'将保存为 ':'')+file}
          </div>
        </div>}
        {windows?<div className="mac-instructions">
          <strong>{result?'下一步 · 导入 Windows 屏保':'Windows 屏保 · 需要 Lively Wallpaper'}</strong>
          <ol>
            <li>打开 Lively，点「添加壁纸」，拖入下载的 ZIP，无需解压。</li>
            <li>选中作品，在「设置 → 屏幕保护程序」按提示启用并设置等待时间。</li>
          </ol>
          <p>商店版需保持 Lively 后台运行。找不到屏保选项时，查看 <a target="_blank" rel="noopener noreferrer" href="https://github.com/lively-community/lively/wiki/Screen-Saver">Lively 官方设置指南 ↗</a>。使用 Wallpaper Engine 请导出「动态网页」。</p>
        </div>:mac?<div className="mac-instructions">
          {macAvailable?<><strong>{result?'下一步 · 安装或更新到 2.0':'Mac 屏保 2.0 · 安装与更新'}</strong>
          <p>插件未经 Apple 公证。请先尝试打开，仅在信任来源时允许本插件。</p>
          <ol>
            <li>解压后双击 <b>Macintosh-Studio.saver</b>，按提示安装或替换旧版。</li>
            <li>若安装或预览时提示“Apple 无法验证”，关闭提示。在一小时内打开「系统设置 → 隐私与安全性」，下拉到「安全性」，核对插件名，点<b>「仍要打开」</b>并验证身份。
            <div className="security-links">
              <a href="x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension">打开隐私与安全性 ↗</a>
              <a href="https://support.apple.com/zh-cn/102445" target="_blank" rel="noopener noreferrer">Apple 说明 ↗</a>
            </div></li>
            <li>到「系统设置 → 墙纸 → 屏幕保护程序」选 Macintosh Studio，在屏保选项点「选择动态网页…」，导入 <b>{name?name+'.html':'同包的 HTML'}</b> 并保存。</li>
          </ol>
          <p>如提示含恶意软件或已损坏，请停止安装。不安装插件也能用浏览器打开 HTML，按 F 全屏。</p></>:
          <p>此版未附带 Mac 插件。可先下载「动态网页」，在 Mac 浏览器中全屏播放。</p>}
        </div>:html ? <div className="mac-instructions web-help">
          <p>离线播放 · 全局 {design.speed}× · {playlist(design)?playlist(design)!.length+' 幕，← → 切换':'镜头 '+(design.cameraSpeed??1)+'×'}。钟表可同步播放设备的时间。按 F 全屏，空格暂停，[ 和 ] 调速。Mac 屏保选项中可导入多个网页，按名称切换。</p>
          <p><a href="https://docs.wallpaperengine.io/en/web/first/gettingstarted.html" target="_blank" rel="noopener noreferrer">Wallpaper Engine ↗</a>　将 HTML 单独放进新文件夹，拖到编辑器的「创建壁纸」并保存。要用作屏保，在「已安装」菜单选择「配置屏幕保护程序」。</p>
          <p><b>Lively Wallpaper</b>　点「添加壁纸」拖入 HTML，或在「屏幕保护 → Windows」下载专用 ZIP。其他支持本地网页的软件可选择此 HTML 作为入口。</p>
        </div> : <>
          <div className="row">
            <label htmlFor="out-ratio">画面比例</label>
            <span className="select-wrap"><select id="out-ratio" value={ratio} onChange={e=>{clear();changeRatio(e.target.value as Ratio)}}>
              {Object.keys(RATIOS).map(a=><option key={a} value={a}>{a}</option>)}
            </select><ChevronDown size={15}/></span>
          </div>
          <div className="row">
            <label htmlFor="out-size">分辨率</label>
            <span className="select-wrap"><select id="out-size" value={res} onChange={e=>{clear();changeRes(Number(e.target.value))}}>
              {SIDES.filter(n=>video?n<=3840:n>=1920).map(n=><option key={n} value={n}>{pixels(r,n)}{n===3840?'  ·  4K':n===5120?'  ·  5K':''}</option>)}
            </select><ChevronDown size={15}/></span>
          </div>
          {video ? <>
            <div className="row">
              <label htmlFor="out-duration">循环时长</label>
              <span className="select-wrap"><select id="out-duration" value={duration} onChange={e=>{clear();setDuration(Number(e.target.value))}}>
                {Array.from(new Set(playlist(design)||design.move==='tour'?[30,60,loop]:[8,16,32,loop])).map(s=><option key={s} value={s}>{Number(s.toFixed(1))} 秒{s===loop?' · 原速':''}</option>)}
              </select><ChevronDown size={15}/></span>
            </div>
            <p className={unavailable?'error':'muted'}>{unavailable?'当前浏览器无法编码视频。可以导出动态网页，或使用支持 WebCodecs 的浏览器。':
              '30 帧/秒，优先生成 MP4。原速保留当前倍速，其他时长会将一整圈动画调整到所选秒数。视频不含实时鼠标互动。'+(flowing(design)&&design.layout!=='triple'&&!playlist(design)&&!design.script?'视频沿所选方向往返，确保首尾衔接。':'')+(playlist(design)?.some(f=>f.layout==='time'||f.ids.some(id=>['watch','clock','digital'].includes(id)))||design.layout==='time'||design.move==='tour'||design.ids.some(id=>['watch','clock','digital'].includes(id))?'循环视频中的时钟固定在当前时刻。':'')}</p>
          </> : <div className="row">
            <span>文件格式</span>
            <div className="binary">
              {(['png','jpg'] as const).map(f=><button key={f} aria-pressed={format===f} onClick={()=>{clear();changeFormat(f)}}>{f.toUpperCase()}</button>)}
            </div>
          </div>}
        </>}
      </fieldset>
      {busy && video && <div className="encoding"><div className="row"><span>正在生成视频</span><span>{Math.floor(progress*100)}%</span></div>
        <progress aria-label="编码进度" max="1" value={progress}/></div>}
      {error && <p className="error export-error" role="alert">{error}</p>}
    </div>
    <div className="dialog-footer">
      {busy && video ? <button className="button secondary" onClick={()=>controller.current?.abort()}>取消生成</button> :
        result ? <>
          <div className="ready" role="status"><Check size={17}/>已生成 {result.name.split('.').pop()?.toUpperCase()} · {result.size}</div>
          <a href={result.url} download={result.name} className="small-link">重新下载</a>
          <button className="button primary" onClick={close}>完成</button>
        </> :
        <button className="button primary download" disabled={busy||unavailable||missing} onClick={save}>
          <ArrowDownToLine size={17}/>{busy?'正在生成…':'下载'+(windows?' Windows 屏保包':mac?' Mac 屏保包':html?'动态网页':video?'循环视频':'壁纸')}
        </button>}
    </div>
  </Modal>
}
