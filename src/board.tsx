import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Check, Hand, MoveHorizontal, X } from 'lucide-react'
import type { Translate } from './i18n'

export function InlineForm({ t, label, className = '', busy = false, onChange, onSave, onCancel, children }: {
  t: Translate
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
      <button type="submit" className="inline-save" aria-label={t('save')} title={t('save')} disabled={busy}><Check size={16}/></button>
      <button type="button" aria-label={t('cancel')} title={t('cancel')} disabled={busy} onClick={onCancel}><X size={16}/></button>
    </div>
  </form>
}

export function BoardScrollbar({ t, viewport, content }: {
  t: Translate
  viewport: RefObject<HTMLElement | null>
  content: RefObject<HTMLElement | null>
}) {
  const [scrollbar, setScrollbar] = useState({ position: 0, limit: 0, visibleFraction: 1 })

  useEffect(() => {
    const track = viewport.current
    const body = content.current
    if (!track || !body) return

    const syncScrollbar = () => {
      const { clientHeight, scrollHeight, scrollTop } = track
      setScrollbar({
        position: scrollTop,
        limit: scrollHeight - clientHeight,
        visibleFraction: scrollHeight ? clientHeight / scrollHeight : 1,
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
  }, [viewport, content])

  if (scrollbar.limit <= 0) return null

  return <input className="board-scrollbar" type="range"
    aria-label={t('verticalScroll')} aria-orientation="vertical" min={0} max={scrollbar.limit} value={scrollbar.position}
    style={{ '--scroll-thumb-size': `${scrollbar.visibleFraction * 100}%` } as CSSProperties}
    onChange={event => {
      const track = viewport.current!
      track.scrollTop = event.currentTarget.valueAsNumber
      setScrollbar({ ...scrollbar, position: track.scrollTop })
    }}/>
}

export function ClotheslineTrack({ t, heading, mobileLayout, onSwipe, children }: {
  t: Translate
  heading: ReactNode
  mobileLayout: boolean
  onSwipe?: () => void
  children: ReactNode
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const notesRef = useRef<HTMLDivElement>(null)
  const swipeStart = useRef<number | null>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const canSwipe = mobileLayout && (edges.left || edges.right)

  useLayoutEffect(() => {
    if (!mobileLayout) return
    const track = trackRef.current!

    function syncEdges() {
      const { scrollLeft, scrollWidth, clientWidth } = track
      const limit = scrollWidth - clientWidth
      const left = scrollLeft > 1
      const right = limit - scrollLeft > 1
      setEdges(current => current.left === left && current.right === right ? current : { left, right })
      return Math.max(0, Math.min(limit, scrollLeft))
    }

    function onScroll() {
      const position = syncEdges()
      if (onSwipe && swipeStart.current !== null && Math.abs(position - swipeStart.current) > 5) {
        swipeStart.current = null
        onSwipe()
      }
    }

    const observer = new ResizeObserver(syncEdges)
    observer.observe(track)
    observer.observe(notesRef.current!)
    track.addEventListener('scroll', onScroll, { passive: true })
    syncEdges()
    return () => {
      observer.disconnect()
      track.removeEventListener('scroll', onScroll)
      swipeStart.current = null
    }
  }, [mobileLayout, onSwipe])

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

  return <div className="lane-scroll" ref={trackRef} tabIndex={canSwipe ? 0 : undefined}
    data-more-left={mobileLayout && edges.left || undefined} data-more-right={mobileLayout && edges.right || undefined}
    onTouchStart={canSwipe && onSwipe ? event => {
      const target = event.target as Element
      swipeStart.current = event.touches.length === 1 && target.closest('.lane-header, .rope')
        ? event.currentTarget.scrollLeft : null
    } : undefined}
    onTouchEnd={() => { swipeStart.current = null }} onTouchCancel={() => { swipeStart.current = null }}>
    <div className="lane-header">
      <div className="lane-heading">{heading}</div>
      {canSwipe && <div className="lane-swipe-area">
        {onSwipe && <span className="lane-swipe-hint">
          <Hand size={15} aria-hidden="true"/><MoveHorizontal size={15} aria-hidden="true"/> {t('swipe')}
        </span>}
      </div>}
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
