import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, Cloud, Download, Folder, GripVertical, Heart, Info, Link2, LogIn, Menu, MessageCircle, Plus, Settings, Sun, Upload, X } from 'lucide-react'
import { colors, copyProject, defaultProject, exportProject, isProject, loadProjects, localKey, moveProjectIdea, reorderProjectLine, uid, type Color, type Idea, type IdeaSource, type Line, type Project, type Topic } from './model'
import { createAccountProject, ensureDefaultProject, getShared, saveShared, supabase, type Change, type SharedProject } from './cloud'
import { BoardScrollbar, ClotheslineTrack, CommentPanel, InlineForm } from './board'
import { AppError, errorMessageKey, languageKey, languages, readLanguagePreference, resolveLocale, translate, type LanguagePreference, type MessageKey, type Translate } from './i18n'
import './style.css'

type Editor = {
  kind: 'line' | 'topic' | 'idea' | 'comment'
  line: string
  topic?: string
  idea?: string
  comment?: string
  edit?: { field: 'title' | 'body'; original: string }
}
const addLabels = { line: 'addLine', topic: 'addTopic', idea: 'addIdea', comment: 'addComment' } as const
const editLabels = { line: 'editLine', topic: 'editTopic', idea: 'editIdea', comment: 'editComment' } as const
const legacyLayoutKey = 'brainsunny.legacyLayout'
const swipeGuideKey = 'brainsunny.swipeGuideSeen'
const mobileLayoutQuery = '(max-width: 750px)' // Matches the mobile layout breakpoint in style.css.
const guestKey = 'brainsunny.localMode'
const emptyBoard: Project = { id: '', title: 'BrainSunny', lines: [] }
type DragSource =
  | { kind: 'idea'; idea: Idea; topicId: string }
  | { kind: 'topic'; topic: Topic }
  | { kind: 'line'; line: Line }
type DropTarget =
  | { kind: 'idea'; lineId: string; topicId: string }
  | { kind: 'promote' | 'topic'; lineId: string; beforeTopic?: string }
  | { kind: 'line'; lineId: string; after: boolean }
const appUrl = new URL(location.pathname.replace(/\/index\.html$/, '/'), location.origin)
const pendingInviteKey = 'brainsunny.invite:' + appUrl.pathname
const authReturn = new URLSearchParams(location.search).has('code') ||
  new URLSearchParams(location.hash.slice(1)).has('error')
const inviteFromHash = () => location.hash.match(/^#\/join\/([\da-f-]{36})$/i)?.[1]

function initialInvite() {
  const directInvite = inviteFromHash()
  if (directInvite || !authReturn) return directInvite

  try {
    const pending = JSON.parse(localStorage.getItem(pendingInviteKey) ?? 'null')
    if (pending && typeof pending.token === 'string' && pending.expiresAt > Date.now()) return pending.token as string
  } catch { /* An unreadable or expired invite can be reopened from the shared link. */ }
  return undefined
}

function onAddShortcut(event: ReactKeyboardEvent<HTMLButtonElement>, add: () => void) {
  if (event.key !== '+' || event.repeat || event.nativeEvent.isComposing) return
  event.preventDefault()
  add()
}

function updateBoardText(draft: Project, editor: Editor, title: string, body: string, color: Color, id: string) {
  const line = draft.lines.find(item => item.id === editor.line)
  const topic = line?.topics.find(item => item.id === editor.topic)
  const idea = topic?.ideas.find(item => item.id === editor.idea)
  const comment = idea?.comments.find(item => item.id === editor.comment)
  const edit = editor.edit

  if (edit) {
    const replace = (current: string, value: string) => {
      if (value === edit.original) return current
      if (current === edit.original || current === value) return value
      throw new AppError('textConflict')
    }
    if (editor.kind === 'line' && line) line.title = replace(line.title, title)
    else if (editor.kind === 'topic' && topic) topic[edit.field] = replace(topic[edit.field], edit.field === 'title' ? title : body)
    else if (editor.kind === 'idea' && idea) idea.text = replace(idea.text, body)
    else if (editor.kind === 'comment' && comment) comment.text = replace(comment.text, body)
    else throw new AppError('missingText')
    return
  }

  if (editor.kind === 'topic' && line) line.topics.push({ id, title, body, color, ideas: [] })
  else if (editor.kind === 'idea' && topic) topic.ideas.push({ id, text: body, likes: [], comments: [], confirmed: false })
  else if (editor.kind === 'comment' && idea) idea.comments.push({ id, text: body })
  else throw new AppError('missingAddTarget')
}

function dropTarget(viewport: HTMLElement, source: DragSource, x: number, y: number): DropTarget | undefined {
  const hit = document.elementFromPoint(x, y)
  if (!hit || !viewport.contains(hit)) return
  const lane = hit.closest<HTMLElement>('[data-line]')
  if (source.kind === 'line') {
    const lanes = Array.from(viewport.querySelectorAll<HTMLElement>('[data-line]'))
    const target = lane ?? lanes.find(item => y < item.getBoundingClientRect().top) ?? lanes.at(-1)
    if (!target?.dataset.line || target.dataset.line === source.line.id) return
    const { top, height } = target.getBoundingClientRect()
    return { kind: 'line', lineId: target.dataset.line, after: y >= top + height / 2 }
  }
  if (!lane?.dataset.line) return
  const lineId = lane.dataset.line
  if (source.kind === 'idea') {
    const topicId = hit.closest('.note')?.closest<HTMLElement>('[data-topic]')?.dataset.topic
    if (topicId) return topicId === source.topicId ? undefined : { kind: 'idea', lineId, topicId }
    if (!hit.closest('.rope')) return
  }
  const beforeTopic = Array.from(lane.querySelectorAll<HTMLElement>('[data-topic]')).find(item => {
    if (source.kind === 'topic' && item.dataset.topic === source.topic.id) return false
    const bounds = item.getBoundingClientRect()
    return x < bounds.left + bounds.width / 2
  })?.dataset.topic
  return { kind: source.kind === 'idea' ? 'promote' : 'topic', lineId, beforeTopic }
}

function App() {
  const [language, setLanguage] = useState(readLanguagePreference)
  const [locale, setLocale] = useState(() => resolveLocale(language))
  const latestLocale = useRef(locale)
  const t: Translate = (key, params) => translate(locale, key, params)
  const newLine = (): Line => ({ id: uid(), title: t('newLine'), topics: [] })
  const [guestMode, setGuestMode] = useState(() => localStorage.getItem(guestKey) === 'true')
  const [projects, setProjects] = useState(() => {
    const boards = loadProjects()
    return guestMode && !boards.length ? [defaultProject(undefined, locale)] : boards
  })
  const localProjects = useRef(projects)
  const [shared, setShared] = useState<SharedProject[]>([])
  const [active, setActive] = useState<string | undefined>(projects[0]?.id)
  const [user, setUser] = useState<string>()
  const sessionUser = useRef<string | undefined>(undefined)
  const [authReady, setAuthReady] = useState(!supabase)
  const [accountError, setAccountError] = useState(false)
  const [expanded, setExpanded] = useState<string>()
  const [selected, setSelected] = useState<string>()
  const [editor, setEditor] = useState<Editor>()
  const [dialog, setDialog] = useState<'share' | 'login' | 'info' | 'settings' | 'moveIdea'>()
  const [ideaToMove, setIdeaToMove] = useState<IdeaSource>()
  const [destinationLine, setDestinationLine] = useState('')
  const [destinationTopic, setDestinationTopic] = useState('')
  const [menu, setMenu] = useState(false)
  const [legacyLayout, setLegacyLayout] = useState(() => {
    const savedLayout = localStorage.getItem(legacyLayoutKey)
    if (savedLayout === 'true' || savedLayout === 'false') return savedLayout === 'true'
    return window.matchMedia(mobileLayoutQuery).matches
  })
  const [swipeGuideSeen, setSwipeGuideSeen] = useState(() => localStorage.getItem(swipeGuideKey) === 'true')
  const [creatingProject, setCreatingProject] = useState(false)
  const [message, setMessage] = useState<MessageKey>()
  const [busy, setBusy] = useState(false)
  const [savingText, setSavingText] = useState(false)
  const [addingLine, setAddingLine] = useState(false)
  const [color, setColor] = useState<Color>('sky')
  const [invite, setInvite] = useState(initialInvite)
  const [link, setLink] = useState('')
  const [members, setMembers] = useState<{ id: string; email: string }[]>([])
  const [drop, setDrop] = useState<DropTarget>()
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const boardViewport = useRef<HTMLElement>(null)
  const pendingScrollTop = useRef<number | undefined>(undefined)
  const boardContent = useRef<HTMLDivElement>(null)
  const dragPreview = useRef<HTMLDivElement>(null)
  const selectedBoard = user ? shared.find(board => board.id === active) ?? shared.find(board => board.owner === user) ?? shared[0] : undefined
  const project = user ? selectedBoard?.data ?? emptyBoard
    : guestMode && authReady ? projects.find(board => board.id === active) ?? projects[0] ?? emptyBoard : emptyBoard
  const boardReady = Boolean(project.id)
  const accessPrompt = authReady && !user && !guestMode
  const owner = !selectedBoard || selectedBoard.owner === user
  const actor = selectedBoard ? user! : 'local'
  const confirmable = owner
  const activeDrag = useRef<{ id: number; x: number; y: number; started: boolean; source: DragSource } | null>(null)
  const blockClickUntil = useRef(0)
  const textClickTimer = useRef<number | undefined>(undefined)
  const dirtyText = useRef(false)
  const shownTutorials = useRef(new Set<string>())

  const dismissSwipeGuide = useCallback(() => {
    setSwipeGuideSeen(true)
    try { localStorage.setItem(swipeGuideKey, 'true') }
    catch { /* Remember the swipe for this session when storage is unavailable. */ }
  }, [])

  function notify(error: unknown) {
    setMessage(errorMessageKey(error))
  }

  function updateLanguage(preference: LanguagePreference) {
    setLanguage(preference)
    setLocale(resolveLocale(preference))
    try { localStorage.setItem(languageKey, preference) }
    catch { setMessage('settingsError') }
  }

  useLayoutEffect(() => {
    latestLocale.current = locale
    document.documentElement.lang = locale === 'zh' ? 'zh-Hans' : locale
    document.title = translate(locale, 'siteTitle')
  }, [locale])

  useEffect(() => {
    if (language !== 'auto') return
    const update = () => setLocale(resolveLocale('auto'))
    window.addEventListener('languagechange', update)
    return () => window.removeEventListener('languagechange', update)
  }, [language])

  function updateLegacyLayout(enabled: boolean) {
    setLegacyLayout(enabled)
    try { localStorage.setItem(legacyLayoutKey, String(enabled)) }
    catch { setMessage('settingsError') }
  }

  function select(id: string) {
    window.clearTimeout(textClickTimer.current)
    closeEditor()
    finishDrag()
    setActive(id)
    setExpanded(undefined)
    setSelected(undefined)
    if (dialog === 'moveIdea') setDialog(undefined)
    setMenu(false)
    setCreatingProject(false)
    boardViewport.current?.scrollTo(0, 0)
  }

  function preserveBoardScroll() {
    pendingScrollTop.current = boardViewport.current?.scrollTop
  }

  useLayoutEffect(() => {
    const viewport = boardViewport.current
    const position = pendingScrollTop.current
    pendingScrollTop.current = undefined
    if (viewport && position !== undefined && viewport.scrollTop !== position) viewport.scrollTop = position
  }, [expanded, selected])

  function updateLocalProjects(change: (current: Project[]) => Project[]) {
    const next = change(localProjects.current)
    localProjects.current = next
    setProjects(next)
  }

  async function refresh(expectedUser = user) {
    const boards = await getShared()
    if (expectedUser && sessionUser.current === expectedUser) {
      setShared(current => boards.map(board => {
        const previous = current.find(item => item.id === board.id)
        return previous && previous.revision > board.revision ? previous : board
      }))
    }
    return boards
  }

  async function openAccount(userId: string) {
    setAccountError(false)
    try {
      const boards = await getShared()
      if (sessionUser.current !== userId) return
      const created = await ensureDefaultProject(userId, boards, latestLocale.current)
      if (sessionUser.current !== userId) return
      if (created) await refresh(userId)
      else setShared(current => boards.map(board => {
        const latest = current.find(item => item.id === board.id)
        return latest && latest.revision > board.revision ? latest : board
      }))
    } catch (error) {
      if (sessionUser.current !== userId) return
      setAccountError(true)
      notify(error)
    }
  }

  useEffect(() => {
    if (!guestMode) return
    try { localStorage.setItem(localKey, JSON.stringify(projects)) }
    catch { setMessage('storageError') }
  }, [guestMode, projects])

  useEffect(() => {
    const client = supabase
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id
      if (sessionUser.current !== id) {
        sessionUser.current = id
        setShared([])
        setUser(id)
        setActive(undefined)
        setExpanded(undefined)
        setSelected(undefined)
        closeEditor()
        finishDrag()
        setDialog(undefined)
      }
      setAuthReady(true)
      if (event === 'INITIAL_SESSION' && !session && authReturn) {
        setMessage('loginLinkError')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !user) {
      setShared([])
      return
    }
    let loaded = false
    const update = () => { if (loaded) void refresh(user).catch(notify) }
    const channel = client.channel('brain-sunny-boards')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'boards' }, update)
      .subscribe(status => { if (status === 'SUBSCRIBED') update() })
    void openAccount(user).then(() => { loaded = true })
    window.addEventListener('focus', update)
    return () => { window.removeEventListener('focus', update); void client.removeChannel(channel) }
  }, [user])

  useEffect(() => {
    if (!invite || !user || !supabase || !boardReady) return
    const token = invite
    const join = async () => {
      const { data, error } = await supabase!.rpc('join_board', { invite_token: token })
      if (error) throw error
      localStorage.removeItem(pendingInviteKey)
      if (inviteFromHash() === token) history.replaceState(null, '', appUrl)
      setInvite(undefined)
      await refresh(user)
      if (sessionUser.current !== user) return
      select(data)
      setMessage('joined')
    }
    void join().catch(notify)
  }, [invite, user, boardReady])

  useEffect(() => {
    const update = () => setInvite(inviteFromHash())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    if (!menu) return
    const closeMenu = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !modal.current?.open) setMenu(false)
    }
    window.addEventListener('keydown', closeMenu)
    return () => window.removeEventListener('keydown', closeMenu)
  }, [menu])

  useEffect(() => {
    if (!dragging) return
    const timer = window.setInterval(() => {
      const viewport = boardViewport.current
      const pointer = activeDrag.current
      if (!viewport || !pointer) return
      const { top, bottom } = viewport.getBoundingClientRect()
      if (pointer.y < top + 48) viewport.scrollTop -= 14
      if (pointer.y > bottom - 48) viewport.scrollTop += 14
      const hit = document.elementFromPoint(pointer.x, pointer.y)
      const track = hit?.closest<HTMLElement>('.lane-scroll')
      if (track && viewport.contains(track) && pointer.source.kind !== 'line') {
        const { left, right } = track.getBoundingClientRect()
        if (pointer.x < left + 30) track.scrollLeft -= 12
        if (pointer.x > right - 30) track.scrollLeft += 12
      }
      setDrop(dropTarget(viewport, pointer.source, pointer.x, pointer.y))
    }, 35)
    return () => window.clearInterval(timer)
  }, [dragging])

  const visibleDialog = accessPrompt ? 'login' : dialog
  const dialogOpen = Boolean(visibleDialog)
  useEffect(() => {
    if (!boardReady || visibleDialog) return
    const key = 'brainsunny.tutorial.v1:' + (user ?? 'local')
    if (shownTutorials.current.has(key)) return
    shownTutorials.current.add(key)
    try {
      if (localStorage.getItem(key) === 'true') return
      localStorage.setItem(key, 'true')
    } catch { /* Show once per session when storage is unavailable. */ }
    setDialog('info')
  }, [boardReady, visibleDialog, user])

  useEffect(() => {
    if (dialogOpen && !modal.current?.open) modal.current?.showModal()
    if (!dialogOpen && modal.current?.open) modal.current.close()
  }, [dialogOpen])

  useEffect(() => () => window.clearTimeout(textClickTimer.current), [])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(undefined), 5300)
    return () => window.clearTimeout(timer)
  }, [message])

  async function mutate(change: Change) {
    if (!project.id) return
    if (selectedBoard) {
      await saveShared(selectedBoard.id, change)
      await refresh()
      return
    }
    updateLocalProjects(current => current.map(board => {
      if (board.id !== project.id) return board
      const draft = structuredClone(board)
      change(draft)
      return draft
    }))
  }

  function continueLocal() {
    if (!localProjects.current.length) updateLocalProjects(() => [defaultProject(undefined, locale)])
    try { localStorage.setItem(guestKey, 'true') }
    catch { setMessage('settingsError') }
    setGuestMode(true)
    setDialog(undefined)
    select(localProjects.current[0].id)
  }

  function canSwitchEditor() {
    if (savingText) return false
    if (!dirtyText.current) return true
    setMessage('unsaved')
    return false
  }

  function closeEditor() {
    window.clearTimeout(textClickTimer.current)
    dirtyText.current = false
    setEditor(undefined)
  }

  function openEditor(value: Editor) {
    if (!canSwitchEditor()) return
    window.clearTimeout(textClickTimer.current)
    setColor('sky')
    if (value.kind === 'idea' || value.kind === 'comment') setExpanded(value.topic)
    if (value.kind === 'comment') setSelected(value.idea)
    setEditor(value)
  }

  function editText(event: MouseEvent<HTMLButtonElement>, current: Editor) {
    window.clearTimeout(textClickTimer.current)
    if (Date.now() < blockClickUntil.current) return
    // Give a second pointer click time to turn the gesture into "add child".
    if (legacyLayout || event.detail === 0 || current.kind === 'comment') openEditor(current)
    else if (event.detail === 1) textClickTimer.current = window.setTimeout(() => openEditor(current), 480)
  }

  async function saveText(values: FormData, current: Editor) {
    const title = String(values.get('title') ?? '').trim()
    const body = String(values.get('body') ?? '').trim()
    const needsTitle = current.kind === 'line' || (current.kind === 'topic' && current.edit?.field !== 'body')
    const needsBody = current.kind === 'idea' || current.kind === 'comment'
    if ((needsTitle && !title) || (needsBody && !body)) {
      setMessage('emptyText')
      return
    }
    setSavingText(true)
    const id = uid()
    try {
      await mutate(draft => updateBoardText(draft, current, title, body, color, id))
      closeEditor()
    } catch (error) { notify(error) }
    finally { setSavingText(false) }
  }

  async function storeProject(board: Project) {
    if (user) {
      await createAccountProject(board)
      await refresh(user)
      if (sessionUser.current !== user) return
    } else {
      updateLocalProjects(items => [...items, board])
    }
    select(board.id)
  }

  async function createProject(values: FormData) {
    const title = String(values.get('title') ?? '').trim()
    if (!title) return
    if (!canSwitchEditor()) return
    setBusy(true)
    try { await storeProject({ id: uid(), title, lines: [newLine()] }) }
    catch (error) { notify(error) }
    finally { setBusy(false) }
  }

  async function addLine() {
    const line = newLine()
    setAddingLine(true)
    try {
      await mutate(draft => { draft.lines.push(line) })
      requestAnimationFrame(() => document.getElementById('line-' + line.id)?.scrollIntoView({ block: 'nearest' }))
    } catch (error) { notify(error) }
    finally { setAddingLine(false) }
  }

  function inlineForm(current: Editor, className: string, fields: ReactNode) {
    return <InlineForm t={t} label={t(current.edit ? editLabels[current.kind] : addLabels[current.kind])}
      className={className} busy={savingText} onChange={() => { dirtyText.current = true }}
      onSave={values => void saveText(values, current)} onCancel={closeEditor}>{fields}</InlineForm>
  }

  function textField(label: string, field: 'title' | 'body', original = '', required = true) {
    return field === 'title'
      ? <input type="text" name="title" aria-label={label} placeholder={label} defaultValue={original} maxLength={120} required={required} readOnly={savingText}/>
      : <textarea name="body" aria-label={label} placeholder={label} defaultValue={original} maxLength={12000} rows={2} required={required} readOnly={savingText}/>
  }

  function changeIdea(line: Line, topic: Topic, idea: Idea, action: (item: Idea) => void) {
    void mutate(draft => {
      const target = draft.lines.find(item => item.id === line.id)?.topics.find(item => item.id === topic.id)?.ideas.find(item => item.id === idea.id)
      if (target) action(target)
    }).catch(notify)
  }

  function promote(idea: Idea, lineId: string, beforeTopic?: string) {
    const id = uid()
    const first = idea.text.split('\n', 1)[0]
    const title = first.length > 45 ? first.slice(0, 45) + '…' : first
    void mutate(draft => {
      const topics = draft.lines.find(line => line.id === lineId)?.topics
      if (!topics) return
      const index = topics.findIndex(topic => topic.id === beforeTopic)
      topics.splice(index < 0 ? topics.length : index, 0, { id, title, body: first === idea.text && first === title ? '' : idea.text, color: 'sky', ideas: [], source: idea.id })
    }).then(() => setMessage('promoted')).catch(notify)
  }

  function moveTopic(topicId: string, lineId: string, beforeTopic?: string) {
    void mutate(draft => {
      const from = draft.lines.find(line => line.topics.some(topic => topic.id === topicId))
      const to = draft.lines.find(line => line.id === lineId)
      if (!from || !to) throw new AppError('missingTopicMove')
      const [topic] = from.topics.splice(from.topics.findIndex(item => item.id === topicId), 1)
      const index = to.topics.findIndex(item => item.id === beforeTopic)
      to.topics.splice(index === -1 ? to.topics.length : index, 0, topic)
    }).catch(notify)
  }

  async function moveIdea(source: IdeaSource, lineId: string, topicId: string) {
    await mutate(draft => moveProjectIdea(draft, source, lineId, topicId))
    setSelected(current => current === source.ideaId ? undefined : current)
    setMessage('ideaMoved')
  }

  function openMoveIdea(source: IdeaSource) {
    if (!canSwitchEditor()) return
    closeEditor()
    setIdeaToMove(source)
    setDestinationLine('')
    setDestinationTopic('')
    setMessage(undefined)
    setDialog('moveIdea')
  }

  async function submitIdeaMove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ideaToMove || !destinationLine || !destinationTopic || busy) return
    setBusy(true)
    try {
      await moveIdea(ideaToMove, destinationLine, destinationTopic)
      setDialog(undefined)
    } catch (error) { notify(error) }
    finally { setBusy(false) }
  }

  function moveLine(lineId: string, anchorId: string, after: boolean) {
    void mutate(draft => reorderProjectLine(draft, lineId, anchorId, after)).catch(notify)
  }

  function startDrag(event: PointerEvent<HTMLElement>, source: DragSource) {
    if (event.button !== 0 || !event.isPrimary) return
    const target = event.target as Element
    if (target.closest('.origin')) return
    target.setPointerCapture(event.pointerId)
    activeDrag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, source, started: false }
  }

  function moveDrag(event: PointerEvent) {
    const state = activeDrag.current
    if (!state || state.id !== event.pointerId) return
    if (!state.started) {
      if (Math.hypot(event.clientX - state.x, event.clientY - state.y) < 6) return
      if (!canSwitchEditor()) { finishDrag(event); return }
      window.clearTimeout(textClickTimer.current)
      state.started = true
      setDragging(true)
    }
    state.x = event.clientX
    state.y = event.clientY
    if (dragPreview.current) dragPreview.current.style.transform = `translate(${state.x + 13}px, ${state.y + 13}px)`
    if (boardViewport.current) setDrop(dropTarget(boardViewport.current, state.source, state.x, state.y))
  }

  function finishDrag(event?: PointerEvent, allowDrop = false) {
    const state = activeDrag.current
    if (!state || (event && event.pointerId !== state.id)) return
    activeDrag.current = null
    if (state.started) {
      blockClickUntil.current = Date.now() + 300
      const source = state.source
      const viewport = boardViewport.current
      const target = allowDrop && event && viewport ? dropTarget(viewport, source, event.clientX, event.clientY) : undefined
      if (target?.kind === 'idea' && source.kind === 'idea') {
        void moveIdea({ ideaId: source.idea.id, topicId: source.topicId }, target.lineId, target.topicId).catch(notify)
      } else if (target?.kind === 'promote' && source.kind === 'idea') {
        promote(source.idea, target.lineId, target.beforeTopic)
      } else if (target?.kind === 'topic' && source.kind === 'topic') {
        moveTopic(source.topic.id, target.lineId, target.beforeTopic)
      } else if (target?.kind === 'line' && source.kind === 'line') {
        moveLine(source.line.id, target.lineId, target.after)
      }
    }
    setDragging(false)
    setDrop(undefined)
  }

  async function importFile(file?: File) {
    if (!file || !canSwitchEditor()) return
    try {
      const input = JSON.parse(await file.text())
      if (input?.version !== 1 || !isProject(input.project)) throw new AppError('invalidImport')
      const board = copyProject(input.project)
      await storeProject(board)
      setMessage('copiedProject')
    } catch (error) { notify(error) }
  }

  async function share(rotate = false) {
    if (!supabase) return
    if (!user) { setDialog('login'); return }
    if (!selectedBoard) return
    setBusy(true)
    try {
      const id = selectedBoard.id
      const { data, error } = await supabase.rpc('board_invite', { board_id: id, rotate_token: rotate })
      if (error) throw error
      await refreshMembers(id)
      setLink(new URL('#/join/' + data, appUrl).toString())
      setDialog('share')
    } catch (error) { notify(error) }
    finally { setBusy(false) }
  }

  async function refreshMembers(id: string) {
    const { data, error } = await supabase!.rpc('list_board_members', { board_id: id })
    if (error) throw error
    setMembers(data)
  }

  async function removeMember(member: { id: string; email: string }) {
    if (!selectedBoard || !supabase || !window.confirm(t('removeMemberQuestion', { email: member.email }))) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('remove_board_member', { board_id: selectedBoard.id, member_id: member.id })
      if (error) throw error
      await refreshMembers(selectedBoard.id)
    } catch (error) { notify(error) }
    finally { setBusy(false) }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !canSwitchEditor()) return
    const email = String(new FormData(event.currentTarget).get('email'))
    setBusy(true)
    try {
      if (invite) {
        localStorage.setItem(pendingInviteKey, JSON.stringify({ token: invite, expiresAt: Date.now() + 60 * 60 * 1000 }))
      } else {
        localStorage.removeItem(pendingInviteKey)
      }
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: appUrl.href } })
      if (error) throw error
      setDialog(undefined)
      setMessage('signInSent')
    } catch (error) { notify(error) }
    finally { setBusy(false) }
  }

  async function logout() {
    if (!canSwitchEditor()) return
    const { error } = await supabase!.auth.signOut()
    if (error) notify(error)
  }

  const dialogTitles = { info: t('tutorial'), login: t('emailLogin'), share: t('shareProject'), settings: t('settings'), moveIdea: t('moveIdea') }
  const destinationTopics = project.lines.find(line => line.id === destinationLine)?.topics
    .filter(topic => topic.id !== ideaToMove?.topicId) ?? []
  const ownProjects = user ? shared.filter(board => board.owner === user).map(board => board.data) : projects
  const joinedProjects = user ? shared.filter(board => board.owner !== user) : []
  const dragSource = activeDrag.current?.source
  function openSource(source: string) {
    if (!canSwitchEditor()) return
    const topic = project.lines.flatMap(line => line.topics).find(item => item.ideas.some(idea => idea.id === source))
    if (!topic) return
    closeEditor()
    setExpanded(topic.id)
    setSelected(source)
    requestAnimationFrame(() => document.getElementById('idea-' + source)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
  }

  return <div className="app">
    <header className="topbar">
      <div className="brand-controls">
        <button className="icon" aria-label={t('projectMenu')} aria-expanded={menu} aria-controls="projects-panel" disabled={!boardReady} onClick={() => setMenu(!menu)}><Menu size={21}/></button>
        <div className="brand"><span className="brand-icon"><Sun size={23}/></span>BrainSunny</div>
        <button className="icon tutorial-button" aria-label={t('tutorial')} onClick={() => setDialog('info')}><Info size={20}/></button>
      </div>
      <div className="top-actions">
        {boardReady && <span className="storage"><Cloud size={15}/> {user ? t('accountStorage') : t('browserStorage')}</span>}
        {supabase && <button className="button auth-action" aria-label={user ? t('signOut') : t('signIn')} onClick={() => user ? void logout() : setDialog('login')}><LogIn size={16}/><span>{user ? t('signOut') : t('signIn')}</span></button>}
        <button className="button primary" onClick={() => supabase ? (selectedBoard && !owner ? setMessage('ownerInvite') : void share()) : setDialog('share')} disabled={busy || !boardReady}><Link2 size={16}/> {t('share')}</button>
      </div>
    </header>

    <div className="workspace">
      {menu && <button className="drawer-backdrop" tabIndex={-1} aria-label={t('closeMenu')} onClick={() => setMenu(false)}/>}
      <aside className="sidebar" id="projects-panel" aria-label={t('projects')} hidden={!menu}>
        <div className="nav-heading">{t('projects')}</div>
        <div className="nav-list">
          <div className="nav-label">{t('ownProjects')}</div>
          {ownProjects.map(board => <button key={board.id} className={'project-link ' + (project.id === board.id ? 'active' : '')} onClick={() => { if (canSwitchEditor()) select(board.id) }}><Folder size={17}/><span>{board.title}</span><ChevronRight size={15}/></button>)}
          {joinedProjects.length > 0 && <div className="nav-label shared-label">{t('sharedProjects')}</div>}
          {joinedProjects.map(board => <button key={board.id} className={'project-link ' + (project.id === board.id ? 'active' : '')} onClick={() => { if (canSwitchEditor()) select(board.id) }}><Cloud size={17}/><span>{board.data.title}</span><ChevronRight size={15}/></button>)}
          {creatingProject
            ? <InlineForm t={t} className="project-create" label={t('createProject')} busy={busy} onSave={createProject} onCancel={() => setCreatingProject(false)}>
              <input name="title" aria-label={t('projectName')} placeholder={t('projectName')} maxLength={120} required/>
            </InlineForm>
            : <button className="new-project" onClick={() => setCreatingProject(true)}><Plus size={16}/> {t('newProject')}</button>}
        </div>
        <div className="file-actions">
          <button onClick={() => fileInput.current?.click()}><Upload size={16}/> {t('importProject')}</button>
          <button disabled={!boardReady} onClick={() => exportProject(project)}><Download size={16}/> {t('exportJson')}</button>
          <button onClick={() => setDialog('settings')}><Settings size={16}/> {t('settings')}</button>
          <input type="file" accept=".json,application/json" ref={fileInput} hidden onChange={event => { void importFile(event.target.files?.[0]); event.target.value = '' }}/>
        </div>
      </aside>

      <main className={legacyLayout ? 'main mobile-layout' : 'main'} aria-label={project.title} inert={menu}>
        {boardReady && <button className="board-sun" aria-label={t('addLine')} title={t('addLine')} disabled={addingLine} onClick={() => void addLine()}>
          <Sun aria-hidden="true" strokeWidth={2}/>
          <Plus className="sun-plus" aria-hidden="true" strokeWidth={2.6}/>
        </button>}
        {invite && !user && <div className="invite-banner">{t('inviteReceived')} {supabase ? <button className="button" onClick={() => setDialog('login')}>{t('signInToJoin')}</button> : t('inviteUnavailable')}</div>}
        <section ref={boardViewport} className={'board ' + (dragging ? 'dragging' : '')} aria-label={t('board')}
          onPointerMove={moveDrag} onPointerUp={event => finishDrag(event, true)} onPointerCancel={event => finishDrag(event)}
          onLostPointerCapture={event => finishDrag(event)}>
          <div className="lanes" ref={boardContent} key={project.id}>
            {!boardReady && !accessPrompt && <div className="board-status" role="status">
              {user && accountError
                ? <><p>{t('accountLoadError')}</p><button className="button" onClick={() => void openAccount(user)}>{t('retry')}</button></>
                : t('loading')}
            </div>}
            {project.lines.map((line, lineIndex) => {
              const addTopic = () => openEditor({ kind: 'topic', line: line.id })
              const editingLine = editor?.kind === 'line' && editor.line === line.id ? editor : undefined
              const rename = () => openEditor({ kind: 'line', line: line.id, edit: { field: 'title', original: line.title } })
              const lineDrop = drop?.lineId === line.id ? drop : undefined
              return <section key={line.id} data-line={line.id} className="lane" aria-labelledby={'line-' + line.id}
                data-line-insert={lineDrop?.kind === 'line' ? (lineDrop.after ? 'after' : 'before') : undefined}
                data-rope-drop={lineDrop?.kind === 'topic' || lineDrop?.kind === 'promote' || undefined}>
                <ClotheslineTrack t={t} mobileLayout={legacyLayout} onSwipe={legacyLayout && !swipeGuideSeen ? dismissSwipeGuide : undefined} heading={<>
                  <h2 id={'line-' + line.id} hidden={Boolean(editingLine)}>
                    <button className="postit-text lane-title" title={t('lineNameHint')} onClick={rename}>{line.title}</button>
                  </h2>
                  {editingLine && inlineForm(editingLine, 'line-edit', textField(t('lineName'), 'title', editingLine.edit!.original))}
                  <button type="button" className="line-grip" aria-label={t('reorderLine')}
                    onPointerDown={event => startDrag(event, { kind: 'line', line })}
                    onKeyDown={event => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                      event.preventDefault()
                      const after = event.key === 'ArrowDown'
                      const neighbor = project.lines[lineIndex + (after ? 1 : -1)]
                      if (neighbor && canSwitchEditor()) moveLine(line.id, neighbor.id, after)
                    }}><GripVertical size={18} aria-hidden="true"/></button>
                  {legacyLayout && <button className="line-add" onClick={addTopic}><Plus size={15}/> {t('addTopic')}</button>}
                </>}>
                  {legacyLayout ? <div className="rope" aria-hidden="true"/>
                    : <button className="rope" aria-label={t('addToLine', { line: line.title })} title={t('ropeHint')}
                      onPointerDown={event => startDrag(event, { kind: 'line', line })}
                      onClick={event => { if (event.detail === 0) addTopic() }}
                      onDoubleClick={() => { if (Date.now() >= blockClickUntil.current) addTopic() }}/>}
                  {line.topics.map(topic => {
                    const isExpanded = expanded === topic.id
                    const confirmed = topic.ideas.some(idea => idea.confirmed)
                    const addIdea: Editor = { kind: 'idea', line: line.id, topic: topic.id }
                    const editingTopic = editor?.kind === 'topic' && editor.topic === topic.id ? editor : undefined
                    const editTopic = (field: 'title' | 'body'): Editor => ({ ...addIdea, kind: 'topic', edit: { field, original: topic[field] } })
                    return <div className="topic" key={topic.id} data-topic={topic.id}>
                      <div className={'note ' + topic.color + (confirmed ? ' note-confirmed' : '')}
                        data-idea-drop={lineDrop?.kind === 'idea' && lineDrop.topicId === topic.id || undefined}
                        onPointerDown={event => startDrag(event, { kind: 'topic', topic })}
                        onContextMenu={event => { if (!(event.target as Element).closest('form')) event.preventDefault() }}
                        onDoubleClick={legacyLayout ? undefined : () => { if (Date.now() >= blockClickUntil.current) openEditor(addIdea) }}>
                        <span className="clip" aria-hidden="true"/>
                        <button className="card-click" aria-label={topic.title + ' · ' + t('ideaCount', { count: topic.ideas.length })}
                          aria-expanded={isExpanded} aria-controls={isExpanded ? 'topics-' + topic.id : undefined}
                          aria-describedby={confirmed ? 'confirmed-' + topic.id : undefined}
                          onKeyDown={event => onAddShortcut(event, () => openEditor(addIdea))}
                          onClick={event => {
                            if (event.detail < 2 && Date.now() >= blockClickUntil.current && canSwitchEditor()) {
                              closeEditor()
                              preserveBoardScroll()
                              setExpanded(isExpanded ? undefined : topic.id)
                              setSelected(undefined)
                            }
                          }}/>
                        {editingTopic?.edit?.field === 'title'
                          ? inlineForm(editingTopic, 'note-title-edit', textField(t('topicTitle'), 'title', editingTopic.edit.original))
                          : <button className="postit-text note-title" title={t('editTopicTitle')} onClick={event => editText(event, editTopic('title'))}>{topic.title}</button>}
                        {editingTopic?.edit?.field === 'body'
                          ? inlineForm(editingTopic, 'note-body-edit', textField(t('topicBody'), 'body', editingTopic.edit.original, false))
                          : <button className={'postit-text note-body' + (topic.body ? '' : ' empty-body')} title={t('editTopicBody')}
                            onClick={event => editText(event, editTopic('body'))}>{topic.body || t('addBody')}</button>}
                        <span className="note-bottom"><MessageCircle size={14} aria-hidden="true"/> <span aria-hidden="true">{t('ideaCount', { count: topic.ideas.length })}</span>
                          {confirmed && <span className="topic-confirmed-label" id={'confirmed-' + topic.id}>{t('topicConfirmed')}</span>}
                          <ChevronDown aria-hidden="true" size={15} className={isExpanded ? 'up' : ''}/></span>
                        {topic.source && <button className="origin" onClick={() => openSource(topic.source!)} onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={14}/> {t('sourceIdea')}</button>}
                      </div>
                      {isExpanded && <div className="ideas" id={'topics-' + topic.id}>
                        {topic.ideas.map(idea => {
                          const isSelected = selected === idea.id
                          const likeCount = (idea.archivedLikes ?? 0) + idea.likes.length
                          const commentCount = idea.comments.length
                          const addComment: Editor = { ...addIdea, kind: 'comment', idea: idea.id }
                          const editIdea: Editor = { ...addComment, kind: 'idea', edit: { field: 'body', original: idea.text } }
                          const editingIdea = editor?.kind === 'idea' && editor.idea === idea.id ? editor : undefined
                          return <div key={idea.id} id={'idea-' + idea.id} className="idea-wrap">
                            <div className={idea.confirmed ? 'idea confirmed' : 'idea'} data-selected={isSelected}
                              onPointerDown={event => { if (!editingIdea) startDrag(event, { kind: 'idea', idea, topicId: topic.id }) }}
                              onContextMenu={event => event.preventDefault()}
                              onDoubleClick={legacyLayout ? undefined : () => { if (Date.now() >= blockClickUntil.current) openEditor(addComment) }}>
                              <button className="card-click" aria-label={t('ideaDetails', { idea: idea.text, likes: likeCount, comments: commentCount })}
                                aria-expanded={isSelected} aria-controls={isSelected ? 'comments-' + idea.id : undefined}
                                onKeyDown={event => onAddShortcut(event, () => openEditor(addComment))}
                                onClick={event => {
                                  if (event.detail < 2 && Date.now() >= blockClickUntil.current && canSwitchEditor()) {
                                    closeEditor()
                                    setSelected(isSelected ? undefined : idea.id)
                                  }
                                }}/>
                              {idea.confirmed && <span className="confirmed-label"><Check size={14}/> {t('confirmed')}</span>}
                              {editingIdea
                                ? inlineForm(editingIdea, 'idea-edit', textField(t('idea'), 'body', editingIdea.edit!.original))
                                : <button className="postit-text idea-text" title={t('editIdea')} onClick={event => editText(event, editIdea)}>{idea.text}</button>}
                              <span className="idea-count" aria-hidden="true">
                                <span><Heart size={14}/>{likeCount}</span>
                                <span><MessageCircle size={14}/>{commentCount}</span>
                              </span>
                            </div>
                            {legacyLayout && <button className="idea-action move-idea" onClick={() => openMoveIdea({ topicId: topic.id, ideaId: idea.id })}>{t('moveIdea')}</button>}
                            {isSelected && <>
                              <CommentPanel id={'comments-' + idea.id}>
                                <strong>{t('commentCount', { count: commentCount })}</strong>
                                {idea.comments.map(comment => <div key={comment.id}>
                                  {editor?.kind === 'comment' && editor.comment === comment.id
                                    ? inlineForm(editor, 'comment-text', textField(t('comment'), 'body', editor.edit!.original))
                                    : <button className="postit-text comment-text" title={t('editComment')}
                                      onClick={event => editText(event, { ...addComment, comment: comment.id, edit: { field: 'body', original: comment.text } })}>{comment.text}</button>}
                                </div>)}
                                {editor?.kind === 'comment' && editor.idea === idea.id && !editor.comment &&
                                  inlineForm(editor, 'comment-text', textField(t('comment'), 'body'))}
                                {legacyLayout && <button className="idea-action" onClick={() => openEditor(addComment)}><Plus size={15}/> {t('addComment')}</button>}
                                {confirmable && <button className="idea-action" onClick={() => changeIdea(line, topic, idea, item => { item.confirmed = !idea.confirmed })}><Check size={15}/> {idea.confirmed ? t('unconfirm') : t('confirmIdea')}</button>}
                              </CommentPanel>
                              <button className={'like ' + (idea.likes.includes(actor) ? 'liked' : '')} aria-label={t('like')} aria-pressed={idea.likes.includes(actor)} onClick={() => {
                                const liked = !idea.likes.includes(actor)
                                changeIdea(line, topic, idea, item => { item.likes = liked ? [...new Set([...item.likes, actor])] : item.likes.filter(like => like !== actor) })
                              }}><Heart size={15}/> {likeCount}</button>
                            </>}
                          </div>
                        })}
                        {editor?.kind === 'idea' && editor.topic === topic.id && !editor.idea &&
                          <div className="idea-wrap"><div className="idea idea-draft">{inlineForm(editor, 'idea-edit', textField(t('idea'), 'body'))}</div></div>}
                        {legacyLayout && <button className="add-idea" onClick={() => openEditor(addIdea)}><Plus size={15}/> {t('addIdea')}</button>}
                      </div>}
                    </div>
                  })}
                  {editor?.kind === 'topic' && editor.line === line.id && !editor.topic &&
                    <div className="topic"><div className={'note note-draft ' + color}>
                      <span className="clip" aria-hidden="true"/>
                      {inlineForm(editor, 'topic-create', <>
                        {textField(t('topicTitle'), 'title')}
                        {textField(t('topicBody'), 'body', '', false)}
                        <div className="swatches" aria-label={t('colors')}>{colors.map(tone => <button type="button" key={tone} className={tone}
                          aria-label={t(tone)} aria-pressed={tone === color} onClick={() => setColor(tone)}>{tone === color && <Check size={13}/>}</button>)}</div>
                      </>)}
                    </div></div>}
                </ClotheslineTrack>
              </section>
            })}
          </div>
        </section>
        {legacyLayout && boardReady && <BoardScrollbar t={t} key={project.id} viewport={boardViewport} content={boardContent}/>}
        {dragging && dragSource && activeDrag.current && <div className="drag-preview" ref={dragPreview} aria-hidden="true"
          style={{ transform: `translate(${activeDrag.current.x + 13}px, ${activeDrag.current.y + 13}px)` }}>{dragSource.kind === 'idea' ? dragSource.idea.text : dragSource.kind === 'line' ? dragSource.line.title : dragSource.topic.title}</div>}
      </main>
    </div>

    <dialog ref={modal} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); if (!busy && !accessPrompt) setDialog(undefined) }}>
      <div className="dialog-heading"><h2 id="dialog-title">{visibleDialog && dialogTitles[visibleDialog]}</h2>{!accessPrompt &&
        <button className="icon" aria-label={t('close')} disabled={busy} onClick={() => setDialog(undefined)}><X size={20}/></button>}</div>
      {visibleDialog === 'settings' && <>
        <div className="settings-option language-option">
          <label htmlFor="site-language">{t('language')}</label>
          <select id="site-language" value={language} onChange={event => updateLanguage(event.target.value as LanguagePreference)}>
            <option value="auto">{t('automatic')}</option>
            {Object.entries(languages).map(([code, label]) =>
              <option key={code} value={code} lang={code === 'zh' ? 'zh-Hans' : code}>{label}</option>)}
          </select>
        </div>
        <div className="settings-option">
          <label htmlFor="legacy-layout">{t('mobileUi')}</label>
          <input id="legacy-layout" type="checkbox" checked={legacyLayout} aria-describedby="legacy-layout-description"
            onChange={event => updateLegacyLayout(event.target.checked)}/>
          <p id="legacy-layout-description">{t('mobileDescription')}</p>
        </div>
        <p className="settings-contact">{t('contact')} · <a href="mailto:qwost9513@naver.com">qwost9513@naver.com</a></p>
      </>}
      {visibleDialog === 'moveIdea' && <form className="move-idea-form" onSubmit={event => void submitIdeaMove(event)}>
        <label>{t('destinationLine')}<select required value={destinationLine} disabled={busy} onChange={event => {
          setDestinationLine(event.target.value)
          setDestinationTopic('')
        }}>
          <option value="" disabled>{t('chooseLine')}</option>
          {project.lines.map(line => <option key={line.id} value={line.id}>{line.title}</option>)}
        </select></label>
        <label>{t('destinationTopic')}<select required value={destinationTopic} disabled={busy || !destinationTopics.length}
          onChange={event => setDestinationTopic(event.target.value)}>
          <option value="" disabled>{t('chooseTopic')}</option>
          {destinationTopics.map(topic => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
        </select></label>
        {destinationLine && !destinationTopics.length && <p role="status">{t('noDestination')}</p>}
        <button className="button primary" disabled={busy || !destinationTopics.some(topic => topic.id === destinationTopic)}>{t('move')}</button>
      </form>}
      {visibleDialog === 'info' && <dl className="tutorial">
        <dt>{t('projects')}</dt><dd>{t('tutorialProject')}</dd>
        <dt>{t('clothesline')}</dt><dd>{t('tutorialLine')}</dd>
        {legacyLayout && <><dt>{t('horizontalScroll')}</dt><dd>{t('tutorialSwipe')}</dd></>}
        <dt>{t('notesAndComments')}</dt><dd>{legacyLayout
          ? t('tutorialAddMobile')
          : t('tutorialAddDesktop')} {t('tutorialExpand')}</dd>
        <dt>{t('editText')}</dt><dd>{t('tutorialEdit')}</dd>
        <dt>{t('moveTopic')}</dt><dd>{t('tutorialTopicMove')}</dd>
        <dt>{t('moveIdea')}</dt><dd>{t(legacyLayout ? 'tutorialIdeaMoveMobile' : 'tutorialIdeaMoveDesktop')}</dd>
        <dt>{t('promoteIdea')}</dt><dd>{t('tutorialPromote')}</dd>
      </dl>}
      {visibleDialog === 'login' && <form onSubmit={event => void login(event)}>
        {invite && <p>{t('joinInstructions')}</p>}
        <label>{t('email')}<input type="email" name="email" required autoFocus={Boolean(supabase)} disabled={!supabase}/></label>
        <button className="button primary" disabled={busy || !supabase}>{t('sendLoginLink')}</button>
        {accessPrompt && <button type="button" className="button" disabled={busy} onClick={continueLocal}>{t('continueLocal')}</button>}
        {!supabase && <p>{t('localAvailable')}</p>}
      </form>}
      {visibleDialog === 'share' && (link ? <div className="share-form">
        <label>{t('inviteLink')}<input value={link} readOnly onFocus={event => event.target.select()}/></label>
        <button className="button primary" onClick={() => void navigator.clipboard.writeText(link).then(() => setMessage('linkCopied')).catch(notify)}>{t('copyLink')}</button>
        <button className="button" disabled={busy} onClick={() => void share(true)}>{t('newInvite')}</button>
        {members.length > 0 && <section className="members" aria-label={t('members')}>
          <h3>{t('memberHeading')}</h3>
          {members.map(member => <div key={member.id}><span>{member.email}</span><button className="button" disabled={busy} onClick={() => void removeMember(member)}>{t('removeAccess')}</button></div>)}
        </section>}
      </div> : <div className="share-form"><p>{t('localShare')}</p><button className="button primary" onClick={() => exportProject(project)}><Download size={16}/> {t('exportJson')}</button></div>)}
      {message && dialogOpen && <p className="dialog-message" role="status">{t(message)}</p>}
    </dialog>
    {message && !dialogOpen && <div className="toast" role="status">{t(message)}</div>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App/>)
