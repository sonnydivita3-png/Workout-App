/** Retired programs kept as test fixtures for the importer, progression and history engines. Not bundled in the app. */
import normalized48wk from './normalized-48wk.json'
import legacyRecomp from './legacy-recomp.json'
import { importProgramJson } from '../importer'
import type { ProgramBlueprint } from '../schema'

export const FIXTURE_48WK_ID = 'durata-cut-vo2max-spine-48wk-2026'
export const FIXTURE_RECOMP_ID = 'recomp-vo2max-2027'
export { legacyRecomp, normalized48wk }

function load(raw: unknown, status: 'active' | 'archived'): ProgramBlueprint {
  const r = importProgramJson(raw, { status })
  if ('errors' in r) throw new Error(r.errors.join('; '))
  return r.blueprint
}
/** The 48-week normalized program, active. */
export const fixture48wk = (): ProgramBlueprint => load(normalized48wk, 'active')
/** The 50-week Recomp plan (durata-plan v1 format), archived. */
export const fixtureRecomp = (): ProgramBlueprint => load(legacyRecomp, 'archived')
