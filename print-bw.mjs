import {loadImage, createCanvas} from '@napi-rs/canvas'
import PDFDocument from 'pdfkit'
import fs from 'node:fs'

const [prefix='ti-01-04-round', count='16', size='165x205'] = process.argv.slice(2)
const [width, height] = size.split('x').map(mm => Number(mm)*72/25.4)
const base = 'dataset/' + prefix
const pdf = new PDFDocument({autoFirstPage:false})
pdf.pipe(fs.createWriteStream(base+'-bw.pdf'))

for (let page=1; page<=Number(count); page++) {
  const img = await loadImage(base+'-'+page+'.png')
  const {width:w, height:h} = img
  const ctx = createCanvas(w,h).getContext('2d')
  ctx.drawImage(img,0,0)
  const pixels = ctx.getImageData(0,0,w,h).data
  const stride = Math.ceil(w/8)
  const mask = Buffer.alloc(stride*h)
  let original=0, black=0
  // Расширяем контур примерно на 0,05 мм с каждой стороны при 16 пикс./мм.
  for(let y=1;y<h-1;y++) {
    for(let x=1,i=4*(y*w+1)+3;x<w-1;x++,i+=4) {
      const alpha=pixels[i]
      original+=alpha/255
      if(alpha>=90 || pixels[i-4]>=176 || pixels[i+4]>=176 ||
         pixels[i-4*w]>=176 || pixels[i+4*w]>=176) {
        mask[y*stride+(x>>3)] |= 128>>(x&7)
        black++
      }
    }
  }
  if (!black) throw Error('Пустой лист '+page)
  // Однобитный трафарет. Пустые участки листа остаются прозрачными.
  pdf.addPage({size:[width,height]})
  const ref = pdf.ref({Type:'XObject',Subtype:'Image',Width:w,Height:h,
    ImageMask:true,BitsPerComponent:1,Decode:[1,0],Interpolate:false})
  ref.end(mask)
  pdf.page.xobjects.Ink = ref
  pdf.addContent('q 0 g '+width+' 0 0 -'+height+' 0 '+height+' cm /Ink Do Q')
  console.log(page,(black/original).toFixed(2))
}
pdf.end()