/**
 * Coordenadas embebidas en URLs de Google Maps (misma lógica que la API).
 */
export function extractLatLngFromGoogleMapsLink(linkRaw) {
  const link = String(linkRaw ?? '').trim()
  if (!link) return null
  const cleaned = link.replace(/\s+/g, '')

  const tryPair = (a, b) => {
    const lat = Number(a)
    const lng = Number(b)
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180
    ) {
      return { lat, lng }
    }
    return null
  }

  for (const re of [
    /!8m2!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
    /!8m1!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
  ]) {
    const m8 = cleaned.match(re)
    if (m8) {
      const p = tryPair(m8[1], m8[2])
      if (p) return p
    }
  }

  const d34All = [...cleaned.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/gi)]
  if (d34All.length > 0) {
    const isDirections = /\/dir\//i.test(cleaned) || /[?&]daddr=/i.test(cleaned)
    const isPlace = /\/place\//i.test(cleaned)
    let pick
    if (d34All.length === 1) {
      pick = d34All[0]
    } else if (isPlace && !isDirections) {
      pick = d34All[0]
    } else if (isDirections) {
      pick = d34All[d34All.length - 1]
    } else {
      pick = d34All[d34All.length - 1]
    }
    const p = tryPair(pick[1], pick[2])
    if (p) return p
  }

  const atAll = [...cleaned.matchAll(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/gi)]
  if (atAll.length > 0) {
    const isDirections = /\/dir\//i.test(cleaned) || /[?&]daddr=/i.test(cleaned)
    const isPlace = /\/place\//i.test(cleaned)
    const list =
      isDirections && !isPlace
        ? [...atAll].reverse()
        : isPlace && !isDirections
          ? atAll
          : atAll.length > 1
            ? isDirections
              ? [...atAll].reverse()
              : atAll
            : atAll
    for (const m of list) {
      const p = tryPair(m[1], m[2])
      if (p) return p
    }
  }

  for (const re of [
    /[?&](?:q|query|destination)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /[?&]ll=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /[?&]center=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
  ]) {
    const m = cleaned.match(re)
    if (m) {
      const p = tryPair(m[1], m[2])
      if (p) return p
    }
  }

  return null
}
