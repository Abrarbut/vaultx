export const MAX_SIZE = 50 * 1024 * 1024 // 50 MB (matches bucket limit)
const BLOCKED = ["exe", "bat", "cmd", "com", "scr", "msi", "vbs", "jar"]

export const getExt = (name) =>
  name.includes(".") ? name.split(".").pop().toLowerCase() : ""

export function validateFile(file) {
  if (file.size === 0) return "File is empty"
  if (file.size > MAX_SIZE) return "Exceeds the 50 MB limit"
  const e = getExt(file.name)
  if (BLOCKED.includes(e)) return `.${e} files are not allowed`
  return null
}

export function fmtBytes(b) {
  if (b < 1024) return `${b} B`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`
  return `${(b / 1024 ** 3).toFixed(2)} GB`
}
export function previewKind(name) {
  const e = getExt(name)
  if (["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(e)) return "image"
  if (["mp3", "wav", "ogg", "m4a", "flac"].includes(e)) return "audio"
  if (["mp4", "webm", "mov"].includes(e)) return "video"
  if (e === "pdf") return "pdf"
  if (["txt", "md", "csv", "json", "xml", "yaml", "yml"].includes(e)) return "text"
  return null
}

export function typeCategory(name) {
  const e = getExt(name)
  if (["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(e)) return "image"
  if (["mp3", "wav", "ogg", "m4a", "flac"].includes(e)) return "audio"
  if (["mp4", "webm", "mov", "mkv"].includes(e)) return "video"
  if (e === "pdf") return "pdf"
  if (["doc", "docx", "rtf", "txt", "md"].includes(e)) return "document"
  if (["xls", "xlsx", "csv"].includes(e)) return "spreadsheet"
  if (["ppt", "pptx"].includes(e)) return "presentation"
  if (["json", "xml", "yaml", "yml"].includes(e)) return "data"
  if (["zip", "rar", "7z", "tar", "gz"].includes(e)) return "archive"
  return "other"
}

export const TYPE_FILTERS = [
  ["all", "All types"],
  ["pdf", "PDF"],
  ["document", "Documents"],
  ["spreadsheet", "Spreadsheets"],
  ["presentation", "Presentations"],
  ["image", "Images"],
  ["audio", "Audio"],
  ["video", "Video"],
  ["data", "Data files"],
  ["archive", "Archives"],
  ["other", "Other"],
]