import { z } from 'zod'
import type { HostedReviewInfo } from '../../shared/source-control/hosted-review/hosted-review-contracts'

export function gitCodeSlug(remote: string | null): string | null {
  const path = remote
    ?.trim()
    .match(
      /^(?:https:\/\/gitcode\.com\/|ssh:\/\/git@gitcode\.com(?::22)?\/|git@gitcode\.com:)([\w.-]+\/[\w.-]+?)\/?$/i
    )?.[1]
    .replace(/\.git$/i, '')
  return path && path.split('/').every((part) => part && part !== '.' && part !== '..')
    ? path
    : null
}

const pull = z.lazy(() =>
  z.object({
    number: z.number().int().positive(),
    title: z.string(),
    state: z.enum(['open', 'opened', 'merged', 'closed', 'locked']),
    draft: z.boolean().optional(),
    updated_at: z.string(),
    head: z.object({
      ref: z.string(),
      sha: z.string(),
      repo: z
        .object({ full_path: z.string().optional(), full_name: z.string().optional() })
        .nullable()
    })
  })
)

function review(slug: string, pr: z.infer<typeof pull>): HostedReviewInfo {
  const state =
    pr.state === 'opened' || pr.state === 'open'
      ? pr.draft
        ? 'draft'
        : 'open'
      : pr.state === 'locked'
        ? 'closed'
        : pr.state
  return {
    provider: 'gitcode',
    number: pr.number,
    title: pr.title,
    state,
    url: `https://gitcode.com/${slug}/merge_requests/${pr.number}`,
    updatedAt: pr.updated_at,
    headSha: pr.head.sha,
    status: 'neutral',
    mergeable: 'UNKNOWN'
  }
}

async function request(slug: string, suffix: string): Promise<unknown> {
  const token = process.env.ORCA_GITCODE_TOKEN?.trim()
  const response = await fetch(`https://api.gitcode.com/api/v5/repos/${slug}/pulls${suffix}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) {
    throw new Error(`GitCode pull request lookup failed (HTTP ${response.status})`)
  }
  return response.json()
}

export async function gitCodeReviewByNumber(slug: string, number: number) {
  return review(slug, pull.parse(await request(slug, `/${number}`)))
}

export async function gitCodeBranchReview(
  slug: string,
  branch: string,
  head?: string | null,
  sourceSlug = slug
) {
  let previous: HostedReviewInfo | null = null
  for (let page = 1; page <= 10; page++) {
    const rows = z
      .array(pull)
      .parse(
        await request(slug, `?state=all&sort=updated&direction=desc&per_page=100&page=${page}`)
      )
    for (const pr of rows) {
      if (
        pr.head.ref !== branch ||
        (pr.head.repo?.full_path ?? pr.head.repo?.full_name) !== sourceSlug
      ) {
        continue
      }
      const item = review(slug, pr)
      if (item.state === 'open' || item.state === 'draft') {
        return item
      }
      if (item.state !== 'merged' || item.headSha === head) {
        previous ??= item
      }
    }
    if (rows.length < 100) {
      return previous
    }
  }
  throw new Error('GitCode branch lookup exceeded the pagination limit')
}
