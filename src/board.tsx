import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Check, X } from 'lucide-react'

export function InlineForm({ label, className = '', busy = false, onChange, onSave, onCancel, children }: {
  label: string
  className?: string
  busy?: boolean
  onChange?: () => void
  onSave: (values: FormData) => void
  onCancel: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)

  useLayoutEffect(() => {
    const field = ref.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }, [])

  return <form ref={ref} className={'inline-form ' + className} aria-label={label} aria-busy={busy}
    onInput={onChange}
    onPointerDown={event => event.stopPropagation()}
    onDoubleClick={event => event.stopPropagation()}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape' && !busy) {
        event.stopPropagation()
        event.preventDefault()
        onCancel()
      }
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        if (!busy) event.currentTarget.requestSubmit()
      }
    }}
    onSubmit={event => {
      event.preventDefault()
      if (!busy) onSave(new FormData(event.currentTarget))
    }}>
    {children}
    <div className="inline-actions">
      <button type="submit" className="inline-save" aria-label="저장" title="저장" disabled={busy}><Check size={16}/></button>
      <button type="button" aria-label="취소" title="취소" disabled={busy} onClick={onCancel}><X size={16}/></button>
    </div>
  </form>
}

export function Scrollbar({ viewport, content, label, orientation = 'horizontal' }: {
  viewport: RefObject<HTMLElement | null>
  content: RefObject<HTMLElement | null>
  label: string
  orientation?: 'horizontal' | 'vertical'
}) {
  const vertical = orientation === 'vertical'
  const offset = vertical ? 'scrollTop' : 'scrollLeft'
  const [scrollbar, setScrollbar] = useState({ position: 0, limit: 0, visibleFraction: 1 })

  useEffect(() => {
    const track = viewport.current
    const body = content.current
    if (!track || !body) return

    const syncScrollbar = () => {
      const visible = vertical ? track.clientHeight : track.clientWidth
      const total = vertical ? track.scrollHeight : track.scrollWidth
      setScrollbar({
        position: track[offset],
        limit: total - visible,
        visibleFraction: total ? visible / total : 1,
      })
    }

    const observer = new ResizeObserver(syncScrollbar)
    observer.observe(track)
    observer.observe(body)
    track.addEventListener('scroll', syncScrollbar, { passive: true })
    syncScrollbar()
    return () => {
      observer.disconnect()
      track.removeEventListener('scroll', syncScrollbar)
    }
  }, [viewport, content, offset, vertical])

  if (scrollbar.limit <= 0) return null

  return <input className={'scrollbar ' + (vertical ? 'board-scrollbar' : 'lane-scrollbar')} type="range"
    aria-label={label} aria-orientation={orientation} min={0} max={scrollbar.limit} value={scrollbar.position}
    style={{ '--scroll-thumb-size': `${scrollbar.visibleFraction * 100}%` } as CSSProperties}
    onChange={event => {
      const track = viewport.current!
      track[offset] = event.currentTarget.valueAsNumber
      setScrollbar({ ...scrollbar, position: track[offset] })
    }}/>
}

export function ClotheslineTrack({ heading, scrollbarLabel, children }: {
  heading: ReactNode
  scrollbarLabel?: string
  children: ReactNode
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const notesRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const track = trackRef.current!
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let previousScroll = track.scrollLeft
    let angle = 0
    let velocity = 0
    let frame = 0
    let lastFrame = 0

    function reset() {
      cancelAnimationFrame(frame)
      frame = lastFrame = angle = velocity = 0
      track.style.removeProperty('--swing')
    }

    function animate(time: number) {
      const seconds = lastFrame ? Math.min((time - lastFrame) / 1000, 0.025) : 1 / 60
      lastFrame = time
      velocity -= (135 * angle + 18 * velocity) * seconds
      angle += velocity * seconds
      if (Math.abs(angle) < 0.025 && Math.abs(velocity) < 0.18) {
        reset()
        return
      }
      track.style.setProperty('--swing', `${Math.max(-3.6, Math.min(3.6, angle))}deg`)
      frame = requestAnimationFrame(animate)
    }

    function onScroll() {
      const delta = track.scrollLeft - previousScroll
      previousScroll = track.scrollLeft
      if (!delta || reducedMotion.matches) return
      // Moving the rope gives the cards a small impulse at their pinned edge.
      velocity = Math.max(-55, Math.min(55, velocity - delta * 1.15))
      if (!frame) frame = requestAnimationFrame(animate)
    }

    track.addEventListener('scroll', onScroll, { passive: true })
    reducedMotion.addEventListener('change', reset)
    return () => {
      reset()
      track.removeEventListener('scroll', onScroll)
      reducedMotion.removeEventListener('change', reset)
    }
  }, [])

  return <div className="lane-scroll" ref={trackRef}>
    <div className="lane-header">
      <div className="lane-heading">{heading}</div>
      {scrollbarLabel && <Scrollbar label={scrollbarLabel} viewport={trackRef} content={notesRef}/>}
    </div>
    <div className="notes" ref={notesRef}>{children}</div>
  </div>
}

export function CommentPanel({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [onRight, setOnRight] = useState(false)

  useLayoutEffect(() => {
    const panel = ref.current!
    const topic = panel.closest<HTMLElement>('.topic')
    const track = panel.closest<HTMLElement>('.lane-scroll')
    if (!topic || !track) return

    const placePanel = () => {
      // Use layout coordinates so the thread's rotation doesn't flip the panel from side to side.
      const rightRoom = track.clientWidth + track.scrollLeft - topic.offsetLeft - topic.offsetWidth
      setOnRight(rightRoom >= 229)
    }

    const observer = new ResizeObserver(placePanel)
    observer.observe(topic)
    observer.observe(track)
    track.addEventListener('scroll', placePanel, { passive: true })
    placePanel()
    return () => {
      observer.disconnect()
      track.removeEventListener('scroll', placePanel)
    }
  }, [])

  useLayoutEffect(() => {
    if (!onRight) return
    const panel = ref.current!
    const row = panel.parentElement!
    const ideas = row.parentElement!
    const reserveSpace = () => ideas.style.setProperty('--discussion-height', `${row.offsetTop + panel.offsetHeight}px`)
    const observer = new ResizeObserver(reserveSpace)
    observer.observe(panel)
    for (const sibling of ideas.children) observer.observe(sibling)
    reserveSpace()
    return () => {
      observer.disconnect()
      ideas.style.removeProperty('--discussion-height')
    }
  }, [onRight])

  return <div className={onRight ? 'comments comments-right' : 'comments'} id={id} ref={ref}>{children}</div>
}
