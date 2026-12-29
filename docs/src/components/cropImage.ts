import type { Area } from 'react-easy-crop'
import { getRadianAngle, rotateSize } from '../../../src/helpers'

export async function getCroppedImg(
  imageSrc: string | HTMLImageElement,
  pixelCrop: Area,
  rotation = 0,
  flip = { horizontal: false, vertical: false }
): Promise<string | null> {
  // A percentage-sized SVG can have different natural dimensions when loaded off the page.
  const image = typeof imageSrc === 'string' ? await createImage(imageSrc) : imageSrc
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    return null
  }

  const { naturalWidth: width, naturalHeight: height } = image
  const bounds = rotateSize(width, height, rotation)
  canvas.width = pixelCrop.width
  canvas.height = pixelCrop.height

  // Place the rotated image relative to the crop's top-left corner.
  ctx.translate(bounds.width / 2 - pixelCrop.x, bounds.height / 2 - pixelCrop.y)
  ctx.rotate(getRadianAngle(rotation))
  ctx.scale(flip.horizontal ? -1 : 1, flip.vertical ? -1 : 1)

  // Give percentage-sized SVGs the same viewport used to compute croppedAreaPixels.
  ctx.drawImage(image, -width / 2, -height / 2, width, height)

  return new Promise((resolve) => {
    canvas.toBlob((file) => {
      resolve(file ? URL.createObjectURL(file) : null)
    }, 'image/jpeg')
  })
}

function createImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.addEventListener('load', () => resolve(image))
    image.addEventListener('error', reject)
    image.setAttribute('crossOrigin', 'anonymous')
    image.src = url
  })
}
