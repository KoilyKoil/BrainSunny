export const uid = () => crypto.randomUUID()
export const colors = ['sky', 'sun', 'lilac', 'mint', 'peach'] as const
export type Color = typeof colors[number]
export type Comment = { id: string; text: string }
export type Idea = { id: string; text: string; likes: string[]; archivedLikes?: number; comments: Comment[]; confirmed: boolean }
export type Topic = { id: string; title: string; body: string; color: Color; ideas: Idea[]; source?: string }
export type Line = { id: string; title: string; topics: Topic[] }
export type Project = { id: string; title: string; lines: Line[] }

export function defaultProject(id: string = uid()): Project {
  return {
    id,
    title: '기본 프로젝트',
    lines: [{
      id: uid(),
      title: '빈 카테고리',
      topics: [{
        id: uid(), title: '빈 주제', body: '', color: 'sky',
        ideas: [{
          id: uid(), text: '빈 의견', likes: [], confirmed: false,
          comments: [{ id: uid(), text: '빈 댓글' }],
        }],
      }],
    }],
  }
}

export const localKey = 'brainsunny.projects.v1'
export function loadProjects(): Project[] {
  const stored = localStorage.getItem(localKey)
  if (stored) {
    try {
      const projects: unknown = JSON.parse(stored)
      if (Array.isArray(projects) && projects.length && projects.every(isProject)) return projects
    } catch { /* Use the default board when saved data cannot be read. */ }
  }
  return []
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

