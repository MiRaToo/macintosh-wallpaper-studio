import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { artworkName } from '../src/art/artworkName'
import { preset } from '../src/art/design'
import { readArtwork, standaloneDocument } from '../src/art/document'
import { macPackage } from '../src/art/macPackage'

test('artwork names are a plain filename component, without path traversal or hidden extensions',()=>{
  assert.equal(artworkName('  ../../..\\夜景:山 / 云?* .HTML.zip...  '),'夜景 山 云')
  assert.equal(artworkName('  . . 我的作品 2.0 · V1.5.ZiP.HTmL '),'我的作品 2.0 · V1.5')
  assert.equal(artworkName('my.zip.file'),'my.zip.file')
  assert.equal(artworkName('\0A\u0007\u007f\u009f\u061C\u200e\u200f\u202e\u2066\u2069B'),'AB')
  for(const input of [undefined,'','    ','..','../../../','<>:"|?*\\','\u200B\u200D','\r\n\0','.zip','.html.zip']){
    assert.equal(artworkName(input),'')
  }
})

test('Chinese names, joined emoji and combining characters survive the 48 code point cap',()=>{
  const input='山与海 👩🏽‍💻 · 你好，Mac！ 2026'
  assert.equal(artworkName(input),input)
  assert.equal(artworkName('cafe\u0301'),'café')
  assert.equal(artworkName('🌙'.repeat(52)),'🌙'.repeat(48))
  assert.equal(artworkName('风'.repeat(47)+'👩‍💻'),'风'.repeat(47))
  assert.equal(artworkName('风'.repeat(43)+'.html余下的字'),'风'.repeat(43))
  assert.equal(artworkName('🌙\ud800'),'🌙')
  const cleaned=artworkName(' ../版本2.3.4.HTml.ZIP ')
  assert.equal(artworkName(cleaned),cleaned)
})

test('HTML escapes its title, round-trips the original text, and preserves anonymous documents',()=>{
  const design=preset(1)
  const anon=standaloneDocument(design,1.25,'')
  assert.deepEqual(readArtwork(anon),{design,elapsed:1.25})
  assert.equal(standaloneDocument(design,1.25,'','../...'),anon)
  assert.ok(anon.includes('<title>Macintosh · 动态壁纸</title>'))
  const name="Pixel's 夏天 & 月亮 🌙"
  const page=standaloneDocument(design,2,'',name+'.html')
  assert.ok(page.includes('<title>Pixel&#39;s 夏天 &amp; 月亮 🌙</title>'))
  assert.deepEqual(readArtwork(page),{design,elapsed:2,name})
  const malicious='</title><script>bad()</script> &lt;img&gt;'
  const attack=standaloneDocument(design,0,'',malicious)
  assert.equal(attack.match(/<script\b/g)?.length,2)
  assert.ok(!attack.includes('</title><script>bad()'))
  assert.ok(attack.includes('&amp;lt;img&amp;gt;'))
  assert.equal(readArtwork(attack)?.name,artworkName(malicious))
  const hostile=anon.replace('"elapsed":1.25','"elapsed":1.25,"name":"../外部名称.html"')
  assert.equal(readArtwork(hostile)?.name,'外部名称')
  assert.deepEqual(readArtwork(hostile.replace('"../外部名称.html"','{}')),{design,elapsed:1.25})
})

// Exercise the real signed payload when present, or a valid empty ZIP32
// directory on machines without the Mac build. Both additions are stored.
function entries(html:string,name?:string){
  const path='mac/build/Macintosh-Studio.saver.zip'
  const base=existsSync(path)?readFileSync(path):Buffer.alloc(22)
  if(!base.readUInt32LE(0))base.writeUInt32LE(0x06054b50)
  const zip=Buffer.from(macPackage(base,html,name))
  const start=base.readUInt32LE(base.length-6)
  const directory=zip.readUInt32LE(zip.length-6)
  assert.ok(zip.subarray(0,start).equals(base.subarray(0,start)))
  const original=base.subarray(start,-22)
  assert.ok(zip.subarray(directory,directory+original.length).equals(original))
  assert.equal(zip.readUInt16LE(zip.length-12),base.readUInt16LE(base.length-12)+2)
  const result=new Map<string,string>()
  let i=directory+original.length
  while(i<zip.length-22){
    assert.equal(zip.readUInt32LE(i),0x02014b50)
    assert.equal(zip.readUInt16LE(i+8),0x800)
    const length=zip.readUInt16LE(i+28)
    const filename=zip.toString('utf8',i+46,i+46+length)
    const pos=zip.readUInt32LE(i+42)
    assert.equal(zip.readUInt32LE(pos),0x04034b50)
    assert.equal(zip.readUInt16LE(pos+26),length)
    assert.equal(zip.toString('utf8',pos+30,pos+30+length),filename)
    const data=pos+30+length
    result.set(filename,zip.toString('utf8',data,data+zip.readUInt32LE(i+24)))
    i+=46+length
  }
  assert.equal(i,zip.length-22)
  return result
}

test('Mac ZIP uses the same sanitized UTF-8 name for the page and instructions',()=>{
  for(const [input,stem] of [[undefined,'Macintosh-Live'],['../.zip','Macintosh-Live'],['../../我的 $& 夜空 🎵.ZIP','我的 $& 夜空 🎵']]){
    const page=standaloneDocument(preset(0),5,'',input)
    const files=entries(page,input)
    assert.deepEqual([...files.keys()],[stem+'.html','使用说明.txt'])
    assert.equal(files.get(stem+'.html'),page)
    const help=files.get('使用说明.txt')!
    assert.equal(help.split(stem+'.html').length,3)
    assert.ok(help.includes('Macintosh-Studio.saver'))
    if(stem!=='Macintosh-Live')assert.ok(!help.includes('Macintosh-Live.html'))
  }
})
