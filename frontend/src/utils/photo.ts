const LONGEST_SIDE = 1600
const HEIC = ['image/heic', 'image/heif']
const MAX_ORIGINAL_BYTES = 6_000_000

export interface EncodedPhoto {
  image_base64: string
  mime_type: string
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** Shrinks a photo for a quick upload. Redrawing it also drops hidden details such as the location. */
export async function encodePhoto(file: File): Promise<EncodedPhoto> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) throw new Error('Could not encode the photo')
    return { image_base64: await toBase64(blob), mime_type: 'image/jpeg' }
  } catch (error) {
    // Some browsers cannot open iPhone HEIC photos, but the server accepts them as they are.
    if (HEIC.includes(file.type) && file.size <= MAX_ORIGINAL_BYTES) return { image_base64: await toBase64(file), mime_type: file.type }
    throw error
  }
}
