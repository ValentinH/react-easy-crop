import useBaseUrl from '@docusaurus/useBaseUrl'
import { type ChangeEvent, type RefObject, useState } from 'react'
import Cropper, { type Area, type Point } from 'react-easy-crop'
import { ControlGroup } from './ExampleFrame'
import { getCroppedImg } from './cropImage'

type CropperExampleProps = {
  cropShape?: 'rect' | 'round'
  initialCroppedAreaPercentages?: Area
  media?: 'image' | 'video'
  output?: boolean
  showGrid?: boolean
  upload?: boolean
  ratio?: number
}

export default function CropperExample({
  cropShape = 'rect',
  initialCroppedAreaPercentages,
  media = 'image',
  output = false,
  showGrid = true,
  upload = false,
  ratio = 4 / 3,
}: CropperExampleProps) {
  const defaultImage = useBaseUrl('/img/dog.jpeg')
  const defaultVideo = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'
  const [image, setImage] = useState(defaultImage)
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [imageRef, setImageRef] = useState<RefObject<HTMLImageElement> | null>(null)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [croppedImage, setCroppedImage] = useState<string | null>(null)

  const isVideo = media === 'video'

  const canExport = !isVideo && imageLoaded && croppedAreaPixels !== null

  async function showCroppedImage() {
    const source = imageRef?.current
    if (!canExport || !source?.complete || !source.naturalWidth) {
      return
    }

    const result = await getCroppedImg(source, croppedAreaPixels, rotation)
    if (imageRef?.current === source) {
      setCroppedImage(result)
    } else if (result) {
      URL.revokeObjectURL(result)
    }
  }

  function onCropComplete(_: Area, croppedPixels: Area) {
    setCroppedAreaPixels(croppedPixels)
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    setImageLoaded(false)
    setCroppedAreaPixels(null)
    setImage(URL.createObjectURL(file))
    setCroppedImage(null)
  }

  return (
    <div className="example-shell">
      <div className="cropper-stage">
        <Cropper
          key={image}
          image={isVideo ? undefined : image}
          setImageRef={setImageRef}
          onMediaLoaded={({ naturalWidth, naturalHeight }) => {
            setImageLoaded(naturalWidth > 0 && naturalHeight > 0)
          }}
          mediaProps={output && !isVideo ? { crossOrigin: 'anonymous' } : undefined}
          video={isVideo ? defaultVideo : undefined}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={ratio}
          cropShape={cropShape}
          showGrid={showGrid}
          initialCroppedAreaPercentages={initialCroppedAreaPercentages}
          onCropChange={setCrop}
          onCropComplete={onCropComplete}
          onRotationChange={setRotation}
          onZoomChange={setZoom}
        />
      </div>

      <ControlGroup>
        <label>
          Zoom
          <input
            type="range"
            min="1"
            max="3"
            step="0.1"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          />
        </label>
        <label>
          Rotation
          <input
            type="range"
            min="0"
            max="360"
            value={rotation}
            onChange={(event) => setRotation(Number(event.target.value))}
          />
        </label>
        {upload ? <input type="file" accept="image/*" onChange={onFileChange} /> : null}
        {output ? (
          <button disabled={!canExport} onClick={showCroppedImage}>
            Show cropped image
          </button>
        ) : null}
      </ControlGroup>

      {croppedImage ? (
        <div className="cropped-preview">
          <img src={croppedImage} alt="Cropped result" />
        </div>
      ) : null}
    </div>
  )
}
