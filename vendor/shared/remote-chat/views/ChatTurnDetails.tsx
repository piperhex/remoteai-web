import { t, useLanguage } from '../../localization/browserClient';
import { CheckCircle2, Circle, LoaderCircle } from 'lucide-react';
import type { Turn } from './types';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { completedTurnFiles } from '../../chat/turnPresentation';
import { modelUnavailableForAccount, proxyRequestInterrupted, requestErrorDetails } from '../../conversation/requestError';
import { turnErrorNotice, type TurnPanel } from './ChatTurnSummary';
import { ChatMarkdown } from './ChatMarkdown';
import { ChatDiff } from './ChatDiff';
import { useReviewFiles } from '../../conversation/useReviewFiles';
import { DiffDocument } from '../../conversation/DiffDocument';
import { turnReview } from '../../conversation/turnReview';
import { ChatCodeBlock } from './ChatCodeBlock';
import { ChatCopyButton } from './ChatCopyButton';
import { TaskReviewPanel } from '../../task-review/views/TaskReviewPanel';
import { timelineRequestErrors } from '../../conversation/turnRequestErrors';
import { useEffect, useMemo } from 'react';

const TITLES = { get plan() { return t("client.chat.taskPlan"); }, get changes() { return t("client.chat.changesThisTurn"); },
  get error() { return t("client.chat.errorDetails"); }, get result() { return t("client.taskReview.taskReview"); } };
export function ChatTurnDetails({ turn, panel, onClose, tabId, errorId, filePath }: {
  turn: Turn; panel: TurnPanel; onClose: () => void; tabId?: string; errorId?: string; filePath?: string;
}) {
  useLanguage();
  const files = useMemo(() => panel === 'changes' ? completedTurnFiles(turn) : [], [panel, turn]);
  const { summary, observed } = useReviewFiles(files, panel === 'changes' ? turnReview(turn) : undefined);
  const errors = timelineRequestErrors(turn);
  const requestError = errorId ? errors.find(error => error.id === errorId) : errors.at(-1);
  useEffect(() => {
    if (panel === 'error' && !requestError) onClose();
  }, [panel, requestError, onClose]);
  if (panel === 'error' && !requestError) return null;
  const error = requestError?.error;
  const interrupted = panel === 'error' && proxyRequestInterrupted(error);
  const compactError = interrupted || (panel === 'error' && modelUnavailableForAccount(error));
  const details = panel === 'error' ? (error ? requestErrorDetails(error) : turnErrorNotice(turn)) : '';
  return <AdaptiveSheet open tabId={tabId} title={TITLES[panel]} width={compactError ? 448 : 760} onClose={onClose}
    presentation={panel === 'changes' || panel === 'result' ? 'drawer' : 'adaptive'}>
    <div className="chat-detail-stack">
      {panel === 'result' && <TaskReviewPanel key={turn.id} turn={turn} />}
      {panel === 'changes' && (observed.length || filePath ? <DiffDocument files={summary} filePath={filePath}
        title={TITLES.changes} initialOpen continuous /> : <ChatDiff files={files} />)}
      {panel === 'error' && (compactError
        ? <div className={interrupted ? 'chat-interruption-details' : 'chat-model-error-details'}>{details}{' '}
            <ChatCopyButton iconOnly label={t('client.chat.copyErrorDetails')} text={details} />
          </div>
        : <ChatCodeBlock label={t("client.chat.errorDetails")} copyLabel={t("client.chat.copyErrorDetails")}
            text={details} wrapMode="always" />)}
      {panel === 'plan' && <>
        {turn.planExplanation && <ChatMarkdown text={turn.planExplanation} />}
        {turn.plan?.map((step, index) => {
          const Icon = step.status === 'completed' ? CheckCircle2 : step.status === 'inProgress' ? LoaderCircle : Circle;
          const label = { completed: t("client.chat.completed"), inProgress: t("client.chat.inProgress"), pending: t("client.chat.pending") }[step.status] || t("client.chat.pending");
          return <div className="chat-plan-step" key={index}><Icon size={17} />
            <span>{step.step}</span><small>{label}</small></div>;
        })}
      </>}
    </div>
  </AdaptiveSheet>;
}
