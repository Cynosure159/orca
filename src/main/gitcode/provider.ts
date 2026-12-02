import { createRemoteRefProbeCache } from '../git/remotes/remote-ref-probe-cache'
import type {
  ForgeProvider,
  ForgeProviderRepositoryContext
} from '../source-control/forge-provider'
import { hostedReviewSshConnectionId } from '../source-control/hosted-review-execution-host'
import { getHostedReviewLocalGitOptions } from '../source-control/hosted-review-git-options'
import { gitCodeSlug, gitCodeBranchReview, gitCodeReviewByNumber } from './pull-requests'

const repositories = createRemoteRefProbeCache(gitCodeSlug)

function resolveRepository(context: ForgeProviderRepositoryContext, remoteName = 'origin') {
  return repositories.get(
    context.repoPath,
    remoteName,
    hostedReviewSshConnectionId(context.executionHostId),
    getHostedReviewLocalGitOptions(context)
  )
}

export const gitCodeForgeProvider = {
  id: 'gitcode',
  supportsReviewCreation: false,
  resolveRepository,
  async getReviewForBranch(input) {
    const slug = await resolveRepository(input)
    if (!slug) {
      return null
    }
    const upstream = await resolveRepository(input, 'upstream')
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
  async getReviewByNumber(input) {
    const slug = await resolveRepository(input)
    return slug ? gitCodeReviewByNumber(slug, input.number) : null
  }
} satisfies ForgeProvider
