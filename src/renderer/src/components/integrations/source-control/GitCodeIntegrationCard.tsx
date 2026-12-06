import { useState, useEffect } from 'react'
import { GitPullRequestArrow } from 'lucide-react'
import type { GitCodeConnectionStatus } from '../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { integrationStatusLabel } from './cli-source-control-integration-cards'
import { useAppStore } from '@/store'
import { ProviderHostScopeControl } from '../../provider-accounts/ProviderHostScopeControl'
import { useProviderAccountScope } from '../../provider-accounts/use-provider-host-scope'
import { gitCodeAccessLabel } from './gitcode-access-label'

export function GitCodeIntegrationCard(): React.JSX.Element {
  const host = useAppStore((s) => s.preflightStatusHost?.target)
  const environmentId = host?.kind === 'environment' ? host.environmentId : null
  return (
    <ConnectionCard
      key={environmentId ?? 'local'}
      environmentId={environmentId}
      ready={Boolean(host)}
    />
  )
}

function ConnectionCard({
  environmentId,
  ready
}: {
  environmentId: string | null
  ready: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const scope = useProviderAccountScope(
    environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
  )
  const [revision, refresh] = useState(0)
  const [result, setResult] = useState<GitCodeConnectionStatus | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!ready) {
      return
    }
    let active = true
    void callRuntimeRpc<GitCodeConnectionStatus>(
      environmentId ? { kind: 'environment', environmentId } : { kind: 'local' },
      'gitcode.testConnection',
      {}
    ).then(
      (data) => {
        if (active) {
          setResult(data)
        }
      },
      () => {
        if (active) {
          setFailed(true)
        }
      }
    )
    return () => {
      active = false
    }
  }, [environmentId, revision, ready])
  const connected = Boolean(result?.account)
  const status = connected
    ? 'connected'
    : result?.access === 'not-installed'
      ? 'not-installed'
      : result?.access === 'unauthorized'
        ? 'not-authenticated'
        : 'unavailable'
  return (
    <IntegrationCardShell
      icon={<GitPullRequestArrow className="size-5" />}
      name="GitCode"
      description={t('gitcode.viaCli', 'Via gc CLI')}
      checking={!result && !failed}
      statusLabel={integrationStatusLabel(status, t)}
      statusTone={connected ? 'connected' : 'attention'}
    >
      <IntegrationCardDetails>
        {ready && (
          <ProviderHostScopeControl
            labelPrefix={t(
              'auto.components.settings.cli.source.control.integration.cards.account_scope_prefix',
              'Account scope'
            )}
            scope={scope}
            className="text-xs"
          />
        )}
        {result && (
          <p className="text-xs text-muted-foreground">
            {result.account ?? gitCodeAccessLabel(result.access, t)}
          </p>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setResult(null)
            setFailed(false)
            refresh((n) => n + 1)
          }}
        >
          {t('gitcode.test', 'Test connection')}
        </Button>
      </IntegrationCardDetails>
    </IntegrationCardShell>
  )
}
