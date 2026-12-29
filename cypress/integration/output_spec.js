import { getCroppedImg } from '../../docs/src/components/cropImage'
import { outputExampleCode } from '../../docs/src/examples/code'
import { computeCroppedArea } from '../../src/helpers'

function png(width, height, blocks) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  for (const [color, x, y, w, h] of blocks) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  return canvas.toDataURL()
}

async function exportCrop(src, area, rotation, flip) {
  const url = await getCroppedImg(src, area, rotation, flip)
  try {
    const result = new Image()
    result.src = url
    await result.decode()
    expect(result.naturalWidth).to.equal(area.width)
    expect(result.naturalHeight).to.equal(area.height)

    const canvas = document.createElement('canvas')
    canvas.width = area.width
    canvas.height = area.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(result, 0, 0)
    return ctx
  } finally {
    URL.revokeObjectURL(url)
  }
}

function expectPixel(ctx, x, y, rgb) {
  // Allow for JPEG compression, including at the very edges of a crop.
  const pixel = ctx.getImageData(x, y, 1, 1).data
  rgb.forEach((channel, i) => {
    expect(pixel[i], `channel ${i} at (${x}, ${y})`).to.be.closeTo(channel, 20)
  })
}

describe('Cropped output example', () => {
  it('waits for a replacement image and its crop before exporting', () => {
    const svg = (color) => ({
      headers: { 'content-type': 'image/svg+xml' },
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
        <rect width="400" height="300" fill="${color}" />
      </svg>`,
    })
    let release
    const pending = new Promise((resolve) => {
      release = resolve
    })
    cy.intercept('/red.svg', svg('red'))
    cy.intercept('/blue.svg', (req) => pending.then(() => req.reply(svg('blue'))))
    cy.intercept('/crop.html', {
      headers: { 'content-type': 'text/html' },
      body:
        '<style>.cropper {position:relative;width:320px;height:240px}</style>' +
        '<div id="root"></div><script src="/output.js"></script>',
    })
    cy.task('bundleOutputExample', outputExampleCode).then((body) => {
      cy.intercept('/output.js', { headers: { 'content-type': 'text/javascript' }, body })
    })
    cy.visit('/crop.html')
    cy.window().invoke('showImage', '/red.svg')
    cy.contains('button', 'Show cropped image').click()
    cy.get('img[alt="Cropped result"]').should('be.visible')
    cy.window().invoke('showImage', '/blue.svg')
    cy.get('img[src="/blue.svg"]').should('have.prop', 'complete', false)
    cy.contains('button', 'Show cropped image').then(($button) => {
      release()
      expect($button).to.be.disabled
      expect($button.parent().find('img[alt="Cropped result"]')).to.have.length(0)
    })
    cy.contains('button', 'Show cropped image').should('be.enabled').click()
    cy.get('img[alt="Cropped result"]')
      .should('be.visible')
      .then(async ([result]) => {
        await result.decode()
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.drawImage(result, 0, 0, 1, 1)
        expectPixel(ctx, 0, 0, [0, 0, 255])
      })
  })

  for (const source of ['URL', 'mounted image']) {
    it(`exports the center of a rotated percentage-sized SVG from a ${source}`, async () => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 3200 3200">
        <rect width="3200" height="3200" fill="blue" />
        <circle cx="1600" cy="1600" r="200" fill="red" />
      </svg>`
      const image = new Image()
      image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
      if (source === 'mounted image') {
        // WebKit can give this SVG different natural dimensions inside the cropper.
        image.style.width = image.style.height = '295px'
        document.body.appendChild(image)
      }
      try {
        await image.decode()
        // The crop coordinates are relative to the rotated bounding box.
        const center = Math.round(image.naturalWidth / Math.sqrt(2))
        const area = { x: center - 10, y: center - 10, width: 20, height: 20 }
        const result = await exportCrop(source === 'URL' ? image.src : image, area, 45)
        expectPixel(result, 10, 10, [255, 0, 0])
      } finally {
        image.remove()
      }
    })
  }

  it('keeps an off-center raster crop aligned after a flip and rotation', async () => {
    const src = png(160, 100, [
      ['blue', 0, 0, 160, 100],
      ['red', 0, 0, 40, 40],
    ])

    // The top-left square moves to the bottom right of the 100 by 160 output.
    const area = { x: 70, y: 125, width: 20, height: 30 }
    const result = await exportCrop(src, area, 90, { horizontal: true, vertical: false })
    expectPixel(result, 10, 15, [255, 0, 0])
  })

  it('exports successive selections flush with opposite PNG edges (#156, #470)', () => {
    const src = png(240, 90, [
      ['red', 0, 0, 120, 90],
      ['blue', 120, 0, 120, 90],
    ])
    cy.viewport(800, 400)
    cy.visit('/?img=' + encodeURIComponent(src))
    cy.get('#crop-area-width').should('have.text', '50')
    cy.contains('label', 'Save to hash').find('select').select('pixel')

    // Use the actual croppedAreaPixels emitted by the demo after each drag.
    function checkSelection(dragX, expectedX, color) {
      cy.get('[data-testid=container]')
        .trigger('mousedown', { clientX: 400, clientY: 200 })
        .trigger('mousemove', { clientX: 400 + dragX, clientY: 200 })
      // Drag updates run on the next animation frame. Release once the new crop is visible.
      cy.get('#crop-area-x').should('have.text', String((expectedX / 240) * 100))
      cy.get('[data-testid=container]').trigger('mouseup')
      cy.hash()
        .should('include', `,pixel,${expectedX},0,120,90,0`)
        .then(async (hash) => {
          const [x, y, width, height, rotation] = hash.split(',').slice(-5).map(Number)
          const result = await exportCrop(src, { x, y, width, height }, rotation)
          for (const col of [0, width - 1]) {
            for (const row of [0, height - 1]) expectPixel(result, col, row, color)
          }
          expectPixel(result, width / 2, height / 2, color)
        })
    }

    checkSelection(300, 0, [255, 0, 0])
    checkSelection(-400, 120, [0, 0, 255])
  })

  it('keeps all four quadrants aligned after zoom, rotation and a vertical flip', async () => {
    const src = png(240, 160, [
      ['red', 0, 0, 120, 80],
      ['lime', 120, 0, 120, 80],
      ['blue', 0, 80, 120, 80],
      ['yellow', 120, 80, 120, 80],
    ])
    const { croppedAreaPixels } = computeCroppedArea(
      { x: -7.5, y: 0 },
      { width: 120, height: 80, naturalWidth: 240, naturalHeight: 160 },
      { width: 60, height: 45 },
      4 / 3,
      1.5,
      45
    )
    const result = await exportCrop(src, croppedAreaPixels, 45, {
      horizontal: false,
      vertical: true,
    })
    expectPixel(result, 40, 4, [0, 0, 255])
    expectPixel(result, 76, 30, [255, 255, 0])
    expectPixel(result, 40, 56, [0, 255, 0])
    expectPixel(result, 4, 30, [255, 0, 0])
  })

  it('exports a small region beyond the usual canvas width limit (#91, #318)', async () => {
    // Keep the source short so the test exercises large coordinates without a huge bitmap.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="70000" height="80">
      <rect width="70000" height="80" fill="blue" />
      <rect x="69000" y="8" width="64" height="64" fill="red" />
    </svg>`
    const area = { x: 69008, y: 16, width: 48, height: 48 }
    const result = await exportCrop(`data:image/svg+xml,${encodeURIComponent(svg)}`, area)
    expectPixel(result, 24, 24, [255, 0, 0])
  })
})
