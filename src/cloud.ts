import { createClient } from '@supabase/supabase-js'
import { defaultProject, isProject, type Project } from './model'
import { AppError, type Locale } from './i18n'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
export type SharedProject = { id: string; owner: string; revision: number; data: Project }
export type Change = (draft: Project) => void

export async function getShared(): Promise<SharedProject[]> {
  const { data, error } = await supabase!.from('boards').select('id,owner,revision,data')
  if (error) throw error
  return data.filter(row => isProject(row.data))
}

export async function createAccountProject(project: Project) {
  const { error } = await supabase!.rpc('create_board', { board_data: project })
  if (error) throw error
}

export async function ensureDefaultProject(userId: string, boards: SharedProject[], locale: Locale) {
  if (boards.some(board => board.owner === userId)) return false

  // Concurrent first sign-ins must address the same board, even across devices.
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('brainsunny:default:' + userId)))
  bytes[6] = (bytes[6] & 0x0f) | 0x80
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('')
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
  await createAccountProject(defaultProject(id, locale))
  return true
}

export async function saveShared(id: string, change: Change) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: board, error } = await supabase!.from('boards').select('data,revision').eq('id', id).single()
    if (error) throw error
    if (!isProject(board.data)) throw new AppError('invalidBoard')
    const draft = structuredClone(board.data)
    change(draft)
    const { data, error: saveError } = await supabase!.rpc('save_board', {
      board_id: id, expected_revision: board.revision, board_data: draft,
    })
    if (saveError) throw saveError
    if (data) return
  }
  throw new AppError('saveConflict')
}
