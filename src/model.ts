export const uid = () => crypto.randomUUID()
export const colors = ['sky', 'sun', 'lilac', 'mint', 'peach'] as const
export type Color = typeof colors[number]
export type Comment = { id: string; text: string }
export type Idea = { id: string; text: string; likes: string[]; archivedLikes?: number; comments: Comment[]; confirmed: boolean }
export type Topic = { id: string; title: string; body: string; color: Color; ideas: Idea[]; source?: string }
export type Line = { id: string; title: string; topics: Topic[] }
export type Project = { id: string; title: string; lines: Line[] }

export function sample(): Project {
  const idea: Idea = { id: uid(), text: '한 사람씩 돌아가며 떠오르는 단어를 하나씩 보태요.', likes: [], archivedLikes: 3, comments: [{ id: uid(), text: '채팅으로 먼저 적고 동시에 공개해도 재밌겠어요.' }], confirmed: false }
  const topic = (title: string, body: string, color: Color, ideas: Idea[] = []): Topic => ({ id: uid(), title, body, color, ideas })
  return { id: uid(), title: '우리의 아이디어 정원', lines: [
    { id: uid(), title: '아이디어 모으기', topics: [
      topic('작은 아이스브레이커', '회의를 시작하기 전에 모두가 부담 없이 참여할 수 있는 질문을 모아봐요.', 'sky', [
        idea, { id: uid(), text: '오늘의 기분을 날씨에 빗대어 소개해요.', likes: [], archivedLikes: 2, comments: [], confirmed: false },
      ]),
      topic('스케치로 시작하기', '말로 설명하기 어려운 생각을 30초 스케치로 표현해 보면 어떨까요?', 'sky', [
        { id: uid(), text: '그림에 제목을 붙이고 한 문장으로 설명해요.', likes: [], comments: [], confirmed: false },
      ]),
      topic('질문을 뒤집어 보기', '문제를 반대로 묻고 예상 밖의 답을 찾아봐요.', 'sky'),
    ] },
    { id: uid(), title: '다음에 해볼 것', topics: [
      topic('10분 아이디어 실험', '다음 모임에서 아이디어 하나를 골라 작은 실험으로 옮겨봐요.', 'sky'),
      topic('아이디어 아카이브', '좋았던 생각은 다음 프로젝트에서도 다시 볼 수 있게 모아둬요.', 'sky'),
    ] },
  ] }
}

export const localKey = 'brainsunny.projects.v1'
export function loadProjects(): Project[] {
  const stored = localStorage.getItem(localKey)
  if (stored) {
    try {
      const projects: unknown = JSON.parse(stored)
      if (Array.isArray(projects) && projects.length && projects.every(isProject)) return projects
    } catch { /* Use the sample when saved data cannot be read. */ }
  }
  return [sample()]
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const strings = (value: Record<string, unknown>, keys: string[]) => keys.every(key => typeof value[key] === 'string')
export function isProject(value: unknown): value is Project {
  return record(value) && strings(value, ['id', 'title']) && Array.isArray(value.lines)
    && value.lines.every(line => record(line) && strings(line, ['id', 'title']) && Array.isArray(line.topics)
      && line.topics.every(topic => record(topic) && strings(topic, ['id', 'title', 'body'])
        && colors.some(color => color === topic.color) && (topic.source === undefined || typeof topic.source === 'string')
        && Array.isArray(topic.ideas) && topic.ideas.every(idea => record(idea) && strings(idea, ['id', 'text'])
          && typeof idea.confirmed === 'boolean' && Array.isArray(idea.likes)
          && idea.likes.every(like => typeof like === 'string')
          && (idea.archivedLikes === undefined || (typeof idea.archivedLikes === 'number' && Number.isSafeInteger(idea.archivedLikes) && idea.archivedLikes >= 0))
          && Array.isArray(idea.comments) && idea.comments.every(comment => record(comment) && strings(comment, ['id', 'text'])))))
}

export function copyProject(project: Project): Project {
  const ideaIds = new Map(project.lines.flatMap(line => line.topics.flatMap(topic => topic.ideas.map(idea => [idea.id, uid()] as const))))
  return { id: uid(), title: project.title, lines: project.lines.map(line => ({
    ...line, id: uid(), topics: line.topics.map(topic => ({
      ...topic, id: uid(), source: topic.source ? ideaIds.get(topic.source) : undefined,
      ideas: topic.ideas.map(idea => ({
        ...idea, id: ideaIds.get(idea.id)!, likes: [],
        archivedLikes: (idea.archivedLikes ?? 0) + idea.likes.length,
        comments: idea.comments.map(comment => ({ id: uid(), text: comment.text })),
      })),
    })),
  })) }
}

export function exportProject(project: Project) {
  const file = new Blob([JSON.stringify({ version: 1, project: copyProject(project) }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = (project.title.replace(/[<>:"/\\|?*]/g, '_') || 'BrainSunny') + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
