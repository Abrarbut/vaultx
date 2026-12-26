export const SIZE = 384 // width and height of a saved profile photo
export const MAX_ZOOM = 4
const MAX_SOURCE = 1600 // phone cameras make huge pictures; this is plenty for a small photo

/** Makes a picture ready to edit, from a file or an address. Redrawing also drops hidden data such as its location. */
export async function loadPicture(from) {
  const url = typeof from === "string" ? from : URL.createObjectURL(from)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, MAX_SOURCE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext("2d")
    ctx.fillStyle = "#fff" // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } catch {
    throw new Error("This picture could not be opened. Try a JPG or PNG.")
  } finally {
    if (url !== from) URL.revokeObjectURL(url)
  }
}

export function rotatePicture(picture) {
  const canvas = document.createElement("canvas")
  canvas.width = picture.height
  canvas.height = picture.width
  const ctx = canvas.getContext("2d")
  ctx.translate(canvas.width, 0)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(picture, 0, 0)
  return canvas
}

// ---------- Crop: a square inside the picture, given by its centre and the zoom ----------
export const cropSide = ({ width, height }, zoom) => Math.min(width, height) / zoom

export const startCrop = ({ width, height }) => ({ zoom: 1, x: width / 2, y: height / 2 })

/** Keeps the zoom in range and the square inside the picture. */
export function fitCrop(picture, crop) {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom))
  const half = cropSide(picture, zoom) / 2
  const within = (v, size) => Math.min(size - half, Math.max(half, v))
  return { zoom, x: within(crop.x, picture.width), y: within(crop.y, picture.height) }
}

// ---------- Filters ----------
// Worked out here because Safari does not support the canvas "filter" setting.
// Each row makes one new colour from red, green and blue, plus a fixed amount.
const saturate = (s) => {
  const [r, g, b] = [0.2126, 0.7152, 0.0722].map((v) => v * (1 - s))
  return [[r + s, g, b, 0], [r, g + s, b, 0], [r, g, b + s, 0]]
}
export const FILTERS = [
  { id: "original", label: "Original" },
  { id: "vivid", label: "Vivid", matrix: saturate(1.5) },
  { id: "warm", label: "Warm", matrix: [[1.1, 0.04, 0, 6], [0, 1.02, 0, 2], [0, 0, 0.86, 0]] },
  { id: "cool", label: "Cool", matrix: [[0.88, 0, 0, 0], [0, 1, 0, 2], [0, 0.04, 1.1, 8]] },
  { id: "soft", label: "Soft", matrix: saturate(0.75).map(([r, g, b]) => [r * 0.85, g * 0.85, b * 0.85, 34]) },
  { id: "mono", label: "B&W", matrix: saturate(0) },
  { id: "sepia", label: "Sepia", matrix: [[0.393, 0.769, 0.189, 0], [0.349, 0.686, 0.168, 0], [0.272, 0.534, 0.131, 0]] },
]

/** Changes the colours of RGBA pixels in place. */
export function applyMatrix(pixels, matrix) {
  if (!matrix) return pixels
  const [m, n, o] = matrix
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
    pixels[i] = m[0] * r + m[1] * g + m[2] * b + m[3]
    pixels[i + 1] = n[0] * r + n[1] * g + n[2] * b + n[3]
    pixels[i + 2] = o[0] * r + o[1] * g + o[2] * b + o[3]
  }
  return pixels
}

export function drawPhoto(canvas, picture, crop, filterId) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  const side = cropSide(picture, crop.zoom)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(picture, crop.x - side / 2, crop.y - side / 2, side, side, 0, 0, canvas.width, canvas.height)
  const matrix = FILTERS.find((f) => f.id === filterId)?.matrix
  if (!matrix) return
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  applyMatrix(image.data, matrix)
  ctx.putImageData(image, 0, 0)
}

export const toJpeg = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This picture could not be used."))), "image/jpeg", 0.88))
