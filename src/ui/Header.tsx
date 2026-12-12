import { Heart, Download, Undo2, Redo2 } from 'lucide-react'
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
  undo:()=>void;redo:()=>void;canUndo:boolean;canRedo:boolean;collection:()=>void;exportWallpaper:()=>void
}
export default function Header(p:Props) {
  return <header className="topbar">
    <div className="container bar-inner">
      <Logo/>
      <div className="actions">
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
