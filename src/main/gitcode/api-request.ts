import {
  HostedReviewApiRequestError,
  requestHostedReviewJson
} from '../source-control/hosted-review-api-request'

type GitCodeCreatePullRequest = {
  title: string
  head: string
  base: string
  body: string
  draft: boolean
  fork_path?: string
}

export function gitCodeRequest(path: string, body?: GitCodeCreatePullRequest): Promise<unknown> {
  const token = process.env.ORCA_GITCODE_TOKEN?.trim()
  return requestHostedReviewJson(
    new URL(`https://api.gitcode.com/api/v5/${path}`),
    {
      method: body ? 'POST' : 'GET',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error'
    },
    body ? 60000 : 15000
  ).catch((error: unknown) => {
    if (error instanceof HostedReviewApiRequestError) {
      throw new HostedReviewApiRequestError(
        `GitCode API request failed (${error.status ?? 'network'})`,
        error
      )
    }
    throw error
  })
}
