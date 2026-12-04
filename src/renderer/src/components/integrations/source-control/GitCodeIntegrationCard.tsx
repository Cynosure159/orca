import { useState } from 'react'
import { GitPullRequestArrow } from 'lucide-react'
import type { GitCodeConnectionStatus } from '../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useAppStore } from '@/store'
import { selectRepoByIdForActiveWorkspace } from '@/store/repos/active-workspace-repository'
import { hostedReviewRepoOwnerTarget } from '@/store/slices/hosted-review/hosted-review-cache-state'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { IntegrationCardShell } from '../presentation/integration-card-shell'
import { gitCodeAccessLabel } from './gitcode-access-label'

export function GitCodeIntegrationCard(): React.JSX.Element {
  const repo = useAppStore((s) => selectRepoByIdForActiveWorkspace(s, s.activeRepoId))
  return <ConnectionCard key={repo?.id} repo={repo} />
}

function ConnectionCard({
  repo
}: {
  repo: ReturnType<typeof selectRepoByIdForActiveWorkspace>
}): React.JSX.Element {
  const t = useTranslate()
  const [result, setResult] = useState<GitCodeConnectionStatus | null>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  async function testConnection() {
    setPending(true)
    setFailed(false)
    try {
      setResult(
        await callRuntimeRpc<GitCodeConnectionStatus>(
          hostedReviewRepoOwnerTarget(repo ?? undefined),
          'gitcode.testConnection',
          repo ? { repoId: repo.id } : {}
        )
      )
    } catch {
      setResult(null)
      setFailed(true)
    }
    setPending(false)
  }
  return (
    <IntegrationCardShell
      icon={<GitPullRequestArrow className="size-5" />}
      name="GitCode"
      description={
        result
          ? [
              result.host,
              result.account ?? (result.anonymous ? t('gitcode.anonymous', 'Anonymous') : null),
              result.repository
            ]
              .filter(Boolean)
              .join(' · ')
          : t(
              'gitcode.tokenHint',
              'For private repositories, set ORCA_GITCODE_TOKEN on the host running Orca.'
            )
      }
      checking={pending}
      statusTone={
        result?.access === 'readable'
          ? 'connected'
          : failed || (result && result.access !== 'no-repository')
            ? 'attention'
            : 'neutral'
      }
      statusLabel={
        failed
          ? gitCodeAccessLabel('unavailable', t)
          : result
            ? gitCodeAccessLabel(result.access, t)
            : t('gitcode.notTested', 'Not tested')
      }
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => void testConnection()}
        >
          {t('gitcode.test', 'Test connection')}
        </Button>
      }
    />
  )
}
