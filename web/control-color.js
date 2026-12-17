// A vision model can identify a colored control correctly while pointing just outside it.
// Refine its existing point only when one compact region of the named color is nearby.
const colors = /\b(red|orange|yellow|green|blue|purple)\b/gi;
const controls = /\b(?:button|switch|dial|knob|key|indicator|light|lever)\b/gi;
function namedColor(text) {
  if (typeof text !== 'string' || (text.match(controls) || []).length !== 1) return null;
  const names = text.match(colors);
  if (names?.length !== 1) return null;
  // "The button beside the green light" describes two objects.
  if (!/\b(?:red|orange|yellow|green|blue|purple)\s+(?:[\w-]+\s+){0,2}(?:button|switch|dial|knob|key|indicator|light|lever)\b/i.test(text)) return null;
  return names[0].toLowerCase();
}

function colorOf(r, g, b) {
  const high = Math.max(r, g, b), low = Math.min(r, g, b), delta = high - low;
  if (high < 64 || delta < 35 || delta < high * .35) return '';
  let hue = high === r ? (g - b) / delta : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue < 14 || hue >= 345) return 'red';
  if (hue < 43) return 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 165) return 'green';
  if (hue >= 195 && hue < 255) return 'blue';
  if (hue >= 255 && hue < 312) return 'purple';
  return '';
}

export function nearbyControl(pixels, width, height, target, color) {
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    const p = i * 4;
    if (colorOf(pixels[p], pixels[p + 1], pixels[p + 2]) === color) mask[i] = 1;
  }
  const x0 = target.x * width, y0 = target.y * height, side = Math.min(width, height);
  const queue = new Int32Array(mask.length), candidates = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    let head = 0, end = 0, sumX = 0, sumY = 0, distance = Infinity;
    let left = width, right = 0, top = height, bottom = 0;
    const visit = (p) => { if (mask[p]) { mask[p] = 0; queue[end++] = p; } };
    visit(i);
    while (head < end) {
      const p = queue[head++], x = p % width, y = Math.floor(p / width);
      sumX += x + .5; sumY += y + .5;
      left = Math.min(x, left); right = Math.max(x, right);
      top = Math.min(y, top); bottom = Math.max(y, bottom);
      distance = Math.min(distance, (x + .5 - x0) ** 2 + (y + .5 - y0) ** 2);
      if (x) visit(p - 1);
      if (x + 1 < width) visit(p + 1);
      if (y) visit(p - width);
      if (y + 1 < height) visit(p + width);
    }
    const w = right - left + 1, h = bottom - top + 1;
    const x = sumX / end, y = sumY / end;
    if (w < 4 || h < 4 || w > width * .48 || h > height * .48 || Math.min(w, h) < Math.max(w, h) * .40 ||
        end < .45 * w * h || distance > (.10 * side) ** 2 || Math.hypot(x - x0, y - y0) > .24 * side) continue;
    candidates.push({ x, y });
  }
  if (candidates.length !== 1) return null;
  return { ...target, x: candidates[0].x / width, y: candidates[0].y / height };
}

export async function checkControlPhoto(result, jpeg) {
  const target = result.target;
  if (!target || target.id || !jpeg) return target;
  const labelColor = namedColor(target.label), actionColor = namedColor(result.answer);
  if (labelColor && actionColor && labelColor !== actionColor) return target;
  const color = labelColor || actionColor;
  if (!color) return target;
  try {
    const image = new Image();
    image.src = 'data:image/jpeg;base64,' + jpeg;
    await image.decode();
    const scale = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return nearbyControl(data, canvas.width, canvas.height, target, color) || target;
  } catch {
    return target;
  }
}
