import { createCanvas, loadImage } from '@napi-rs/canvas'
import fs from 'node:fs'
let c = createCanvas(1100, 1100),
  g = c.getContext('2d')
g.fillStyle = 'white'
g.fillRect(0, 0, 1100, 1100)
let x = 10,
  y = 45
for (let [s, v] of Object.entries(
  JSON.parse(fs.readFileSync('dataset/profile.json')).bank,
))
  for (let t of v) {
    let a = await loadImage(t.png)
    let r = 15 / t.h
    if (x + a.width * r > 1090) {
      x = 10
      y += 58
    }
    g.drawImage(a, x, y - t.base * 15, a.width * r, a.height * r)
    x += a.width * r + 19
  }
await c.savePng('dataset/bank.png')
