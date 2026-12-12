import { Bitmap, type Glyph } from './bitmap'

export const DRAW_SIZE = 32

export function centerGlyph(glyph?: Glyph): Glyph {
  const grid = new Bitmap(DRAW_SIZE,DRAW_SIZE)
  if(glyph?.length) grid.paste(glyph, Math.floor((DRAW_SIZE-glyph[0].length)/2),Math.floor((DRAW_SIZE-glyph.length)/2))
  return grid.glyph(false)
}

function readGlyph(glyph: Glyph) {
  return new Bitmap(glyph[0].length, glyph.length).paste(glyph,0,0)
}
export const trimGlyph = (glyph: Glyph) => readGlyph(glyph).glyph()

export function stroke(glyph: Glyph, from:[number,number], to:[number,number], erase:boolean) {
  return readGlyph(glyph).line(...from,...to,erase?'clear':'ink').glyph(false)
}

// Composite translucent pixels against paper before turning brightness
// into one bit. A transparent background always stays clear on inversion.
export function quantize(image: Pick<ImageData,'width'|'height'|'data'>, threshold:number, invert:boolean, dither:boolean): Glyph {
  const {width,height,data}=image
  const out=new Bitmap(width,height)
  const matrix=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=(y*width+x)*4
    const a=data[i+3]/255
    const gray=data[i]*.299+data[i+1]*.587+data[i+2]*.114
    const shade=(invert ? 255-gray:gray)*a+255*(1-a)
    const delta=dither?(matrix[(y%4)*4+x%4]-7.5)*12:0
    if(a>.1 && shade<threshold+delta) out.dot(x,y)
  }
  return out.glyph(false)
}

export async function localPixels(file: File) {
  if(!['image/jpeg','image/png','image/webp','image/avif','image/gif','image/bmp'].includes(file.type))
    throw Error('请选择 PNG、JPG、WebP、AVIF、GIF 或 BMP 图片')
  if(file.size > 25*1024*1024) throw Error('请选择小于 25 MB 的图片')
  const source=URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src=source
    await img.decode()
    const target = document.createElement('canvas')
    target.width=target.height=DRAW_SIZE
    const c=target.getContext('2d',{willReadFrequently:true})!
    const scale=DRAW_SIZE/Math.max(img.naturalWidth,img.naturalHeight)
    const w=Math.max(1,Math.round(img.naturalWidth*scale))
    const h=Math.max(1,Math.round(img.naturalHeight*scale))
    c.imageSmoothingQuality='high'
    c.drawImage(img,Math.floor((DRAW_SIZE-w)/2),Math.floor((DRAW_SIZE-h)/2),w,h)
    return c.getImageData(0,0,DRAW_SIZE,DRAW_SIZE)
  } catch {throw Error('无法读取这张图片，请换一张试试')} finally {URL.revokeObjectURL(source)}
}
