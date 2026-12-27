import { getCroppedImg } from '../../docs/src/components/cropImage'

async function expectRedCenter(src, area, rotation, flip) {
  const url = await getCroppedImg(src, area, rotation, flip)
  try {
    const result = new Image()
    result.src = url
    await result.decode()
    expect(result.naturalWidth).to.equal(area.width)
    expect(result.naturalHeight).to.equal(area.height)

    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(result, 0, 0)
    const [red, , blue] = ctx.getImageData(area.width / 2, area.height / 2, 1, 1).data
    // The example exports a JPEG, so allow for compression.
    expect(red).to.be.greaterThan(200)
    expect(blue).to.be.lessThan(50)
  } finally {
    URL.revokeObjectURL(url)
  }
}

describe('Cropped output example', () => {
  it('exports the center of a percentage-sized SVG from a rotated crop', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 3200 3200">
      <rect width="3200" height="3200" fill="blue" />
      <circle cx="1600" cy="1600" r="200" fill="red" />
    </svg>`
    const image = new Image()
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
    await image.decode()

    // The crop coordinates are relative to the rotated bounding box.
    const center = Math.round(image.naturalWidth / Math.sqrt(2))
    const area = { x: center - 10, y: center - 10, width: 20, height: 20 }
    await expectRedCenter(image.src, area, 45)
  })

  it('keeps an off-center raster crop aligned after a flip and rotation', async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 100
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'blue'
    ctx.fillRect(0, 0, 160, 100)
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 40, 40)

    // The top-left square moves to the bottom right of the 100 by 160 output.
    const area = { x: 70, y: 125, width: 20, height: 30 }
    await expectRedCenter(canvas.toDataURL(), area, 90, { horizontal: true, vertical: false })
  })
})
