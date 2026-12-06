import { runProcess } from '@orca/process-host'
import { HostedReviewApiRequestError } from '../source-control/hosted-review-api-request'

type GitCodeCreatePullRequest = {
  title: string
  head: string
  base: string
  body: string
  draft: boolean
  fork_path?: string
}

export async function gitCodeRequest(
  path: string,
  body?: GitCodeCreatePullRequest
): Promise<unknown> {
  const result = await runProcess({
    program: process.platform === 'win32' ? 'gc.exe' : 'gc',
    args: ['api', path, ...(body ? ['--method', 'POST', '--input', '-'] : [])],
    env: { ...process.env, GC_HOST: 'gitcode.com' },
    input: body ? JSON.stringify(body) : undefined,
    timeoutMs: body ? 60000 : 15000,
    maxOutputBytes: 16 * 1024 * 1024
  })
  if (result.code !== 0 || result.timedOut || result.outputTruncated) {
    const status =
      result.code === 4
        ? 401
        : Number(result.stderr.match(/\b(?:HTTP\s+|status(?: code)?[:= ]+)([45]\d\d)\b/i)?.[1]) ||
          null
    throw new HostedReviewApiRequestError('GitCode CLI request failed', {
      status,
      unconfirmed: Boolean(body && !status)
    })
  }
  return JSON.parse(result.stdout)
}
