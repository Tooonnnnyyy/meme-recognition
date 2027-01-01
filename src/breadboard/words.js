// Turns parts, places and repairs into words.
export function partName(t, part) {
  if (!part) return ''
  if (part.type === 'wire') return part.color ? t('breadboard.part.wire', { color: t(`breadboard.color.${part.color}`) }) : t('breadboard.part.plainWire')
  if (part.type === 'led') return part.color ? t('breadboard.part.led', { color: t(`breadboard.color.${part.color}`) }) : t('breadboard.part.plainLed')
  return t(`breadboard.part.${part.type}`)
}

// Sentences one after the other; Chinese full stops take no space.
export const together = (t, ...said) => said.filter(Boolean).join(t.lang === 'zh' ? '' : ' ')

// Short, as printed beside a hole: "a12", "13", "GND".
export const placeTag = id => (id?.startsWith('pin:') ? id.slice(4) : id)

export function placeName(t, id) {
  if (!id?.startsWith('pin:')) return id
  const pin = id.slice(4); return /^\d+$/.test(pin) ? t('breadboard.place.pin', { pin }) : t('breadboard.place.power', { pin })
}

export function whyWrong(t, fix, parts) {
  const part = parts.find(p => p.id === fix.part)
  return t(`breadboard.why.${fix.reason}`, { part: partName(t, part), from: placeName(t, fix.from), to: placeName(t, fix.to) })
}
