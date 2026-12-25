import { samples, huffmanTree, waveform } from './notation.mjs'
import { threshold } from './scheme.mjs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { forms } from './forms.mjs'
import PDFDocument from 'pdfkit'
import fs from 'node:fs'

const [
  input = 'example.txt',
  name = 'sample',
  seed = '34',
  size = '165x205',
  offset = '0,0',
  margins = '20,20',
] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number),
  [dx, dy] = offset.split(',').map(Number)
const [left, inset] = margins.split(',').map(Number)
const right = width - inset
if (!(left >= 5 && inset >= 5 && right - left >= 30))
  throw Error('Проверь отступы от краёв листа в миллиметрах')
const profile = 'dataset/profile.json'
const { advance, bank } = fs.existsSync(profile)
  ? JSON.parse(fs.readFileSync(profile, 'utf8'))
  : { advance: 1.13, bank: {} }
const mm = 16,
  pt = 72 / 25.4
let state = Number(seed)
function rand(a, b) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return a + ((b - a) * state) / 4294967296
}
const source = fs.readFileSync(input, 'utf8').trim().split(/\r?\n/)
const last = {}
const color = '#1a171d'
function path(g, points, weight, cursive = false, digit = false) {
  const bend = digit ? 0.212 : cursive ? 0.205 : 0.13
  if (cursive) {
    // Слегка округляем повороты, сохраняя концы штриха и длинные петли.
    points = points.map((p, i) => {
      if (!i || i === points.length - 1) return p
      return p.map((v, k) => {
        const delta = points[i - 1][k] + points[i + 1][k] - 2 * v
        return v + Math.max(-0.55, Math.min(0.55, delta * 0.06))
      })
    })
  }
  const line = new Array(points.length)
    .fill(0)
    .map(() => rand(0.74, 1.22) * weight)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 2] || points[0],
      b = points[i - 1],
      c = points[i],
      d = points[i + 1] || c
    g.beginPath()
    g.moveTo(...b)
    g.lineWidth = line[i]
    g.bezierCurveTo(
      b[0] + (c[0] - a[0]) * bend,
      b[1] + (c[1] - a[1]) * bend,
      c[0] - (d[0] - b[0]) * bend,
      c[1] - (d[1] - b[1]) * bend,
      ...c,
    )
    g.stroke()
  }
}
// Соединяем дуги с общей касательной в середине каждого отрезка.
function roundedStroke(g, points, weight) {
  g.beginPath()
  g.moveTo(...points[0])
  g.lineWidth = weight
  for (let i = 1; i < points.length - 1; i++) {
    const [x,y] = points[i], [u,v] = points[i+1]
    g.quadraticCurveTo(x,y,(x+u)/2,(y+v)/2)
  }
  g.lineTo(...points.at(-1))
  g.stroke()
}
function write(g, s) {
  let x = 0,
    end = null
  const slant = rand(-0.06, 0.17)
  let sub = false
  for (const char of s) {
    if (char === '_' || char === '^') { sub = char; continue }
    const lower = char.toLowerCase(),
      form = forms[char] || forms[lower]
    if (!form) throw Error('Нет образца для ' + char)
    const capital = !forms[char],
      digit = /[0-9]/.test(char)
    const sx =
        advance *
        (digit ? rand(0.71, 1.02) : rand(0.75, 0.95)) *
        (capital ? 1.18 : 1),
      sy = rand(0.84, 1.08) * (capital ? 1.58 : 1)
    const shift = digit ? rand(-1.4, 1.4) : rand(-1.1, 1.1),
      lean = slant + (digit ? rand(-0.19, 0.19) : rand(-0.13, 0.13))
    const math = /[a-zΣγδωφ≈()]/i.test(char)
    const jitter = math ? (sub ? 0.16 : 0.28) : digit ? 0.67 : 0.48
    const strokes = form.split('|').map((stroke) =>
      stroke.split(' ').map((pair) => {
        const [u, v] = pair.split(',').map(Number)
        return [
          x + (sub ? 0.68 : 1) * (sx * u - lean * v) + rand(-jitter, jitter),
          (sub ? 0.65 * sy * v + (sub === '^' ? -11 : 5) : sy * v) + shift + rand(-jitter, jitter),
        ]
      }),
    )
    sub = false
    const cursive = /[а-яё]/i.test(char)
    const first = strokes[0][0]
    if (end && cursive && Math.abs(first[1] - end[1]) < 8 && rand(0, 1) < 0.9)
      path(g, [end, first], 0.8)
    for (const stroke of strokes) {
      if (math) roundedStroke(g, stroke, rand(0.86, 1.14))
      else path(g, stroke, rand(0.79, 1.22), cursive, digit)
    }
    end = cursive && !'бхэАОРСГТБ'.includes(char) ? strokes[0].at(-1) : null
    x =
      Math.max(...strokes.flat().map((p) => p[0])) +
      rand(0.1, 1.1) +
      (cursive ? 0 : 2)
  }
  return x
}
async function word(token) {
  const canvas = createCanvas(Math.max(320, token.length * 110 + 120), 256),
    g = canvas.getContext('2d')
  g.translate(32, 152)
  g.scale(4, 4)
  g.lineCap = 'round'
  g.strokeStyle = color
  const key = token.match(/^[а-яёa-z]+/i)?.[0]
  let w = 0
  if (bank[key]) {
    const variants = bank[key]
    let i = Math.floor(rand(0, variants.length))
    if (i === last[key]) i = (i + 1) % variants.length
    last[key] = i
    const t = variants[i],
      img = await loadImage(t.png)
    w = (10 * img.width) / t.h
    g.drawImage(img, 0, -10 * t.base, w, (10 * img.height) / t.h)
    g.translate(w + 2, 0)
    if (key !== token) w += 2 + write(g, token.slice(key.length))
  } else w = write(g, token)
  const scale = rand(0.25, 0.283),
    stretch = rand(0.91, 1.05)
  return {
    w: w * scale * stretch,
    put(ctx, x, y) {
      ctx.save()
      ctx.translate(x, y + rand(-0.32, 0.32))
      ctx.rotate(rand(-0.034, 0.034) * (token.length > 18 ? 0.35 : 1))
      ctx.transform(scale * stretch, 0, rand(-0.024, 0.024), scale, 0, 0)
      ctx.drawImage(canvas, -8, -38, canvas.width / 4, 64)
      ctx.restore()
    },
  }
}
const out = 'dataset/' + name
const pdf = new PDFDocument({ autoFirstPage: false })
pdf.pipe(fs.createWriteStream(out + '.pdf'))
let page,
  g,
  y,
  n = 0
function start() {
  page = createCanvas(Math.round(width * mm), Math.round(height * mm))
  g = page.getContext('2d')
  g.scale(mm, mm)
  g.translate(dx, dy)
  g.strokeStyle = color
  g.lineCap = 'round'
  y = 15
}
function finish() {
  const ink = page.toBuffer('image/png')
  fs.writeFileSync(out + '-' + ++n + '.png', ink)
  pdf
    .addPage({ size: [width * pt, height * pt] })
    .image(ink, 0, 0, { width: width * pt })
  const preview = createCanvas(width * 6, height * 6),
    p = preview.getContext('2d')
  p.fillStyle = '#fffef9'
  p.fillRect(0, 0, width * 6, height * 6)
  p.strokeStyle = '#bad6ee'
  p.lineWidth = 0.75
  for (let i = 0; i < width; i += 5)
    for (let j = 0; j < height; j += 5) p.strokeRect(i * 6, j * 6, 30, 30)
  p.fillStyle = '#db9898'
  for (const edge of [left, right]) p.fillRect(edge * 6, 0, 1.5, height * 6)
  p.drawImage(page, 0, 0, width * 6, height * 6)
  fs.writeFileSync(
    out + '-' + n + '-preview.png',
    preview.toBuffer('image/png'),
  )
}
function room(extra = 0) {
  if (y + extra > height - 9) {
    finish()
    start()
  }
}
function rule(x1, y1, x2, y2, table = false) {
  const over = () => rand(0.1, 2.1),
    j = () => rand(-0.46, 0.46)
  const horizontal = x1 !== x2
  if (table) {
    // Поворачиваем вокруг середины, чтобы крайние ячейки не сужались слишком сильно.
    const angle = dense ? rand(0, 0.54) : rand(0, 1) < 0.4 ? rand(1, 2) : rand(0, 0.42)
    const slope =
      Math.tan((angle * Math.PI) / 180) * (rand(0, 1) < 0.5 ? -1 : 1)
    const shift = rand(-0.75, 0.75)
    const rise = ((horizontal ? x2 - x1 : y2 - y1) * slope) / 2
    if (horizontal) {
      y1 += shift - rise
      y2 += shift + rise
    } else {
      x1 += shift - rise
      x2 += shift + rise
    }
  }
  g.lineWidth = rand(0.19, 0.31)
  g.beginPath()
  g.moveTo(
    x1 - (horizontal ? over() : table ? 0 : j()),
    y1 - (horizontal ? (table ? 0 : j()) : over()),
  )
  g.lineTo(
    x2 + (horizontal ? over() : table ? 0 : j()),
    y2 + (horizontal ? (table ? 0 : j()) : over()),
  )
  g.stroke()
}
let fixed = false, dense = false
start()
for (let i = 0; i < source.length; i++) {
  const line = source[i].trim()
  if (!line) {
    y += 5
    continue
  }
  if (line === '@fixed') { fixed = true; continue }
  if (line === '@dense') { dense = true; continue }
  if (line === '@sheet') {
    fixed = true
    finish()
    start()
    continue
  }
  if (line === '@frame' || line === '@modulation') {
    room(30)
    await waveform(g, left+2, y-3, right-left-6, line, word, path, rand)
    y += 40
    continue
  }
  if (line === '@huffman') {
    room(70)
    await huffmanTree(g, left, y-5, word, path, rand)
    y += 80
    continue
  }
  if (line === '@samples') {
    samples(g, left + 3, y + 26, right - left - 6, path, rand)
    y += 40
    continue
  }
  const diagram = line.match(/^@threshold (\d{1,3})$/)
  if (diagram) {
    if (right - left < 95 || height < 65) throw Error('Мало места для схемы')
    room(35)
    await threshold(g, left, y - 7, right - left, diagram[1], word, path, rand)
    y += 45
    continue
  }
  if (line.startsWith('|')) {
    const step = dense ? 10 : 15
    const rows = []
    while (source[i]?.trim().startsWith('|'))
      rows.push(source[i++].trim().slice(1).replace(/\|$/, '').split('|'))
    i--
    const count = rows[0].length,
      x0 = left + 2,
      x1 = right - 2,
      col = (x1 - x0) / count
    if (rows.length * step > height - 25) throw Error('Таблица слишком высокая')
    room(rows.length * step)
    const top = y - 5
    for (let k = 0; k <= count; k++)
      rule(x0 + k * col, top, x0 + k * col, top + step * rows.length, true)
    for (const row of rows) {
      if (row.length !== count) throw Error('Проверь столбцы')
      rule(x0, y - 5, x1, y - 5, true)
      for (let k = 0; k < count; k++) {
        const cell = []
        let length = 0
        for (const token of row[k].trim().split(/\s+/).filter(Boolean)) {
          const t = await word(token)
          cell.push([t, length])
          length += t.w + 3
        }
        const scale = Math.min(1, (col - 5) / Math.max(1, length - 3))
        if (scale < (dense ? 0.49 : 0.70)) throw Error('Не помещается ' + row[k])
        g.save()
        g.translate(x0 + 3 + k * col, y + (dense ? 1.6 : 4))
        g.scale(scale, dense ? 0.79 : 1)
        for (const [t,u] of cell) t.put(g,u,0)
        g.restore()
      }
      y += step
    }
    rule(x0, y - 5, x1, y - 5, true)
    dense = false
    y += 5
    continue
  }
  if (fixed) {
    if (y > height - 9) throw Error('Нет места для ' + line)
    const x = line === '↓' ? width/2 - 2 : left + (rand(0,1)<.22 ? rand(-5.8,-1.7) : rand(.6,3))
    const tokens = []
    let length = 0
    for (const token of line.replace(/^# /,'').split(/\s+/)) {
      const t = await word(token)
      tokens.push([t,length])
      length += t.w + rand(3.2,5.4)
    }
    const scale = line === '↓' ? 1 : Math.min(1,(right + rand(-1,6) - x)/(length-3))
    if (scale < .79) console.log(n+1,scale.toFixed(2),line)
    g.save()
    g.translate(line.includes("→") || line === "Помехоустойчивое кодирование" ? (width - scale * (length-4))/2 : x,y)
    g.scale(scale,1)
    const slope=rand(-.008,.008)
    for (const [t,u] of tokens) t.put(g,u,slope*u+.28*Math.sin(u/22))
    if (/^# (ЛР|Лекция)/.test(line)) rule(0,1,tokens[0][0].w+5,1)
    g.restore()
    y += 10
    continue
  }
  const title = line.startsWith('# ')
  const startX = () =>
    Math.max(5, left + (rand(0, 1) < 0.19 ? rand(-5.8, -1.7) : rand(0.6, 2.8)))
  let x = title ? left + 6 : startX(),
    first = true,
    drift = rand(-0.009, 0.009)
  for (const token of line.replace(/^# /, '').split(/\s+/)) {
    const t = await word(token)
    if (t.w > right - left) throw Error('Разбей слово ' + token)
    const excess = x + t.w - right
    if (
      !first &&
      excess > 0 &&
      (excess > Math.min(6, inset - 5) || rand(0, 1) > 0.8)
    ) {
      x = startX()
      y += 10
      first = true
      drift = rand(-0.012, 0.012)
    }
    if (first) x = Math.min(x, right - t.w)
    first = false
    room()
    t.put(g, x, y + drift * x + 0.32 * Math.sin(x / 22))
    if (title && token === 'Лекция') rule(x, y + 1, x + t.w + 6, y + 1)
    x += t.w + rand(3.2, 5.4)
  }
  y += 10
}
finish()
pdf.end()
console.log(n, 'pages')
