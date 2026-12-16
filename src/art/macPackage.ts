import { artworkName } from './artworkName'

// Add the user's HTML and instructions beside the signed .saver. Keep
// Apple's ditto ZIP entries, file permissions and signature byte-for-byte.
const instructions=(file:string)=>`Macintosh Studio · Mac 屏保

安装或更新至 1.7
插件使用本地签名，未经 Apple 公证。若不确定来源，可直接用浏览器播放同包的 HTML。
1. 解压后双击 Macintosh-Studio.saver，按提示安装或替换旧版。
   若仅提示 Apple 无法验证，关闭提示。仅在确认来源可信后，于一小时内打开
   「系统设置 → 隐私与安全性」，拉到「安全性」，核对文件名后点「仍要打开」并验证身份。
   若预览时才出现验证提示，请在那时执行此步骤。若提示含恶意软件或文件已损坏，请停止安装。
   说明 https://support.apple.com/zh-cn/102445
2. 打开「系统设置 → 墙纸 → 屏幕保护程序」，在「其他」中选择 Macintosh Studio。
3. 打开屏保选项，点「选择动态网页…」，选择本文件夹的 ${file}，确认保存。

管理多份作品
从工坊导出「动态网页」时可填写作品名称。在屏保选项中可一次选择多个网页，
用「当前作品」切换并保存。名称相同时不同作品会自动编号。「移除」会从列表中
移除所选作品，保留原文件。已安装旧版插件的用户需先更新到本包中的 1.7 版。
系统屏保会自动播放，并在你移动鼠标或按键时退出。想体验鼠标互动，直接在浏览器打开
${file}，双击或按 F 全屏，空格暂停，按 [ 和 ] 调速，按 0 恢复原速。

该插件使用本地临时签名，未经 Apple 公证。如系统阻止安装，可直接使用同包的动态网页。
`

const crcTable=Uint32Array.from({length:256},(_,value)=>{
  for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0)
  return value
})
function crc32(data:Uint8Array){
  let sum=0xffffffff
  for(const b of data)sum=(sum>>>8)^crcTable[(sum^b)&255]
  return (sum^0xffffffff)>>>0
}

// The input is our own fixed-size ZIP32 bundle, not a user-selected archive.
export function macPackage(base:Uint8Array,html:string,name?:string){
  const file=(artworkName(name)||'Macintosh-Live')+'.html'
  return appendFiles(base,[[file,html],['使用说明.txt',instructions(file)]])
}

export function livelyPackage(html:string,name:string,thumbnail:Uint8Array){
  const base=new Uint8Array(22)
  base.set([80,75,5,6])
  const info={AppVersion:'2.0.0.0',Title:artworkName(name)||'Macintosh',Thumbnail:'thumbnail.jpg',Preview:null,
    Desc:'Macintosh Studio · 动态像素壁纸',Author:'Macintosh Studio',License:null,Contact:null,
    Type:1,FileName:'index.html',Arguments:'',IsAbsolutePath:false}
  return appendFiles(base,[['LivelyInfo.json',JSON.stringify(info,null,2)],['thumbnail.jpg',thumbnail],
    ['index.html',html.replace('<body>','<body data-screensaver>')]])
}

function appendFiles(base:Uint8Array,contentList:[string,string|Uint8Array][]){
  const original=new DataView(base.buffer,base.byteOffset,base.byteLength)
  const end=base.length-22
  if(end<0||original.getUint32(end,true)!==0x06054b50)throw Error('本版工坊不包含 Mac 屏保，请选择动态网页。')
  const offset=original.getUint32(end+16,true)
  const count=original.getUint16(end+10,true)
  const encoder=new TextEncoder()
  const files=contentList.map(([name,content])=>({
    name:encoder.encode(name),data:typeof content==='string'?encoder.encode(content):content,
  }))
  const out=new Uint8Array(base.length+files.reduce((n,f)=>n+76+2*f.name.length+f.data.length,0))
  const view=new DataView(out.buffer)
  let pos=0
  function u16(n:number){view.setUint16(pos,n,true);pos+=2}
  function u32(n:number){view.setUint32(pos,n,true);pos+=4}
  function bytes(data:Uint8Array){out.set(data,pos);pos+=data.length}
  bytes(base.subarray(0,offset))
  const now=new Date()
  const time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1)
  const date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate()
  const entries=files.map(({name,data})=>{
    const start=pos
    const sum=crc32(data)
    function header(){
      u16(20);u16(0x800);u16(0);u16(time);u16(date)
      u32(sum);u32(data.length);u32(data.length);u16(name.length);u16(0)
    }
    u32(0x04034b50);header();bytes(name);bytes(data)
    return ()=>{
      u32(0x02014b50);u16(0x0314);header();u16(0);u16(0);u16(0);u32(0o100644<<16);u32(start);bytes(name)
    }
  })
  const directory=pos
  bytes(base.subarray(offset,end))
  for(const add of entries)add()
  const length=pos-directory
  u32(0x06054b50);u16(0);u16(0);u16(count+files.length);u16(count+files.length);u32(length);u32(directory);u16(0)
  return out
}
