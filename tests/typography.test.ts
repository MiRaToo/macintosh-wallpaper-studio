import test from 'node:test'
import assert from 'node:assert/strict'
import { Bitmap, type Glyph } from '../src/art/bitmap'
import { cuts, condensed, terminal } from '../src/art/typefaces'
import { letterIcon, pixelText, textRows, fontRange, sizedText } from '../src/art/typography'
import { compose, patternKey } from '../src/art/compose'
import { preset, validDesign, type Design } from '../src/art/design'
import { standaloneDocument, readArtwork } from '../src/art/document'

const width=(g:Glyph)=>g[0].length
function assertWithin(g:Glyph,w:number,h:number) {
  assert.ok(g.length>0 && g.length<=h && width(g)<=w)
  assert.ok(g.every(row=>/^[.#]+$/.test(row) && row.length===width(g)))
  assert.ok(g.join('').includes('#'))
}

test('each cut supports every printable ASCII mark with distinct letters and digits',()=>{
  for(const cut of [cuts.classic,cuts.small,condensed,terminal]){
    const ids=new Set<string>()
    for(let i=33;i<=126;i++){
      const char=String.fromCharCode(i)
      const letter=cut.get(char)!
      assert.ok(letter && letter.top>=0,char)
      assertWithin(letter.bits,10,12)
      if(/[a-z0-9]/i.test(char))ids.add(letter.bits.join('/'))
    }
    assert.equal(ids.size,62)
  }
  assert.deepEqual(letterIcon('Ｍａｃ'),letterIcon('Mac'))
  assert.deepEqual(letterIcon('   '),[])
  assert.equal(new Set([...'Il1i0O'].map(s=>letterIcon(s).join('/'))).size,6)
})

test('one blank column separates adjoining stems, dot and descenders retain their positions',()=>{
  const g=pixelText('Hig')
  assert.equal(g.length,12)
  assert.ok(g.every(row=>row[7]==='.'&&row[10]==='.'))
  assert.equal(g[2].slice(8,10),'..')
  assert.equal(g[1].slice(8,10),'##')
  assert.ok(g[11].slice(11).includes('#'))
  assert.ok(width(pixelText('iiii'))<width(pixelText('WWWW')))
  assert.equal(width(pixelText('HiiH',80,13,'mono')),width(pixelText('HWWH',80,13,'mono')))
})

test('one to five characters fit the grid with no fractional stroke widths or missing capitals',()=>{
  for(const face of ['classic','mono'] as const){
    for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'){
      for(let n=1;n<=5;n++){
        const word=ch.repeat(n)
        const mark=letterIcon(word,face)
        assertWithin(mark,32,32)
        const columns=Array.from({length:width(mark)},(_,i)=>mark.some(row=>row[i]==='#')?'#':'.')
        assert.equal(columns.join('').split(/\.+/).length,n,word)
        if(n>1)assertWithin(letterIcon(word,face,true),32,32)
      }
    }
  }
  assert.deepEqual(letterIcon('Hi'),new Bitmap(30,30).paste(pixelText('Hi'),0,0,3).glyph())
  const word=letterIcon('HELLO')
  assert.equal(width(word),29)
  assert.equal(word.length,9)
  assert.ok(word.every(row=>[5,11,17,23].every(i=>row[i]==='.')))
  assert.notDeepEqual(word,letterIcon('HELLO','mono'))
  assert.ok(letterIcon('HELLO','classic',true).length>word.length)
})

test('window text wraps at word boundaries, preserves long words, and shortens desktop labels only when necessary',()=>{
  assert.deepEqual(textRows('Hello, Macintosh!',118,14,12),[pixelText('Hello, Macintosh!')])
  assert.deepEqual(textRows('Hello Macintosh',68,14,12),[pixelText('Hello'),pixelText('Macintosh')])
  const lines=textRows('W'.repeat(24),118,14,12)
  assert.equal(lines.length,3)
  lines.forEach(row=>assert.deepEqual(row,pixelText('W'.repeat(8))))
  for(const s of ['Hello, world!', 'No. 1','Apple Macintosh 1984','W'.repeat(24)]){
    for(const row of textRows(s,132,17,14))assertWithin(row,132,18)
  }
  assert.deepEqual(pixelText('Macintosh',54,10),pixelText('Macintosh',150,10))
  assert.deepEqual(pixelText('W'.repeat(20),54,10),pixelText('WWWWWWWW…',100,10))
  assert.deepEqual(textRows(' ',118,14,12),[[]])
})

test('small slots re-typeset generated lettering and preserve hand-painted pixels and file round trips',()=>{
  const lettering={text:'HELLO',face:'classic',stacked:false} as const
  const tile={id:'custom-1',group:'自制' as const,name:'大写',glyph:letterIcon('HELLO'),lettering}
  const design:Design={...preset(1),layout:'write',ids:[tile.id],custom:[tile],letterFace:'mono'}
  const compact=letterIcon('HELLO','classic',false,19,22)
  assertWithin(compact,19,22)
  assert.ok(compact.length>=16)
  const p=compose(design)
  assert.equal(p.placements![0].h,compact.length)
  const modified={...design,custom:[{...tile,lettering:undefined}]}
  assert.ok(compose(modified).placements![0].h<compact.length)
  const now=new Date()
  assert.notEqual(patternKey(design,now,0),patternKey(modified,now,0))
  assert.notEqual(patternKey(design,now,0),patternKey({...design,letterFace:'classic'},now,0))
  const artwork=readArtwork(standaloneDocument(design,0,''))!
  assert.deepEqual(artwork.design.custom[0].lettering,lettering)
  assert.deepEqual(compose(artwork.design).map.data,p.map.data)
  assert.equal(validDesign({...design,letterFace:'invalid'}),false)
  assert.equal(validDesign({...design,custom:[{...tile,lettering:{...lettering,text:'123456'}}]}),false)
})

test('explicit sizes follow cap height, keep strokes separate and respond to stacking',()=>{
  for(const face of ['classic','mono'] as const){
    const r=fontRange('H',face,'icon')
    assert.equal(r.max,32)
    for(let n=r.min;n<=r.max;n++){
      const g=letterIcon('H',face,false,32,32,n)
      assert.equal(g.length,n)
      assertWithin(g,32,32)
      assert.ok(g.some(row=>/^#+$/.test(row)))
      assert.ok(g[0].includes('.'))
    }
    const {max}=fontRange('HELLO',face,'icon')
    const two=fontRange('HELLO',face,'stacked')
    assert.ok(two.max>max)
    assert.equal(letterIcon('HELLO',face,false,32,32,32).length,max)
    assertWithin(letterIcon('HELLO',face,true,32,32,32),32,32)
    const twoLetters=letterIcon('HH',face,false,32,32,14)
    assert.ok([...twoLetters[0]].some((_,i)=>twoLetters.every(row=>row[i]==='.')))
  }
})

test('manual sizing wraps text within the available window and protects the frame for both faces',()=>{
  for(const [area,width,height] of [['hello',122,66],['write',132,72],['desktop',54,17]] as const){
    for(const face of ['classic','mono'] as const)for(const text of ['Hi','Hello, Macintosh!','Macintosh','W'.repeat(24),'gypq il1 1984']){
      const bounds=fontRange(text,face,area)
      for(const n of [7,bounds.max,32]){
        const layout=sizedText(text,face,area,n)!
        assert.ok(layout.size<=n && layout.height<=height)
        if(n===bounds.max)assert.equal(layout.size,n)
        for(const row of layout.lines)assertWithin(row,width,height)
      }
    }
  }
  assert.deepEqual(sizedText('  ','classic','hello',22),undefined)
  for(const face of ['classic','mono'] as const){
    const {max}=fontRange('Hello, Macintosh!',face,'hello')
    const layout=sizedText('Hello, Macintosh!',face,'hello',max)!
    assert.equal(layout.lines.length,2)
    assert.ok(width(layout.lines[0])<width(layout.lines[1])*.75)
    assert.equal(layout.size,sizedText('Hello, Macintosh!',face,'hello',32)!.size)
  }
})

test('font size changes the preview independently of framing, and survives document import',()=>{
  const now=new Date(0)
  for(const layout of ['hello','write','desktop'] as const){
    const d={...preset(1),layout,text:'Hi'}
    const small={...d,fontSize:7},large={...d,fontSize:14}
    assert.ok(validDesign(large))
    assert.notEqual(patternKey(small,now,0),patternKey(large,now,0))
    assert.notDeepEqual(compose(small).map.data,compose(large).map.data)
    assert.deepEqual(compose({...large,fontSize:undefined}).map.data,compose(d).map.data)
  }
  const lettering={text:'Hi',face:'classic',stacked:false,fontSize:13} as const
  const tile={id:'mark',group:'自制' as const,name:'Hi',glyph:letterIcon('Hi','classic',false,32,32,13),lettering}
  const design={...preset(1),fontSize:16,custom:[tile],ids:['mark','pointer']}
  const saved=readArtwork(standaloneDocument(design,0,''))!.design
  assert.equal(saved.fontSize,16)
  assert.equal(saved.custom[0].lettering?.fontSize,13)
  for(const fontSize of [-1,0,6,33,12.1,'12',null]){
    assert.equal(validDesign({...design,fontSize}),false)
    assert.equal(validDesign({...design,custom:[{...tile,lettering:{...lettering,fontSize}}]}),false)
  }
})
