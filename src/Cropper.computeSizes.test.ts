import { vi } from 'vitest'
import Cropper from './Cropper'

const scaledRect = { left: 10, top: 7.5, width: 380, height: 285 }
const fullRect = { left: 0, top: 0, width: 400, height: 300 }
const borderBoxStyle = { boxSizing: 'border-box', width: '400px', height: '300px' }
const paddedContentBoxStyle = {
  boxSizing: 'content-box',
  width: '320px',
  height: '220px',
  paddingLeft: '40px',
  paddingRight: '40px',
  paddingTop: '40px',
  paddingBottom: '40px',
  borderLeftWidth: '0px',
  borderRightWidth: '0px',
  borderTopWidth: '0px',
  borderBottomWidth: '0px',
}

function mockContainer(rect: typeof fullRect) {
  return { getBoundingClientRect: () => rect } as unknown as HTMLDivElement
}

function createCropper(
  rect: typeof fullRect,
  naturalWidth: number,
  naturalHeight: number,
  image?: string
) {
  const cropper = new Cropper({
    ...Cropper.defaultProps,
    crop: { x: 0, y: 0 },
    onCropChange: vi.fn(),
    image,
  })
  cropper.containerRef = mockContainer(rect)
  cropper.imageRef = {
    current: { naturalWidth, naturalHeight, offsetWidth: 400, offsetHeight: 300 },
  } as React.RefObject<HTMLImageElement>
  vi.spyOn(cropper, 'setState').mockReturnValue(undefined)
  return cropper
}

describe('Cropper container size', () => {
  afterEach(() => vi.unstubAllGlobals())

  test.each([
    ['a border-box container scaled by a transform', borderBoxStyle, scaledRect, 800, 600],
    ['a content-box container with padding', paddedContentBoxStyle, fullRect, 1600, 1200],
  ])('uses the border-box layout size for %s', (_, style, rect, naturalWidth, naturalHeight) => {
    vi.stubGlobal('getComputedStyle', () => style)
    const cropper = createCropper(rect, naturalWidth, naturalHeight)

    expect(cropper.computeSizes()).toEqual({ width: 400, height: 300 })
    expect(cropper.mediaSize).toMatchObject({ width: 400, height: 300 })
  })

  test('uses the viewBox size for an SVG without fixed dimensions', async () => {
    vi.stubGlobal('getComputedStyle', () => borderBoxStyle)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        text: async () => '<svg width="100%" height="100%" viewBox="0 0 3200 3200"></svg>',
      }))
    )
    // Browsers report a default 300x150 natural size for such SVGs.
    const cropper = createCropper(fullRect, 300, 150, 'https://example.com/image.svg')

    cropper.onMediaLoad()

    await vi.waitFor(() => expect(cropper.mediaSize.naturalWidth).toBe(3200))
    expect(cropper.mediaSize).toEqual({
      width: 300,
      height: 300,
      naturalWidth: 3200,
      naturalHeight: 3200,
    })
  })

  test('refreshes the container rect when the container position is saved', () => {
    vi.stubGlobal('getComputedStyle', () => borderBoxStyle)
    const cropper = createCropper(scaledRect, 800, 600)
    cropper.computeSizes()

    cropper.containerRef = mockContainer(fullRect)
    cropper.saveContainerPosition()

    expect(cropper.getPointOnContainer({ x: 200, y: 150 }, cropper.containerPosition)).toEqual({
      x: 0,
      y: 0,
    })
  })
})
