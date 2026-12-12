import type { LatLng } from '../domain/types'
import type { Place } from './photon'

export type ReverseResult = { label: string; state?: string }

type NominatimReverse = {
  name?: string
  display_name?: string
  address?: Record<string, string>
}

export function mapNominatimReverse(json: NominatimReverse): ReverseResult {
  const a = json.address ?? {}
  const locality = a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality
  const street = [a.road, a.house_number].filter(Boolean).join(' ')
  const label = [json.name || street, locality].filter(Boolean).join(', ') || json.display_name || ''
  return { label, state: a.state }
}

export async function reverseGeocode(p: LatLng, signal?: AbortSignal): Promise<ReverseResult> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=pl&zoom=17&lat=${p.lat}&lon=${p.lng}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Nominatim ${res.status}`)
  return mapNominatimReverse(await res.json())
}

type NominatimSearchItem = {
  lat: string
  lon: string
  name?: string
  display_name: string
  address?: Record<string, string>
}

export function mapNominatimSearch(item: NominatimSearchItem): Place {
  const a = item.address ?? {}
  const locality = a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality
  const street = [a.road, a.house_number].filter(Boolean).join(' ')
  const label = item.name || street || locality || item.display_name.split(',')[0]
  const detail = [street !== label ? street : '', locality !== label ? locality : '', a.state, a.country]
    .filter(Boolean)
    .join(', ')
  return { label, detail, position: { lat: Number(item.lat), lng: Number(item.lon) }, state: a.state }
}

/**
 * Forward search via Nominatim. Its usage policy forbids autocomplete, so call this
 * only on an explicit user action (e.g. pressing Enter), never per keystroke.
 */
export async function searchPlacesNominatim(query: string, signal?: AbortSignal): Promise<Place[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&accept-language=pl&countrycodes=pl&limit=6&q=${encodeURIComponent(query)}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Nominatim ${res.status}`)
  return ((await res.json()) as NominatimSearchItem[]).map(mapNominatimSearch)
}
