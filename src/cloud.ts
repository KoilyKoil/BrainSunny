import { createClient } from '@supabase/supabase-js'
import { isProject, type Project } from './model'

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

export async function saveShared(id: string, change: Change) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: board, error } = await supabase!.from('boards').select('data,revision').eq('id', id).single()
    if (error) throw error
    if (!isProject(board.data)) throw new Error('공동 프로젝트 데이터를 읽을 수 없습니다.')
    const draft = structuredClone(board.data)
    change(draft)
    const { data, error: saveError } = await supabase!.rpc('save_board', {
      board_id: id, expected_revision: board.revision, board_data: draft,
    })
    if (saveError) throw saveError
    if (data) return
  }
  throw new Error('여러 변경이 동시에 발생했습니다. 잠시 후 다시 저장해 주세요.')
}
