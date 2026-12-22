import { vi } from 'vitest'
import Cropper from './Cropper'

describe('Cropper computeSizes', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('uses the container layout size when the container is scaled by a transform', () => {
    vi.stubGlobal('getComputedStyle', () => ({ width: '400px', height: '300px' }))
    const cropper = new Cropper({
      ...Cropper.defaultProps,
      crop: { x: 0, y: 0 },
      onCropChange: vi.fn(),
    })
    cropper.containerRef = {
      getBoundingClientRect: () => ({ left: 10, top: 7.5, width: 380, height: 285 }),
    } as unknown as HTMLDivElement
    cropper.imageRef = {
      current: { naturalWidth: 800, naturalHeight: 600, offsetWidth: 400, offsetHeight: 300 },
    } as React.RefObject<HTMLImageElement>
    vi.spyOn(cropper, 'setState').mockReturnValue(undefined)

    expect(cropper.computeSizes()).toEqual({ width: 400, height: 300 })
  })
})
