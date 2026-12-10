import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, Cloud, Download, Folder, Heart, Info, Link2, LogIn, Menu, MessageCircle, Plus, Settings, Sun, Upload, X } from 'lucide-react'
import { colors, copyProject, defaultProject, exportProject, isProject, loadProjects, localKey, uid, type Color, type Idea, type Line, type Project, type Topic } from './model'
import { createAccountProject, ensureDefaultProject, getShared, saveShared, supabase, type Change, type SharedProject } from './cloud'
import { BoardScrollbar, ClotheslineTrack, CommentPanel, InlineForm } from './board'
import './style.css'

type Editor = {
  kind: 'line' | 'topic' | 'idea' | 'comment'
  line: string
  topic?: string
  idea?: string
  comment?: string
  edit?: { field: 'title' | 'body'; original: string }
}
const addLabels = { line: '빨랫줄 추가', topic: '주제 추가', idea: '의견 추가', comment: '댓글 추가' }
const editLabels = { line: '빨랫줄 이름 수정', topic: '주제 수정', idea: '의견 수정', comment: '댓글 수정' }
const palettes = { sky: '하늘', sun: '노랑', lilac: '보라', mint: '초록', peach: '분홍' }
const legacyLayoutKey = 'brainsunny.legacyLayout'
const swipeGuideKey = 'brainsunny.swipeGuideSeen'
const mobileLayoutQuery = '(max-width: 750px)' // Matches the mobile layout breakpoint in style.css.
const guestKey = 'brainsunny.localMode'
const emptyBoard: Project = { id: '', title: 'BrainSunny', lines: [] }
type DragSource = { kind: 'idea'; idea: Idea } | { kind: 'topic'; topic: Topic }
const appUrl = new URL(location.pathname.replace(/\/index\.html$/, '/'), location.origin)
const pendingInviteKey = 'brainsunny.invite:' + appUrl.pathname
const authReturn = new URLSearchParams(location.search).has('code') ||
  new URLSearchParams(location.hash.slice(1)).has('error')
const inviteFromHash = () => location.hash.match(/^#\/join\/([\da-f-]{36})$/i)?.[1]
const newLine = (): Line => ({ id: uid(), title: '새 빨랫줄', topics: [] })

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
      throw new Error('다른 사람이 이 글을 먼저 수정했습니다. 변경 내용을 복사한 뒤 글을 다시 열어 주세요.')
    }
    if (editor.kind === 'line' && line) line.title = replace(line.title, title)
    else if (editor.kind === 'topic' && topic) topic[edit.field] = replace(topic[edit.field], edit.field === 'title' ? title : body)
    else if (editor.kind === 'idea' && idea) idea.text = replace(idea.text, body)
    else if (editor.kind === 'comment' && comment) comment.text = replace(comment.text, body)
    else throw new Error('수정할 글을 찾을 수 없습니다.')
    return
  }

  if (editor.kind === 'topic' && line) line.topics.push({ id, title, body, color, ideas: [] })
  else if (editor.kind === 'idea' && topic) topic.ideas.push({ id, text: body, likes: [], comments: [], confirmed: false })
  else if (editor.kind === 'comment' && idea) idea.comments.push({ id, text: body })
  else throw new Error('추가할 위치를 찾을 수 없습니다.')
}

function ropeAt(x: number, y: number) {
  const lane = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-line]')
  const rope = lane?.querySelector('.rope')?.getBoundingClientRect()
  return rope && y >= rope.top && y <= rope.bottom ? lane : undefined
}

function dropLane(source: DragSource, x: number, y: number) {
  return source.kind === 'idea' ? ropeAt(x, y) : document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-line]')
}

function App() {
  const [guestMode, setGuestMode] = useState(() => localStorage.getItem(guestKey) === 'true')
  const [projects, setProjects] = useState(() => {
    const boards = loadProjects()
    return guestMode && !boards.length ? [defaultProject()] : boards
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
  const [dialog, setDialog] = useState<'share' | 'login' | 'info' | 'settings'>()
  const [menu, setMenu] = useState(false)
  const [legacyLayout, setLegacyLayout] = useState(() => {
    const savedLayout = localStorage.getItem(legacyLayoutKey)
    if (savedLayout === 'true' || savedLayout === 'false') return savedLayout === 'true'
    return window.matchMedia(mobileLayoutQuery).matches
  })
  const [swipeGuideSeen, setSwipeGuideSeen] = useState(() => localStorage.getItem(swipeGuideKey) === 'true')
  const [creatingProject, setCreatingProject] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [savingText, setSavingText] = useState(false)
  const [addingLine, setAddingLine] = useState(false)
  const [color, setColor] = useState<Color>('sky')
  const [invite, setInvite] = useState(initialInvite)
  const [link, setLink] = useState('')
  const [members, setMembers] = useState<{ id: string; email: string }[]>([])
  const [drop, setDrop] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const boardViewport = useRef<HTMLElement>(null)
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
    setMessage(typeof error === 'string' ? error : (error as { message?: string })?.message ?? '작업을 완료할 수 없습니다.')
  }

  function updateLegacyLayout(enabled: boolean) {
    setLegacyLayout(enabled)
    try { localStorage.setItem(legacyLayoutKey, String(enabled)) }
    catch { notify('이 브라우저에 설정을 저장할 수 없습니다.') }
  }

  function select(id: string) {
    window.clearTimeout(textClickTimer.current)
    closeEditor()
    finishDrag()
    setActive(id)
    setExpanded(undefined)
    setSelected(undefined)
    setMenu(false)
    setCreatingProject(false)
    boardViewport.current?.scrollTo(0, 0)
  }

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
      const created = await ensureDefaultProject(userId, boards)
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
    catch { setMessage('브라우저 저장 공간에 저장할 수 없습니다. JSON으로 내보내 주세요.') }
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
        notify('로그인 링크를 확인할 수 없습니다. 링크를 요청한 브라우저에서 새로 요청해 주세요.')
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
      notify('공동 프로젝트에 참여했습니다.')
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
      const lane = dropLane(pointer.source, pointer.x, pointer.y)
      const track = lane?.querySelector<HTMLElement>('.lane-scroll')
      if (track && pointer.source.kind === 'topic') {
        const { left, right } = track.getBoundingClientRect()
        if (pointer.x < left + 30) track.scrollLeft -= 12
        if (pointer.x > right - 30) track.scrollLeft += 12
      }
      setDrop(lane?.dataset.line)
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
    const timer = window.setTimeout(() => setMessage(''), 5300)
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
    if (!localProjects.current.length) updateLocalProjects(() => [defaultProject()])
    try { localStorage.setItem(guestKey, 'true') }
    catch { notify('이 브라우저에 설정을 저장할 수 없습니다.') }
    setGuestMode(true)
    setDialog(undefined)
    select(localProjects.current[0].id)
  }

  function canSwitchEditor() {
    if (savingText) return false
    if (!dirtyText.current) return true
    notify('입력한 내용을 저장하거나 취소해 주세요.')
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
      notify('내용을 입력해 주세요.')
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
    return <InlineForm label={current.edit ? editLabels[current.kind] : addLabels[current.kind]}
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
    }).then(() => notify('의견을 새 주제로 걸었습니다.')).catch(notify)
  }

  function moveTopic(topicId: string, lineId: string, beforeTopic?: string) {
    void mutate(draft => {
      const from = draft.lines.find(line => line.topics.some(topic => topic.id === topicId))
      const to = draft.lines.find(line => line.id === lineId)
      if (!from || !to) throw new Error('이동할 포스트잇 또는 빨랫줄을 찾을 수 없습니다.')
      const [topic] = from.topics.splice(from.topics.findIndex(item => item.id === topicId), 1)
      const index = to.topics.findIndex(item => item.id === beforeTopic)
      to.topics.splice(index === -1 ? to.topics.length : index, 0, topic)
    }).catch(notify)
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
    setDrop(dropLane(state.source, state.x, state.y)?.dataset.line)
  }

  function finishDrag(event?: PointerEvent, allowDrop = false) {
    const state = activeDrag.current
    if (!state || (event && event.pointerId !== state.id)) return
    activeDrag.current = null
    if (state.started) {
      blockClickUntil.current = Date.now() + 300
      const source = state.source
      const lane = allowDrop && event ? dropLane(source, event.clientX, event.clientY) : undefined
      if (event && lane?.dataset.line) {
        const card = Array.from(lane.querySelectorAll<HTMLElement>('[data-topic]')).find(item => {
          if (source.kind === 'topic' && item.dataset.topic === source.topic.id) return false
          const bounds = item.getBoundingClientRect()
          return event.clientX < bounds.left + bounds.width / 2
        })
        if (source.kind === 'idea') promote(source.idea, lane.dataset.line, card?.dataset.topic)
        else moveTopic(source.topic.id, lane.dataset.line, card?.dataset.topic)
      }
    }
    setDragging(false)
    setDrop(undefined)
  }

  async function importFile(file?: File) {
    if (!file || !canSwitchEditor()) return
    try {
      const input = JSON.parse(await file.text())
      if (input?.version !== 1 || !isProject(input.project)) throw new Error('BrainSunny에서 내보낸 JSON 파일을 선택해 주세요.')
      const board = copyProject(input.project)
      await storeProject(board)
      notify('내 프로젝트에 사본을 만들었습니다.')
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
    if (!selectedBoard || !supabase || !window.confirm(member.email + ' 님의 접근 권한을 해제할까요?')) return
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
      notify('이메일로 보낸 로그인 링크를 이 브라우저에서 열어 주세요.')
    } catch (error) { notify(error) }
    finally { setBusy(false) }
  }

  async function logout() {
    if (!canSwitchEditor()) return
    const { error } = await supabase!.auth.signOut()
    if (error) notify(error)
  }

  const dialogTitles = { info: '조작 튜토리얼', login: '이메일로 로그인', share: '프로젝트 공유', settings: '설정' }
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
        <button className="icon" aria-label="프로젝트 메뉴" aria-expanded={menu} aria-controls="projects-panel" disabled={!boardReady} onClick={() => setMenu(!menu)}><Menu size={21}/></button>
        <div className="brand"><span className="brand-icon"><Sun size={23}/></span>BrainSunny</div>
        <button className="icon tutorial-button" aria-label="조작 튜토리얼" onClick={() => setDialog('info')}><Info size={20}/></button>
      </div>
      <div className="top-actions">
        {boardReady && <span className="storage"><Cloud size={15}/> {user ? '계정에 저장' : '브라우저 저장'}</span>}
        {supabase && <button className="button auth-action" aria-label={user ? '로그아웃' : '로그인'} onClick={() => user ? void logout() : setDialog('login')}><LogIn size={16}/><span>{user ? '로그아웃' : '로그인'}</span></button>}
        <button className="button primary" onClick={() => supabase ? (selectedBoard && !owner ? notify('소유자가 초대 링크를 발급할 수 있습니다.') : void share()) : setDialog('share')} disabled={busy || !boardReady}><Link2 size={16}/> 공유</button>
      </div>
    </header>

    <div className="workspace">
      {menu && <button className="drawer-backdrop" tabIndex={-1} aria-label="프로젝트 메뉴 닫기" onClick={() => setMenu(false)}/>}
      <aside className="sidebar" id="projects-panel" aria-label="프로젝트" hidden={!menu}>
        <div className="nav-heading">프로젝트</div>
        <div className="nav-list">
          <div className="nav-label">내 프로젝트</div>
          {ownProjects.map(board => <button key={board.id} className={'project-link ' + (project.id === board.id ? 'active' : '')} onClick={() => { if (canSwitchEditor()) select(board.id) }}><Folder size={17}/><span>{board.title}</span><ChevronRight size={15}/></button>)}
          {joinedProjects.length > 0 && <div className="nav-label shared-label">공동 프로젝트</div>}
          {joinedProjects.map(board => <button key={board.id} className={'project-link ' + (project.id === board.id ? 'active' : '')} onClick={() => { if (canSwitchEditor()) select(board.id) }}><Cloud size={17}/><span>{board.data.title}</span><ChevronRight size={15}/></button>)}
          {creatingProject
            ? <InlineForm className="project-create" label="프로젝트 만들기" busy={busy} onSave={createProject} onCancel={() => setCreatingProject(false)}>
              <input name="title" aria-label="프로젝트 이름" placeholder="프로젝트 이름" maxLength={120} required/>
            </InlineForm>
            : <button className="new-project" onClick={() => setCreatingProject(true)}><Plus size={16}/> 새 프로젝트</button>}
        </div>
        <div className="file-actions">
          <button onClick={() => fileInput.current?.click()}><Upload size={16}/> 프로젝트 불러오기</button>
          <button disabled={!boardReady} onClick={() => exportProject(project)}><Download size={16}/> JSON 내보내기</button>
          <button onClick={() => setDialog('settings')}><Settings size={16}/> 설정</button>
          <input type="file" accept=".json,application/json" ref={fileInput} hidden onChange={event => { void importFile(event.target.files?.[0]); event.target.value = '' }}/>
        </div>
      </aside>

      <main className={legacyLayout ? 'main mobile-layout' : 'main'} aria-label={project.title} inert={menu}>
        {boardReady && <button className="board-sun" aria-label="빨랫줄 추가" title="빨랫줄 추가" disabled={addingLine} onClick={() => void addLine()}>
          <Sun aria-hidden="true" strokeWidth={2}/>
          <Plus className="sun-plus" aria-hidden="true" strokeWidth={2.6}/>
        </button>}
        {invite && !user && <div className="invite-banner">공동 프로젝트 초대가 도착했습니다. {supabase ? <button className="button" onClick={() => setDialog('login')}>로그인하여 참여</button> : '이 배포에는 협업 연결이 필요합니다.'}</div>}
        <section ref={boardViewport} className={'board ' + (dragging ? 'dragging' : '')} aria-label="빨랫줄 보드"
          onPointerMove={moveDrag} onPointerUp={event => finishDrag(event, true)} onPointerCancel={event => finishDrag(event)}
          onLostPointerCapture={event => finishDrag(event)}>
          <div className="lanes" ref={boardContent} key={project.id}>
            {!boardReady && !accessPrompt && <div className="board-status" role="status">
              {user && accountError
                ? <><p>계정의 프로젝트를 불러올 수 없습니다.</p><button className="button" onClick={() => void openAccount(user)}>다시 시도</button></>
                : '프로젝트를 불러오는 중…'}
            </div>}
            {project.lines.map(line => {
              const addTopic = () => openEditor({ kind: 'topic', line: line.id })
              const editingLine = editor?.kind === 'line' && editor.line === line.id ? editor : undefined
              const rename = () => openEditor({ kind: 'line', line: line.id, edit: { field: 'title', original: line.title } })
              return <section key={line.id} data-line={line.id} className={drop === line.id ? 'lane drop-target' : 'lane'} aria-labelledby={'line-' + line.id}>
                <ClotheslineTrack mobileLayout={legacyLayout} onSwipe={legacyLayout && !swipeGuideSeen ? dismissSwipeGuide : undefined} heading={<>
                  <h2 id={'line-' + line.id} hidden={Boolean(editingLine)}>
                    <button className="postit-text lane-title" title="클릭하여 빨랫줄 이름 수정" onClick={rename}>{line.title}</button>
                  </h2>
                  {editingLine && inlineForm(editingLine, 'line-edit', textField('빨랫줄 이름', 'title', editingLine.edit!.original))}
                  {legacyLayout && <button className="line-add" onClick={addTopic}><Plus size={15}/> 주제 추가</button>}
                </>}>
                  {legacyLayout ? <div className="rope" aria-hidden="true"/>
                    : <button className="rope" aria-label={line.title + ' 빨랫줄에 주제 추가'} title="빨랫줄을 더블클릭하여 주제 추가"
                      onClick={event => { if (event.detail === 0) addTopic() }} onDoubleClick={addTopic}/>}
                  {line.topics.map(topic => {
                    const isExpanded = expanded === topic.id
                    const confirmed = topic.ideas.some(idea => idea.confirmed)
                    const addIdea: Editor = { kind: 'idea', line: line.id, topic: topic.id }
                    const editingTopic = editor?.kind === 'topic' && editor.topic === topic.id ? editor : undefined
                    const editTopic = (field: 'title' | 'body'): Editor => ({ ...addIdea, kind: 'topic', edit: { field, original: topic[field] } })
                    return <div className="topic" key={topic.id} data-topic={topic.id}>
                      <div className={'note ' + topic.color + (confirmed ? ' note-confirmed' : '')}
                        onPointerDown={event => startDrag(event, { kind: 'topic', topic })}
                        onContextMenu={event => { if (!(event.target as Element).closest('form')) event.preventDefault() }}
                        onDoubleClick={legacyLayout ? undefined : () => { if (Date.now() >= blockClickUntil.current) openEditor(addIdea) }}>
                        <span className="clip" aria-hidden="true"/>
                        <button className="card-click" aria-label={topic.title + ' 의견 ' + topic.ideas.length + '개'}
                          aria-expanded={isExpanded} aria-controls={isExpanded ? 'topics-' + topic.id : undefined}
                          aria-describedby={confirmed ? 'confirmed-' + topic.id : undefined}
                          onKeyDown={event => onAddShortcut(event, () => openEditor(addIdea))}
                          onClick={event => {
                            if (event.detail < 2 && Date.now() >= blockClickUntil.current && canSwitchEditor()) {
                              closeEditor()
                              setExpanded(isExpanded ? undefined : topic.id)
                              setSelected(undefined)
                            }
                          }}/>
                        {editingTopic?.edit?.field === 'title'
                          ? inlineForm(editingTopic, 'note-title-edit', textField('주제 제목', 'title', editingTopic.edit.original))
                          : <button className="postit-text note-title" title="주제 제목 수정" onClick={event => editText(event, editTopic('title'))}>{topic.title}</button>}
                        {editingTopic?.edit?.field === 'body'
                          ? inlineForm(editingTopic, 'note-body-edit', textField('주제 본문', 'body', editingTopic.edit.original, false))
                          : <button className={'postit-text note-body' + (topic.body ? '' : ' empty-body')} title="주제 본문 수정"
                            onClick={event => editText(event, editTopic('body'))}>{topic.body || '본문 추가'}</button>}
                        <span className="note-bottom"><MessageCircle size={14} aria-hidden="true"/> <span aria-hidden="true">의견 {topic.ideas.length}개</span>
                          {confirmed && <span className="topic-confirmed-label" id={'confirmed-' + topic.id}>의견 확정됨</span>}
                          <ChevronDown aria-hidden="true" size={15} className={isExpanded ? 'up' : ''}/></span>
                        {topic.source && <button className="origin" onClick={() => openSource(topic.source!)} onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={14}/> 출처 의견</button>}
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
                              onPointerDown={event => { if (!editingIdea) startDrag(event, { kind: 'idea', idea }) }}
                              onContextMenu={event => event.preventDefault()}
                              onDoubleClick={legacyLayout ? undefined : () => { if (Date.now() >= blockClickUntil.current) openEditor(addComment) }}>
                              <button className="card-click" aria-label={`${idea.text} 좋아요 ${likeCount}개 댓글 ${commentCount}개`}
                                aria-expanded={isSelected} aria-controls={isSelected ? 'comments-' + idea.id : undefined}
                                onKeyDown={event => onAddShortcut(event, () => openEditor(addComment))}
                                onClick={event => {
                                  if (event.detail < 2 && Date.now() >= blockClickUntil.current && canSwitchEditor()) {
                                    closeEditor()
                                    setSelected(isSelected ? undefined : idea.id)
                                  }
                                }}/>
                              {idea.confirmed && <span className="confirmed-label"><Check size={14}/> 확정됨</span>}
                              {editingIdea
                                ? inlineForm(editingIdea, 'idea-edit', textField('의견', 'body', editingIdea.edit!.original))
                                : <button className="postit-text idea-text" title="의견 수정" onClick={event => editText(event, editIdea)}>{idea.text}</button>}
                              <span className="idea-count" aria-hidden="true">
                                <span><Heart size={14}/>{likeCount}</span>
                                <span><MessageCircle size={14}/>{commentCount}</span>
                              </span>
                            </div>
                            {isSelected && <>
                              <CommentPanel id={'comments-' + idea.id}>
                                <strong>댓글 {commentCount}개</strong>
                                {idea.comments.map(comment => <div key={comment.id}>
                                  {editor?.kind === 'comment' && editor.comment === comment.id
                                    ? inlineForm(editor, 'comment-text', textField('댓글', 'body', editor.edit!.original))
                                    : <button className="postit-text comment-text" title="댓글 수정"
                                      onClick={event => editText(event, { ...addComment, comment: comment.id, edit: { field: 'body', original: comment.text } })}>{comment.text}</button>}
                                </div>)}
                                {editor?.kind === 'comment' && editor.idea === idea.id && !editor.comment &&
                                  inlineForm(editor, 'comment-text', textField('댓글', 'body'))}
                                {legacyLayout && <button className="idea-action" onClick={() => openEditor(addComment)}><Plus size={15}/> 댓글 추가</button>}
                                {confirmable && <button className="idea-action" onClick={() => changeIdea(line, topic, idea, item => { item.confirmed = !idea.confirmed })}><Check size={15}/> {idea.confirmed ? '확정 취소' : '의견 확정'}</button>}
                              </CommentPanel>
                              <button className={'like ' + (idea.likes.includes(actor) ? 'liked' : '')} aria-label="좋아요" aria-pressed={idea.likes.includes(actor)} onClick={() => {
                                const liked = !idea.likes.includes(actor)
                                changeIdea(line, topic, idea, item => { item.likes = liked ? [...new Set([...item.likes, actor])] : item.likes.filter(like => like !== actor) })
                              }}><Heart size={15}/> {likeCount}</button>
                            </>}
                          </div>
                        })}
                        {editor?.kind === 'idea' && editor.topic === topic.id && !editor.idea &&
                          <div className="idea-wrap"><div className="idea idea-draft">{inlineForm(editor, 'idea-edit', textField('의견', 'body'))}</div></div>}
                        {legacyLayout && <button className="add-idea" onClick={() => openEditor(addIdea)}><Plus size={15}/> 의견 추가</button>}
                      </div>}
                    </div>
                  })}
                  {editor?.kind === 'topic' && editor.line === line.id && !editor.topic &&
                    <div className="topic"><div className={'note note-draft ' + color}>
                      <span className="clip" aria-hidden="true"/>
                      {inlineForm(editor, 'topic-create', <>
                        {textField('주제 제목', 'title')}
                        {textField('주제 본문', 'body', '', false)}
                        <div className="swatches" aria-label="포스트잇 색상">{colors.map(tone => <button type="button" key={tone} className={tone}
                          aria-label={palettes[tone]} aria-pressed={tone === color} onClick={() => setColor(tone)}>{tone === color && <Check size={13}/>}</button>)}</div>
                      </>)}
                    </div></div>}
                </ClotheslineTrack>
              </section>
            })}
          </div>
        </section>
        {legacyLayout && boardReady && <BoardScrollbar key={project.id} viewport={boardViewport} content={boardContent}/>}
        {dragging && dragSource && activeDrag.current && <div className="drag-preview" ref={dragPreview} aria-hidden="true"
          style={{ transform: `translate(${activeDrag.current.x + 13}px, ${activeDrag.current.y + 13}px)` }}>{dragSource.kind === 'topic' ? dragSource.topic.title : dragSource.idea.text}</div>}
      </main>
    </div>

    <dialog ref={modal} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); if (!busy && !accessPrompt) setDialog(undefined) }}>
      <div className="dialog-heading"><h2 id="dialog-title">{visibleDialog && dialogTitles[visibleDialog]}</h2>{!accessPrompt &&
        <button className="icon" aria-label="닫기" disabled={busy} onClick={() => setDialog(undefined)}><X size={20}/></button>}</div>
      {visibleDialog === 'settings' && <>
        <div className="settings-option">
          <label htmlFor="legacy-layout">모바일 UI 호환</label>
          <input id="legacy-layout" type="checkbox" checked={legacyLayout} aria-describedby="legacy-layout-description"
            onChange={event => updateLegacyLayout(event.target.checked)}/>
          <p id="legacy-layout-description">빨랫줄을 좌우로 밀어 메모를 볼 수 있습니다. 추가 버튼과 보드 오른쪽 세로 스크롤바를 사용합니다.</p>
        </div>
        <p className="settings-contact">문의: <a href="mailto:qwost9513@naver.com">qwost9513@naver.com</a></p>
      </>}
      {visibleDialog === 'info' && <dl className="tutorial">
        <dt>프로젝트</dt><dd>로고 왼쪽 메뉴에서 새 프로젝트를 만들거나 다른 프로젝트를 엽니다.</dd>
        <dt>빨랫줄</dt><dd>태양을 클릭하면 새 빨랫줄이 생깁니다. 줄 이름을 한 번 클릭하면 그 자리에서 수정할 수 있습니다.</dd>
        {legacyLayout && <><dt>가로 스크롤</dt><dd>빨랫줄이나 제목 행을 좌우로 밀면 옆에 있는 메모를 볼 수 있습니다.</dd></>}
        <dt>포스트잇과 댓글</dt><dd>{legacyLayout
          ? '빨랫줄의 주제 추가 버튼을 누르면 주제 입력칸이 열립니다. 카드를 펼치면 의견 추가와 댓글 추가 버튼이 나타납니다.'
          : '빨랫줄을 더블클릭하면 주제, 주제를 더블클릭하면 의견, 의견을 더블클릭하면 댓글 입력칸이 열립니다.'} 카드에 초점을 둔 뒤 + 키로도 추가할 수 있습니다. 카드 여백이나 개수를 누르면 하위 내용이 펼쳐집니다.</dd>
        <dt>텍스트 수정</dt><dd>글자를 클릭해 바로 수정하고 체크 버튼으로 저장합니다. Esc를 누르면 취소됩니다.</dd>
        <dt>주제 이동</dt><dd>대주제 카드를 눌러 같은 줄의 다른 위치나 다른 빨랫줄로 옮깁니다.</dd>
        <dt>의견을 주제로 만들기</dt><dd>의견 카드를 누른 채 빨랫줄까지 끌고 가서 놓습니다.</dd>
      </dl>}
      {visibleDialog === 'login' && <form onSubmit={event => void login(event)}>
        {invite && <p>공동 프로젝트에 참여하려면 로그인하세요.</p>}
        <label>이메일<input type="email" name="email" required autoFocus={Boolean(supabase)} disabled={!supabase}/></label>
        <button className="button primary" disabled={busy || !supabase}>로그인 링크 보내기</button>
        {accessPrompt && <button type="button" className="button" disabled={busy} onClick={continueLocal}>로그인 없이 계속(로컬 저장)</button>}
        {!supabase && <p>이 환경에서는 로컬 저장을 사용할 수 있습니다.</p>}
      </form>}
      {visibleDialog === 'share' && (link ? <div className="share-form">
        <label>초대 링크<input value={link} readOnly onFocus={event => event.target.select()}/></label>
        <button className="button primary" onClick={() => void navigator.clipboard.writeText(link).then(() => notify('초대 링크를 복사했습니다.')).catch(notify)}>링크 복사</button>
        <button className="button" disabled={busy} onClick={() => void share(true)}>새 링크 발급</button>
        {members.length > 0 && <section className="members" aria-label="프로젝트 멤버">
          <h3>참여 멤버</h3>
          {members.map(member => <div key={member.id}><span>{member.email}</span><button className="button" disabled={busy} onClick={() => void removeMember(member)}>접근 해제</button></div>)}
        </section>}
      </div> : <div className="share-form"><p>공동 편집에는 Supabase 연결이 필요합니다. 개인 보드는 JSON으로 내보내 공유할 수 있습니다.</p><button className="button primary" onClick={() => exportProject(project)}><Download size={16}/> JSON 내보내기</button></div>)}
      {message && dialogOpen && <p className="dialog-message" role="status">{message}</p>}
    </dialog>
    {message && !dialogOpen && <div className="toast" role="status">{message}</div>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App/>)
