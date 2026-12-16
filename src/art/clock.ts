import { Bitmap, sprite } from './bitmap'
export const localTime=(now:Date)=>[now.getHours(),now.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
export const clockHands=(now:Date)=>[(now.getHours()%12+now.getMinutes()/60)/12,now.getMinutes()/60,now.getSeconds()/60]
export const digitData = [
  '01110 11011 11011 11011 11011 11011 01110',
  '00100 01100 00100 00100 00100 00100 01110',
  '01110 11011 00011 00110 01100 11000 11111',
  '11110 00011 00011 01110 00011 00011 11110',
  '00011 00111 01111 11011 11111 00011 00011',
  '11111 11000 11000 11110 00011 00011 11110',
  '01111 11000 11000 11110 11011 11011 01110',
  '11111 00011 00110 00110 01100 01100 01100',
  '01110 11011 11011 01110 11011 11011 01110',
  '01110 11011 11011 01111 00011 00011 11110',
].map(s => sprite(s.replaceAll('0','.').replaceAll('1','#')))

export function digits(value:string,colon=true) {
  const b = new Bitmap(value.length*6,7)
  let x = 0
  for (const char of value) {
    if (char === ':') {
      if(colon)b.dot(x+1,2).dot(x+1,5)
      x += 4
    } else if (/\d/.test(char)) {
      b.paste(digitData[Number(char)], x,0)
      x += 6
    }
  }
  return b.glyph(false).map(row=>row.slice(0,x-1))
}
