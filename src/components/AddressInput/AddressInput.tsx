import { useEffect, useRef, useState } from 'react'
import { searchPlacesNominatim } from '../../api/nominatim'
import { searchPlaces, type Place } from '../../api/photon'
import styles from './AddressInput.module.css'

type Status = 'idle' | 'fallback' | 'searching' | 'empty' | 'error'

const STATUS_TEXT: Record<Exclude<Status, 'idle'>, string> = {
  fallback: 'Podpowiedzi niedostępne — naciśnij Enter, aby wyszukać',
  searching: 'Szukam…',
  empty: 'Nic nie znaleziono',
  error: 'Wyszukiwanie niedostępne — naciśnij Enter, aby spróbować ponownie',
}

type Props = {
  value: string
  placeholder: string
  onSelect: (place: Place) => void
  'aria-label'?: string
}

export function AddressInput({ value, placeholder, onSelect, ...rest }: Props) {
  const [text, setText] = useState(value)
  const [results, setResults] = useState<Place[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  /** Shown in the dropdown when there are no results to list. */
  const [status, setStatus] = useState<Status>('idle')
  const dirty = useRef(false)
  const fallbackCtrl = useRef<AbortController | null>(null)

  useEffect(() => {
    setText(value)
    dirty.current = false
  }, [value])

  useEffect(() => {
    if (!dirty.current || text.trim().length < 3) {
      setResults([])
      setStatus('idle')
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      searchPlaces(text, ctrl.signal).then(
        (r) => {
          setResults(r)
          setActive(0)
          setStatus(r.length ? 'idle' : 'empty')
          setOpen(true)
        },
        () => {
          if (ctrl.signal.aborted) return
          // Photon unreachable: offer an explicit (Enter) Nominatim search instead.
          setResults([])
          setStatus('fallback')
          setOpen(true)
        },
      )
    }, 300)
    return () => {
      clearTimeout(t)
      ctrl.abort()
      fallbackCtrl.current?.abort()
    }
  }, [text])

  const searchFallback = () => {
    fallbackCtrl.current?.abort()
    const ctrl = (fallbackCtrl.current = new AbortController())
    setStatus('searching')
    setOpen(true)
    searchPlacesNominatim(text, ctrl.signal).then(
      (r) => {
        setResults(r)
        setActive(0)
        setStatus(r.length ? 'idle' : 'empty')
      },
      () => {
        if (!ctrl.signal.aborted) setStatus('error')
      },
    )
  }

  const choose = (place: Place) => {
    setOpen(false)
    setResults([])
    dirty.current = false
    setText(place.label)
    onSelect(place)
  }

  return (
    <div className={styles.wrap}>
      <input
        {...rest}
        className={styles.input}
        placeholder={placeholder}
        value={text}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-autocomplete="list"
        onChange={(e) => {
          dirty.current = true
          setText(e.target.value)
        }}
        onFocus={(e) => {
          e.target.select()
          if (results.length) setOpen(true)
        }}
        onBlur={() => {
          setOpen(false)
          if (!text.trim()) setText(value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !results.length && (status === 'fallback' || status === 'error')) {
            e.preventDefault()
            searchFallback()
            return
          }
          if (!open || !results.length) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => (a + 1) % results.length)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => (a - 1 + results.length) % results.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            choose(results[active])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {open && results.length > 0 && (
        <ul className={styles.list} role="listbox">
          {results.map((r, i) => (
            <li
              key={`${r.position.lat},${r.position.lng},${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? styles.active : undefined}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(r)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className={styles.pin} aria-hidden>
                📍
              </span>
              <span>
                <span className={styles.label}>{r.label}</span>
                {r.detail && <span className={styles.detail}>{r.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && results.length === 0 && status !== 'idle' && (
        <div className={styles.list} role="status">
          <div className={styles.hint}>{STATUS_TEXT[status]}</div>
        </div>
      )}
    </div>
  )
}
