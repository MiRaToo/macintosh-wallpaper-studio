import { upgrade } from './playlist'
import { hasText, usedDesign, validDesign, type Design } from './design'
import { EFFECTS, POINTERS } from './motion'
import { artworkName } from './artworkName'

const marker='<script id="art" type="application/json">'
const options=(labels:typeof EFFECTS | typeof POINTERS)=>
  Object.entries(labels).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')

export type Artwork={design:Design;elapsed:number;name?:string}

// Read only the JSON settings. Imported markup and scripts are never
// inserted in a document or executed, even in a detached frame.
export function readArtwork(source:string):Artwork | undefined {
  const start=source.indexOf(marker)
  if(start<0)return
  const end=source.indexOf('</script>',start+marker.length)
  if(end<0)return
  try {
    const {design:stored,elapsed,name}=JSON.parse(source.slice(start+marker.length,end))
    const design=upgrade(stored)
    if(!validDesign(design)||!Number.isFinite(elapsed)||elapsed<0||elapsed>1e9)return
    const title=artworkName(name)
    return {design:usedDesign(design),elapsed,...(title?{name:title}:{})}
  } catch { return }
}

export async function readArtworkFile(file:File):Promise<Artwork> {
  if(file.size>5*1024*1024) throw Error('请选择小于 5 MB 的动态网页文件。')
  const text=await file.text().catch(()=>{throw Error('无法读取文件，请重新选择。')})
  const art=readArtwork(text)
  if(!art)throw Error('无法读取这个文件。请选择由壁纸工坊导出的动态网页（.html）。')
  return art
}

// Keep only the assets the animation needs. Text is data, never HTML.
export function standaloneDocument(design: Design,elapsed:number,player:string,name?:string) {
  const filtered=usedDesign(design)
  if(!hasText(design)) filtered.text=''
  const title=artworkName(name)
  const escaped=(title||'Macintosh · 动态壁纸').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
  const settings=JSON.stringify({design:filtered,elapsed,name:title||undefined}).replace(/</g,'\\u003c')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaped}</title>
<style>
*{box-sizing:border-box;margin:0}
body{background:#141416;overflow:hidden;color:white;font:500 14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}
canvas{width:100vw;height:100vh;height:100dvh;display:block;touch-action:none}
#controls{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;width:max-content;gap:5px;padding:6px;border:1px solid #ffffff32;border-radius:22px;background:#17171ed9;box-shadow:0 4px 24px #14142224;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);transition:opacity .2s;user-select:none}
body:not(.awake){cursor:none}
body:not(.awake) #controls{opacity:0;pointer-events:none}
#controls[hidden]{display:none}
button,select,input{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
button,select{height:40px;border:none;background:none;border-radius:15px}
button{display:grid;place-items:center;min-width:40px}
button[hidden],svg[hidden]{display:none}
button:hover,select:hover{background:#ffffff20}
:focus-visible{outline:2px solid white;outline-offset:1px}
svg{display:block;pointer-events:none;width:18px;height:18px}
.rate{display:flex;align-items:center;gap:6px}
#speed{width:clamp(88px,18vw,146px);accent-color:white;height:36px}
#rate{width:54px;font-variant-numeric:tabular-nums}
.choices{display:flex;gap:4px;border-left:1px solid #ffffff38;padding-left:5px}
.choices label{position:relative}
select{appearance:none;-webkit-appearance:none;padding:0 23px 0 32px;min-width:118px}
option{color:#17171e;background:white}
.choices svg{position:absolute;top:11px;left:8px}
.choices label:after{content:"";position:absolute;width:5px;height:5px;right:10px;top:15px;transform:rotate(45deg);border:solid currentColor;border-width:0 1.5px 1.5px 0;pointer-events:none}
#lens{width:88px;height:34px;accent-color:white}
.camera-rate{font-size:12px;gap:4px;padding:0 8px;font-variant-numeric:tabular-nums}
.camera-rate output{min-width:38px}
@media(max-width:790px){
  .camera-rate{order:2;flex-basis:100%;justify-content:center}
  #lens{flex:1}
  #controls{width:min(320px,calc(100vw - 16px));flex-wrap:wrap;padding:6px 8px;gap:3px}
  .rate{flex:1;min-width:0}.rate input#speed{width:0;flex:1;min-width:0}
  .choices{order:1;justify-content:space-evenly;flex-basis:100%;padding:2px 0 0;border:none;border-top:1px solid #ffffff38}
}
@media(max-height:340px){#controls{bottom:6px}}
@media(prefers-reduced-motion:reduce){#controls{transition:none}}
</style></head>
<body>
<canvas role="img" aria-label="动态壁纸。空格键暂停或播放，双击或按 F 全屏。按左右方括号键减速或加速，按 0 恢复原速。"></canvas>
<div id="controls" role="group" aria-label="屏保播放控制">
  <button id="play" aria-keyshortcuts="Space" aria-label="暂停" title="暂停（空格）">
    <svg id="pause-symbol" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="4" height="14" rx="1"/><rect x="11" y="2" width="4" height="14" rx="1"/></svg>
    <svg id="play-symbol" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true" hidden><path d="M4 2L16 9L4 16Z"/></svg>
  </button>
  <div class="rate">
    <input id="speed" type="range" min="0.25" max="4" step="0.25" aria-label="播放速度" title="播放速度（[ 减速，] 加速）" aria-keyshortcuts="[ ]">
    <button id="rate" aria-label="恢复 1 倍速" title="恢复 1 倍速（0）" aria-keyshortcuts="0"></button>
  </div>
  <label class="rate camera-rate">镜头<input id="lens" type="range" min="0" max="4" step="0.05" aria-label="镜头速度" title="镜头速度，设为 0 固定镜头"><output id="lens-rate" for="lens"></output></label>
  <div class="choices">
    <label>
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 2L17 9L11 11L9 17Z"/></svg>
      <select id="pointer" aria-label="鼠标互动" title="鼠标互动">${options(POINTERS)}</select>
    </label>
    <label>
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 3L10 9L16 11L10 13L8 19L6 13L1 11L6 9Z M16 1V7M13 4H19"/></svg>
      <select id="effect" aria-label="画面特效" title="画面特效">${options(EFFECTS)}</select>
    </label>
  </div>
  <button id="fullscreen" aria-label="全屏" title="全屏（F）" aria-keyshortcuts="F">
    <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 6V2H6M12 2H16V6M16 12V16H12M6 16H2V12"/></svg>
  </button>
</div>
${marker}${settings}</script>
<script>${player.replace(/<\\?\/script/gi,'<\\/script')}</script></body></html>`
}
