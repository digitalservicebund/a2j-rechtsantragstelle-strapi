import { Button, Main } from '@strapi/design-system';
import { Flex } from '@strapi/design-system';
import { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { ArrowClockwise } from '@strapi/icons';
import { getFetchClient, Layouts } from '@strapi/strapi/admin';
import { getTranslation } from '../utils/getTranslation';
import { PLUGIN_ID } from '../pluginId';
import type { Workflow } from '../models/workflows';
import { WorkflowTable } from '../components/WorkflowTable';
import { AlertVariant, WorkflowAlert } from '../components/WorkflowAlert';
import { TriggerButton } from '../components/TriggerButtonModal';
import { wait } from '../utils/time';

const ALERT_CLOSE_TIMEOUT_MS = 5000;
const REFRESH_AFTER_TRIGGER_TIMEOUT_MS = 3000;
const CANCEL_POLL_INTERVAL_MS = 3000;
const CANCEL_POLL_TIMEOUT_MS = 5 * 60 * 1000;

type listWorkflowsResponse = {
  total_count: number;
  workflow_runs: Workflow[];
};

const HomePage = () => {
  const { formatMessage } = useIntl();
  const { get, post } = getFetchClient();

  const [busy, setBusy] = useState(true);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [modelOpen, setModelOpen] = useState(false);
  const [cancellingIds, setCancellingIds] = useState<ReadonlySet<Workflow['id']>>(new Set());
  const isMounted = useRef(true);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertContent, setAlertContent] = useState('');
  const [alertVariant, setAlertVariant] = useState<AlertVariant>('closed');

  const refresh = async () => {
    setBusy(true);
    get<listWorkflowsResponse>(`/${PLUGIN_ID}/listWorkflows`).then((res) => {
      setWorkflows(res.data.workflow_runs);
      setBusy(false);
    });
  };

  const trigger = () => {
    setBusy(true);
    post<{ success: boolean; error: unknown }>(`/${PLUGIN_ID}/trigger`).then(({ data }) => {
      const { success, error } = data;

      setAlertTitle('Workflow trigger');
      setAlertContent(
        success ? 'Success, refreshing workflow list...' : `A failure has occurred:\n ${error}`
      );
      setAlertVariant(success ? 'success' : 'danger');
      setModelOpen(false);
      setTimeout(() => refresh(), REFRESH_AFTER_TRIGGER_TIMEOUT_MS);
      setTimeout(() => setAlertVariant('closed'), ALERT_CLOSE_TIMEOUT_MS);
    });
  };

  const showCancelAlert = (variant: AlertVariant, content: string) => {
    setAlertTitle('Workflow cancellation');
    setAlertContent(content);
    setAlertVariant(variant);
    setTimeout(() => setAlertVariant('closed'), ALERT_CLOSE_TIMEOUT_MS);
  };

  // GitHub cancels asynchronously, so poll until the run has actually completed.
  // Resolves to undefined on timeout or when leaving the page.
  const getWorkflowRun = async (id: Workflow['id']) => {
    const deadline = Date.now() + CANCEL_POLL_TIMEOUT_MS;
    while (isMounted.current && Date.now() < deadline) {
      await wait(CANCEL_POLL_INTERVAL_MS);
      if (!isMounted.current) return undefined;
      try {
        const { data } = await get<listWorkflowsResponse>(`/${PLUGIN_ID}/listWorkflows`);
        const run = data.workflow_runs.find((workflow) => workflow.id === id);
        if (run?.status === 'completed') {
          setWorkflows(data.workflow_runs);
          return run;
        }
      } catch {
        // A single failed poll says nothing about the cancellation, try again
      }
    }
    return undefined;
  };

  const cancelWorkflowRun = async ({ id, run_number, cancel_url }: Workflow) => {
    setCancellingIds((ids) => new Set(ids).add(id));
    try {
      const { data } = await post<{ success: boolean; error?: string }>(`/${PLUGIN_ID}/cancel`, {
        cancel_url,
      });
      if (!data.success) throw new Error(data.error);

      const run = await getWorkflowRun(id);
      if (!isMounted.current) return;

      if (!run) {
        showCancelAlert(
          'danger',
          `Run ${run_number} could not be confirmed as cancelled. Please check its status on Github.`
        );
      } else if (run.conclusion === 'cancelled') {
        showCancelAlert('success', `Run ${run_number} was cancelled.`);
      } else {
        showCancelAlert(
          'danger',
          `Run ${run_number} finished with outcome "${run.conclusion}" before it could be cancelled.`
        );
      }
    } catch (error) {
      if (!isMounted.current) return;
      showCancelAlert(
        'danger',
        `Run ${run_number} could not be cancelled: ${error instanceof Error ? error.message : error}`
      );
    } finally {
      setCancellingIds((ids) => new Set([...ids].filter((cancellingId) => cancellingId !== id)));
    }
  };

  useEffect(() => {
    isMounted.current = true;
    refresh();
    return () => {
      isMounted.current = false;
    };
  }, []);

  // See https://design-system-git-main-strapijs.vercel.app/
  return (
    <Main>
      {alertVariant !== 'closed' && (
        <WorkflowAlert
          variant={alertVariant}
          content={alertContent}
          title={alertTitle}
          onClose={() => setAlertVariant('closed')}
        />
      )}
      <Layouts.Header
        title={formatMessage({
          id: getTranslation('home.title'),
          defaultMessage: 'Github Workflow Trigger',
        })}
        subtitle={formatMessage({
          id: getTranslation('home.description'),
          defaultMessage: 'Trigger workflows from your admin panel',
        })}
      />
      <Layouts.Content>
        <Flex gap={4} paddingBottom={4}>
          <TriggerButton
            modelOpen={modelOpen}
            disabled={busy}
            onOpenChange={setModelOpen}
            onConfirm={trigger}
          />

          <Button loading={busy} onClick={refresh} startIcon={<ArrowClockwise />}>
            Refresh
          </Button>
        </Flex>

        <WorkflowTable
          workflows={workflows}
          cancellingIds={cancellingIds}
          onCancel={cancelWorkflowRun}
        />
      </Layouts.Content>
    </Main>
  );
};

export { HomePage };
