import { Heart, Download, Undo2, Redo2, Zap } from 'lucide-react'
import { type Glyph, sprite } from '../art/bitmap'

// Small bitmap lettering specifically for the studio masthead.
const logoLetters: Glyph[] = [
  sprite(`##......## ###....### ####..#### ##.####.## ##..##..## ##......## ##......## ##......## ##......## ##......## ##......## ##......##`),
  sprite(`....... ....... ....... .#####. .....## .....## .###### ##...## ##...## ##...## ##..### .###.##`),
  sprite(`...... ...... ...... .##### ##.... ##.... ##.... ##.... ##.... ##.... ##.... .#####`),
  sprite(`## ## .. ## ## ## ## ## ## ## ## ##`),
  sprite(`....... ....... ....... ##.###. ###..## ##...## ##...## ##...## ##...## ##...## ##...## ##...##`),
  sprite(`...... ..##.. ..##.. ###### ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ...###`),
  sprite(`....... ....... ....... .#####. ##...## ##...## ##...## ##...## ##...## ##...## ##...## .#####.`),
  sprite(`...... ...... ...... .##### ##.... ##.... .###.. ...##. ....## ....## ....## #####.`),
  sprite(`##..... ##..... ##..... ##.###. ###..## ##...## ##...## ##...## ##...## ##...## ##...## ##...##`),
]
let width = 0
const word = logoLetters.map(rows=>{
  const path = rows.map((row,y)=>Array.from(row).map((v,x)=>v==='#'?'M'+(x+width)+' '+y+'h1v1h-1z':'').join('')).join('')
  width+=rows[0].length+1.5
  return path
}).join('')
export function Logo(){
  return <div className="brand">
    <svg className="computer-mark" viewBox="0 0 28 32" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M2 0H26V1H27V2H28V27H27V31H26V32H2V31H1V27H0V2H1V1H2ZM2 2v23h24V2Zm1 25v3h22v-3Z"/>
      <path fillRule="evenodd" d="M5 4H23V5H24V17H23V18H5V17H4V5H5ZM6 6V16H22V6ZM17 21H24V23H17Z"/>
      <path d="M8 8H10V10H8ZM18 8H20V10H18ZM14 8H15V12H13V11H14ZM10 12H11V13H17V12H18V13H17V14H11V13H10Z"/>
      <path fill="#72b545" d="M4 20h2v3H4z"/><path fill="#ffb62a" d="M6 20h2v3H6z"/><path fill="#f35d41" d="M8 20h2v3H8z"/><path fill="#9964d9" d="M10 20h2v3h-2z"/><path fill="#4b9beb" d="M12 20h2v3h-2z"/>
    </svg>
    <h1>
      <svg aria-label="Macintosh" role="img" viewBox={'0 0 '+(width-1.5)+' 12'} fill="currentColor" className="wordmark"><path d={word}/></svg>
      <span>壁纸工坊</span>
    </h1>
  </div>
}
type Props = {
  workspace:React.ReactNode
  undo:()=>void;redo:()=>void;canUndo:boolean;canRedo:boolean;collection:()=>void;exportWallpaper:()=>void
}
export default function Header(p:Props) {
  return <header className="topbar">
    <div className="container bar-inner">
      <Logo/>
      <nav className="studio-links" aria-label="项目与支持">
        <a href="https://github.com/MiRaToo/macintosh-wallpaper-studio" target="_blank" rel="noopener noreferrer" aria-label="GitHub 项目仓库（新标签页打开）" title="在 GitHub 查看源码">
          <svg viewBox="0 0 24 24" fill="currentColor" width="19" height="19" aria-hidden="true">
            <path d="M12 .65a11.65 11.65 0 0 0-3.68 22.7c.58.11.8-.25.8-.56v-2.18c-3.26.7-3.94-1.39-3.94-1.39-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.7.08-.7 1.17.08 1.79 1.2 1.79 1.2 1.04 1.8 2.73 1.28 3.4.98.11-.76.41-1.28.75-1.58-2.6-.3-5.33-1.3-5.33-5.77 0-1.28.46-2.33 1.2-3.15-.12-.3-.52-1.49.12-3.1 0 0 .98-.32 3.2 1.19a11 11 0 0 1 5.84 0c2.22-1.51 3.2-1.19 3.2-1.19.64 1.61.24 2.8.12 3.1.75.82 1.2 1.87 1.2 3.15 0 4.48-2.74 5.47-5.34 5.76.42.37.79 1.08.79 2.18v3.2c0 .31.21.67.8.56A11.65 11.65 0 0 0 12 .65Z"/>
          </svg>
          <span>GitHub</span>
        </a>
        <a href="https://afdian.com/a/mirato" target="_blank" rel="noopener noreferrer" aria-label="爱发电，支持作者（新标签页打开）" title="在爱发电支持作者">
          <Zap size={18} fill="currentColor" aria-hidden="true"/>
          <span>爱发电</span>
        </a>
      </nav>
      <div className="actions">
        {p.workspace}
        <div className="history">
          <button aria-label="撤销" title="撤销 (⌘Z)" className="icon-button" onClick={p.undo} disabled={!p.canUndo}><Undo2/></button>
          <button aria-label="重做" title="重做 (⇧⌘Z)" className="icon-button" onClick={p.redo} disabled={!p.canRedo}><Redo2/></button>
        </div>
        <button className="button collection-button" aria-label="我的收藏" onClick={p.collection}><Heart size={18}/><span>我的收藏</span></button>
        <button className="button primary export-button" onClick={p.exportWallpaper}><Download size={18}/><span>导出<span className="long-label">壁纸</span></span></button>
      </div>
    </div>
  </header>
}
