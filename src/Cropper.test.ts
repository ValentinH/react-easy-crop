import { vi } from 'vitest'
import Cropper, { CropperProps } from './Cropper'

const updateProps = (cropper: Cropper, props: Partial<CropperProps>) => {
  const prevProps = cropper.props
  Object.assign(cropper, { props: { ...prevProps, ...props } })
  cropper.componentDidUpdate(prevProps)
}

const createCropper = () => {
  const onCropComplete = vi.fn()
  const onCropAreaChange = vi.fn()
  const onInteractionStart = vi.fn()
  const onInteractionEnd = vi.fn()
  const cropper = new Cropper({
    ...Cropper.defaultProps,
    crop: { x: 0, y: 0 },
    onCropChange: (crop) => updateProps(cropper, { crop }),
    onZoomChange: (zoom) => updateProps(cropper, { zoom }),
    onCropComplete,
    onCropAreaChange,
    onInteractionStart,
    onInteractionEnd,
  })
  cropper.currentWindow = { setTimeout, removeEventListener: vi.fn() } as unknown as Window
  cropper.currentDoc = { removeEventListener: vi.fn() } as unknown as Document
  cropper.containerRef = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as HTMLDivElement
  cropper.containerRect = { width: 1000, height: 600 } as DOMRect
  cropper.mediaSize = { width: 1000, height: 600, naturalWidth: 2000, naturalHeight: 1200 }
  cropper.state = {
    ...cropper.state,
    cropSize: { width: 800, height: 600 },
    mediaObjectFit: 'contain',
  }
  vi.spyOn(cropper, 'setState').mockImplementation((state, callback) => {
    cropper.state = { ...cropper.state, ...(typeof state === 'object' ? state : {}) }
    callback?.()
  })
  return { cropper, onCropComplete, onCropAreaChange, onInteractionStart, onInteractionEnd }
}

const wheel = (cropper: Cropper, deltaY = -100) =>
  cropper.onWheel({
    deltaY,
    clientX: 400,
    clientY: 240,
    preventDefault: vi.fn(),
  } as unknown as WheelEvent)

describe('Wheel crop completion', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  test('keeps crop area live and completes once after the last wheel event', () => {
    const { cropper, onCropComplete, onCropAreaChange, onInteractionStart, onInteractionEnd } =
      createCropper()

    wheel(cropper)
    expect(cropper.props.zoom).toBe(1.5)
    expect(cropper.props.crop).toEqual({ x: 50, y: 30 })
    expect(onCropAreaChange).toHaveBeenCalledTimes(2)
    expect(onCropComplete).not.toHaveBeenCalled()

    vi.advanceTimersByTime(200)
    wheel(cropper)
    expect(cropper.props.zoom).toBe(2)
    expect(cropper.props.crop).toEqual({ x: 100, y: 60 })
    expect(onCropAreaChange).toHaveBeenCalledTimes(4)
    expect(onInteractionStart).toHaveBeenCalledExactlyOnceWith({ source: 'wheel' })
    vi.advanceTimersByTime(249)
    expect(onCropComplete).not.toHaveBeenCalled()
    expect(onInteractionEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onCropComplete).toHaveBeenCalledExactlyOnceWith(
      { x: 25, y: 20, width: 40, height: 50 },
      { x: 500, y: 240, width: 800, height: 600 }
    )
    expect(onInteractionEnd).toHaveBeenCalledExactlyOnceWith({ source: 'wheel' })
    vi.advanceTimersByTime(1000)
    expect(onCropComplete).toHaveBeenCalledTimes(1)

    wheel(cropper, 100)
    expect(onInteractionStart).toHaveBeenCalledTimes(2)
    expect(onCropComplete).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(250)
    expect(onCropComplete).toHaveBeenCalledTimes(2)
    expect(onInteractionEnd).toHaveBeenCalledTimes(2)

    updateProps(cropper, { zoom: 1 })
    expect(onCropComplete).toHaveBeenCalledTimes(3)
  })

  test('does not complete rejected wheel events or unchanged zoom', () => {
    const { cropper, onCropComplete, onInteractionStart } = createCropper()
    updateProps(cropper, { onWheelRequest: () => false })
    wheel(cropper)
    vi.runAllTimers()
    expect(cropper.props.zoom).toBe(1)
    expect(onInteractionStart).not.toHaveBeenCalled()
    expect(onCropComplete).not.toHaveBeenCalled()

    updateProps(cropper, { onWheelRequest: undefined })
    wheel(cropper, 100)
    vi.runAllTimers()
    expect(cropper.props.zoom).toBe(1)
    expect(onCropComplete).not.toHaveBeenCalled()
  })

  test('flushes pending completion when scroll zoom is disabled and supports re-enabling it', () => {
    const { cropper, onCropComplete, onInteractionStart } = createCropper()
    wheel(cropper)
    updateProps(cropper, { zoomWithScroll: false })
    expect(onCropComplete).toHaveBeenCalledTimes(1)
    vi.runAllTimers()
    expect(onCropComplete).toHaveBeenCalledTimes(1)
    updateProps(cropper, { zoom: 2 })
    expect(onCropComplete).toHaveBeenCalledTimes(2)

    updateProps(cropper, { zoomWithScroll: true })
    wheel(cropper)
    expect(onInteractionStart).toHaveBeenCalledTimes(2)
    expect(onCropComplete).toHaveBeenCalledTimes(2)
    vi.runAllTimers()
    expect(onCropComplete).toHaveBeenCalledTimes(3)
  })

  test('cancels pending completion on unmount', () => {
    const { cropper, onCropComplete, onInteractionEnd } = createCropper()
    vi.stubGlobal('window', cropper.currentWindow)
    wheel(cropper)
    cropper.componentWillUnmount()
    vi.runAllTimers()
    expect(onCropComplete).not.toHaveBeenCalled()
    expect(onInteractionEnd).not.toHaveBeenCalled()
  })

  test('keeps drag completion immediate without a second wheel completion', () => {
    const { cropper, onCropComplete } = createCropper()
    wheel(cropper)
    cropper.onDragStopped()
    expect(onCropComplete).toHaveBeenCalledTimes(1)
    vi.runAllTimers()
    expect(onCropComplete).toHaveBeenCalledTimes(1)
  })

  test('does not complete twice when a resize follows wheel zoom', () => {
    const { cropper, onCropComplete } = createCropper()
    wheel(cropper)
    vi.advanceTimersByTime(100)
    cropper.recomputeCropPosition({ isResizeTriggered: true })
    vi.advanceTimersByTime(150)
    expect(onCropComplete).toHaveBeenCalledTimes(1)
    vi.runAllTimers()
    expect(onCropComplete).toHaveBeenCalledTimes(1)
  })

  test('defers a settled resize until the wheel burst also settles', () => {
    const { cropper, onCropComplete } = createCropper()
    wheel(cropper)
    cropper.recomputeCropPosition({ isResizeTriggered: true })
    vi.advanceTimersByTime(200)
    wheel(cropper, 0)
    vi.advanceTimersByTime(50)
    expect(onCropComplete).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(onCropComplete).toHaveBeenCalledTimes(1)
    vi.runAllTimers()
    expect(onCropComplete).toHaveBeenCalledTimes(1)
  })
})
