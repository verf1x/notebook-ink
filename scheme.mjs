// Размеры схемы в мм. Каждый проход ручки немного отклоняется от прямой.
export async function threshold(g, x, y, width, limit, word, path, rand) {
  g.save()
  g.translate(x, y)
  g.scale(width / 125, 1)
  function pen(...points) {
    const trace = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, d] = points[i]
      const steps = Math.ceil(Math.hypot(c - a, d - b) / 5)
      for (let j = 1; j < steps; j++) {
        trace.push([
          a + ((c - a) * j) / steps + rand(-0.36, 0.36),
          b + ((d - b) * j) / steps + rand(-0.38, 0.38),
        ])
      }
      trace.push([c + rand(-0.25, 0.25), d + rand(-0.25, 0.25)])
    }
    path(g, trace, rand(0.25, 0.36))
  }
  function arrow(...points) {
    pen(...points)
    const [a, b] = points.at(-1)
    pen([a - 3, b - 1.6], [a, b], [a - 3.6, b + 1.9])
  }
  async function label(text, cx, cy, max) {
    const t = await word(text)
    const scale = Math.min(1, max / t.w)
    g.save()
    g.translate(cx, cy)
    g.scale(scale, scale)
    t.put(g, -t.w / 2, 1.15)
    g.restore()
  }
  pen([2, 16], [29, 15.4], [29.5, 28], [2, 28.6], [1.6, 15])
  await label('пиксель', 15.5, 22, 24)
  arrow([30, 22], [41, 21.6])
  pen([42, 22], [60, 8], [79, 21], [61, 35], [41.4, 21.5])
  await label('x<' + limit + '?', 60.5, 21.5, 23)
  arrow([60, 8], [60, 5], [67, 4.7], [84, 6], [97, 8])
  arrow([61, 35], [62, 39], [74, 39], [90, 37], [98, 36])
  await label('да', 83, 10, 12)
  await label('нет', 83, 32, 14)
  for (const [cy, color] of [
    [8, 'чёрный'],
    [36, 'белый'],
  ]) {
    pen(
      [100, cy - 6],
      [124, cy - 6.5],
      [123.6, cy + 6],
      [99, cy + 6.6],
      [100, cy - 7],
    )
    await label(color, 111.5, cy, 21)
  }
  g.restore()
}
