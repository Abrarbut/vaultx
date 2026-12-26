// Makes a card photo clearer: brighter, less grain, sharper print. Colours keep their balance.
const LIGHT = [0.3, 0.59, 0.11]

/** Average of the pixels around each pixel, `r` in every direction. */
function blur(src, w, h, r) {
  const mid = new Float32Array(src.length), out = new Float32Array(src.length), n = r * 2 + 1
  const pass = (from, to, lines, len, step, jump) => {
    for (let l = 0; l < lines; l++) {
      const at = (i) => from[l * jump + Math.min(len - 1, Math.max(0, i)) * step]
      let sum = 0
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < len; i++) { to[l * jump + i * step] = sum / n; sum += at(i + r + 1) - at(i - r) }
    }
  }
  pass(src, mid, h, w, 1, w)
  pass(mid, out, w, h, w, 1)
  return out
}

/** Changes the picture data in place. */
export function enhance({ data, width: w, height: h }) {
  const light = new Float32Array(w * h), count = new Uint32Array(256)
  for (let i = 0; i < light.length; i++) {
    light[i] = data[i * 4] * LIGHT[0] + data[i * 4 + 1] * LIGHT[1] + data[i * 4 + 2] * LIGHT[2]
    count[light[i] | 0]++
  }
  const level = (part) => { let n = 0, v = 0; while (v < 255 && (n += count[v]) < light.length * part) v++; return v }
  const dark = Math.min(40, level(0.005)), bright = level(0.98)
  // Limited, so a dark card stays dark and nothing is burnt out.
  const gain = Math.min(1.45, Math.max(1, 240 / Math.max(1, bright - dark * 0.7)))
  const r = Math.max(1, Math.round(Math.max(w, h) / 900)), soft = blur(light, w, h, r)
  // Most of a card is plain, so the usual difference between neighbours is camera noise. Print stands out far more.
  const steps = new Uint32Array(256)
  for (let i = 0; i < light.length; i++) steps[Math.min(255, Math.abs(light[i] - soft[i]) * 4) | 0]++
  let usual = 0
  for (let n = 0; usual < 255 && (n += steps[usual]) < light.length / 2;) usual++
  const grain = Math.max(5, usual + 1) // four times the usual difference
  for (let i = 0; i < light.length; i++) {
    const detail = light[i] - soft[i], print = Math.min(1, Math.max(0, Math.abs(detail) / grain - 0.6) / 0.9)
    const wanted = soft[i] + detail * (0.3 + print * 1.3)
    const v = (Math.min(255, Math.max(0, wanted)) - dark * 0.7) * gain, add = v - light[i] * gain
    for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * gain + add
  }
}
