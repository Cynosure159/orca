import { createRemoteRefProbeCache } from '../git/remotes/remote-ref-probe-cache'
import type {
  ForgeProvider,
  ForgeProviderRepositoryContext
} from '../source-control/forge-provider'
import { hostedReviewSshConnectionId } from '../source-control/hosted-review-execution-host'
import { getHostedReviewLocalGitOptions } from '../source-control/hosted-review-git-options'
import { gitCodeSlug, gitCodeBranchReview, gitCodeReviewByNumber } from './pull-requests'

const repositories = createRemoteRefProbeCache(gitCodeSlug)

export function resolveGitCodeRepository(
  context: ForgeProviderRepositoryContext,
  remoteName = 'origin'
) {
  return repositories.get(
    context.repoPath,
    remoteName,
    hostedReviewSshConnectionId(context.executionHostId),
    getHostedReviewLocalGitOptions(context)
  )
}

export async function gitCodeRepositoryPair(context: ForgeProviderRepositoryContext) {
  const source = await resolveGitCodeRepository(context)
  return source
    ? { source, target: (await resolveGitCodeRepository(context, 'upstream')) ?? source }
    : null
}

export const gitCodeForgeProvider = {
  id: 'gitcode',
  supportsReviewCreation: true,
  resolveRepository: resolveGitCodeRepository,
  async getReviewForBranch(input) {
    const slug = await resolveGitCodeRepository(input)
    if (!slug) {
      return null
    }
    const upstream = await resolveGitCodeRepository(input, 'upstream')
    if (upstream && upstream !== slug) {
      const review = await gitCodeBranchReview(upstream, input.branch, input.currentHeadOid, slug)
      if (review?.state === 'open' || review?.state === 'draft') {
        return review
      }
      const local = await gitCodeBranchReview(slug, input.branch, input.currentHeadOid)
      if (!review || local?.state === 'open' || local?.state === 'draft') {
        return local
      }
      return local && Date.parse(local.updatedAt) > Date.parse(review.updatedAt) ? local : review
    }
    return gitCodeBranchReview(slug, input.branch, input.currentHeadOid)
  },
  async createReview(repoPath, input, executionHostId, options) {
    const context = { repoPath, executionHostId, ...options }
    const pair = await gitCodeRepositoryPair(context)
    if (!pair) {
      return { ok: false, code: 'unsupported_provider', error: 'A GitCode origin is required.' }
    }
    const body =
      input.useTemplate && !input.body?.trim()
        ? await (
            await import('../source-control/pull-request-template')
          ).readHostedPullRequestTemplate(repoPath, hostedReviewSshConnectionId(executionHostId))
        : input.body
    const { createGitCodeReview } = await import('./create-pull-request')
    return createGitCodeReview(pair.source, pair.target, { ...input, body })
  },
  async getReviewByNumber(input) {
    const slug = await resolveGitCodeRepository(input)
    return slug ? gitCodeReviewByNumber(slug, input.number) : null
  }
} satisfies ForgeProvider
