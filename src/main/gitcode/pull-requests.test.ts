import { expect, it, vi } from 'vitest'
import { gitCodeBranchReview, gitCodeSlug } from './pull-requests'

import { gitCodeRequest } from './api-request'
vi.mock('./api-request', () => ({ gitCodeRequest: vi.fn() }))

it('recognizes only GitCode repository paths on supported transports', () => {
  for (const remote of [
    'https://gitcode.com/team/repo.git',
    'git@gitcode.com:team/repo.git',
    'ssh://git@gitcode.com/team/repo'
  ]) {
    expect(gitCodeSlug(remote)).toBe('team/repo')
  }
  for (const remote of [
    'https://gitcode.com.invalid/team/repo',
    'https://gitcode.com/../repo',
    'git@github.com:team/repo'
  ]) {
    expect(gitCodeSlug(remote)).toBeNull()
  }
})

it('skips identically named fork branches and only surfaces merged reviews at the checked-out head', async () => {
  const pr = {
    number: 8,
    title: 'Review',
    state: 'merged',
    updated_at: '2026-01-01T00:00:00Z',
    head: { ref: 'feature', sha: 'abc', repo: { full_path: 'team/repo' } }
  }
  vi.mocked(gitCodeRequest).mockResolvedValue([
    { ...pr, state: 'open', head: { ...pr.head, repo: { full_path: 'fork/repo' } } },
    pr
  ])
  expect(await gitCodeBranchReview('team/repo', 'feature', 'def')).toBeNull()
  expect(await gitCodeBranchReview('team/repo', 'feature', 'abc')).toMatchObject({
    number: 8,
    state: 'merged',
    url: 'https://gitcode.com/team/repo/merge_requests/8'
  })
})

it('only reuses the pipeline result for the same head as the conflict check', async () => {
  const pr = {
    number: 9,
    title: 'Feature',
    state: 'opened',
    updated_at: '2026-01-01T00:00:00Z',
    head: { ref: 'feature', sha: 'abc', repo: { full_path: 'fork/repo' } }
  }
  let detailHead = 'abc'
  vi.mocked(gitCodeRequest).mockImplementation(async (path) =>
    path.includes('?')
      ? [{ ...pr, pipeline_status: 'failed' }]
      : {
          ...pr,
          head: { ...pr.head, sha: detailHead },
          mergeable_state: { conflict_passed: false }
        }
  )
  expect(await gitCodeBranchReview('team/repo', 'feature', null, 'fork/repo')).toMatchObject({
    status: 'failure',
    mergeable: 'CONFLICTING'
  })
  detailHead = 'def'
  expect(await gitCodeBranchReview('team/repo', 'feature', null, 'fork/repo')).toMatchObject({
    status: 'neutral',
    mergeable: 'CONFLICTING'
  })
})
