// Use one plain filename component for the webpage, ZIP and artwork metadata.
// Splitting off suffixes also handles repeated extensions pasted from Finder.
function stem(value:string){
  const parts=value.split('.')
  while(parts.length>1 && /^(?:html|zip)?$/i.test(parts.at(-1)!.trim()))parts.pop()
  return parts.join('.').replace(/^[.\s]+/u,'').trimEnd()
}

export function artworkName(input?:string):string{
  if(typeof input!=='string')return ''
  const clean=stem(input.normalize('NFC')
    .replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\u200b\u2060\ufeff]/gu,'')
    .replace(/[\\/:*?"<>|]+/gu,' ')
    .replace(/(?:^|\s)\.+(?=\s|$)/gu,' ')
    .replace(/\s+/gu,' '))
  // Count Unicode code points, and avoid leaving half an emoji sequence.
  let name=''
  if(typeof Intl.Segmenter==='function'){
    let count=0
    for(const {segment} of new Intl.Segmenter().segment(clean)){
      count+=Array.from(segment).length
      if(count>48)break
      name+=segment
    }
  }else name=Array.from(clean).slice(0,48).join('')
  name=stem(name)
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(name)?name:''
}
