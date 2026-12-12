// A glyph is a portable, editable one-bit bitmap. No font or image downloads.
export type Glyph = string[]
export type Point = [number, number]
export type Fill = 'ink' | 'clear' | 'check' | 'light' | 'dark'

export class Bitmap {
  readonly data: Uint8Array
  constructor(readonly width: number, readonly height: number, readonly repeat = false) {
    this.data = new Uint8Array(width * height)
  }

  index(x: number, y: number) {
    const { width, height } = this
    if (this.repeat) {
      x = (x % width + width) % width
      y = (y % height + height) % height
    }
    return x < 0 || x >= width || y < 0 || y >= height ? -1 : y * width + x
  }

  dot(x: number, y: number, fill: Fill = 'ink') {
    const i = this.index(x, y)
    if (i >= 0) {
      this.data[i] = Number(fill === 'ink' || (fill === 'check' && (x + y) % 2 === 0)
        || (fill === 'light' && x % 2 === 0 && y % 2 === 0)
        || (fill === 'dark' && (x % 2 !== 0 || y % 2 !== 0)))
    }
    return this
  }

  line(x: number, y: number, x2: number, y2: number, fill: Fill = 'ink') {
    const dx = Math.abs(x2 - x), dy = -Math.abs(y2 - y)
    const sx = x < x2 ? 1 : -1, sy = y < y2 ? 1 : -1
    let error = dx + dy
    for (;;) {
      this.dot(x, y, fill)
      if (x === x2 && y === y2) break
      const next = 2 * error
      if (next >= dy) { error += dy; x += sx }
      if (next <= dx) { error += dx; y += sy }
    }
    return this
  }

  path(points: Point[], fill: Fill = 'ink') {
    for (let i = 1; i < points.length; i++) {
      this.line(...points[i - 1], ...points[i], fill)
    }
    return this
  }

  fill(x: number, y: number, w: number, h: number, fill: Fill = 'ink') {
    for (let r = y; r < y + h; r++)
      for (let c = x; c < x + w; c++) this.dot(c, r, fill)
    return this
  }

  rect(x: number, y: number, w: number, h: number, round = 0, fill: Fill = 'ink') {
    const r = x + w - 1, b = y + h - 1, n = round
    this.path([[x+n,y],[r-n,y],[r,y+n],[r,b-n],[r-n,b],[x+n,b],[x,b-n],[x,y+n],[x+n,y]], fill)
    return this
  }

  circle(x: number, y: number, radius: number, fill: Fill = 'ink', solid = false) {
    for (let j = -radius; j <= radius; j++) {
      const dx = Math.round(Math.sqrt(radius * radius - j * j))
      if (solid) this.line(x - dx, y + j, x + dx, y + j, fill)
      else for (const sign of [-1, 1]) {
        this.dot(x + dx * sign, y + j, fill).dot(x + j, y + dx * sign, fill)
      }
    }
    return this
  }

  paste(glyph: Glyph, x: number, y: number, zoom = 1, fill: Fill = 'ink') {
    for (let j = 0; j < glyph.length; j++)
      for (let i = 0; i < glyph[j].length; i++)
        if (glyph[j][i] === '#') this.fill(x + i * zoom, y + j * zoom, zoom, zoom, fill)
    return this
  }

  glyph(trim = true): Glyph {
    const {width, height, data} = this
    let t = height, b = -1, l = width, r = -1
    const rows: string[] = []
    for (let y = 0; y < height; y++) {
      let row = ''
      for (let x = 0; x < width; x++) {
        const ink = data[y * width + x]
        row += ink ? '#' : '.'
        if (ink && trim) {
          t = Math.min(t, y); b = Math.max(b, y)
          l = Math.min(l, x); r = Math.max(r, x)
        }
      }
      rows.push(row)
    }
    if (!trim) return rows
    return b < t ? [] : rows.slice(t, b + 1).map(row => row.slice(l, r + 1))
  }
}

export function sprite(s: string): Glyph {
  const rows = s.trim().split(/\s+/)
  const w = Math.max(...rows.map(row => row.length))
  return rows.map(row => row.padEnd(w, '.'))
}

// Downsample by area so a one-pixel contour still reads in small toolbars.
export function fitGlyph(glyph: Glyph, maxWidth: number, maxHeight: number): Glyph {
  const width = glyph[0].length, height = glyph.length
  const scale = Math.min(maxWidth / width, maxHeight / height)
  if (scale >= 1) return glyph
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const b = new Bitmap(w, h)
  const threshold=Math.min(.3,.48*scale)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const left = x * width / w, top = y * height / h
    const right = (x+1) * width / w, bottom = (y+1) * height / h
    let coverage = 0
    for (let j = Math.floor(top); j < bottom; j++)
      for (let i = Math.floor(left); i < right; i++)
        if (glyph[j][i] === '#') {
          coverage += (Math.min(right, i+1) - Math.max(left, i)) * (Math.min(bottom, j+1) - Math.max(top, j))
        }
    if (coverage >= threshold * (right-left) * (bottom-top)) b.dot(x,y)
  }
  // Sparse custom drawings (e.g. two stars in opposite corners) may
  // fall entirely below the reduction threshold in a narrow position.
  if(!b.data.some(Boolean))for(let y=0;y<height;y++)for(let x=0;x<width;x++)
    if(glyph[y][x]==='#')b.dot(Math.floor(x*w/width),Math.floor(y*h/height))
  return b.glyph(false)
}
