import { t, useLanguage } from '../../localization/browserClient';
import { ChevronRight } from 'lucide-react';
import { useContext, useMemo } from 'react';
import { ChatTurnFiles } from './ChatTurnFiles';
import type { Turn } from './types';
import { completedTurnFiles } from '../../chat/turnPresentation';
import { generatedImageSource } from '../../chat/imageSources';
import { ChatImage } from './ChatImage';
import thumbnailStyles from '../../chat/imageThumbnail.module.css';
import { useTaskReviewAvailable } from '../TaskReviewContext';
import { processOutputs } from '../../conversation/processDetails';
import { DetailsContext } from '../../conversation/detailsContext';
import { turnReview } from '../../conversation/turnReview';
import { TurnReviewNotice } from '../../conversation/TurnReviewNotice';

export type TurnPanel = 'plan' | 'changes' | 'error' | 'result';
export function turnErrorNotice(turn: Turn) {
  if (turn.status === 'failed' || turn.error) return t("client.chat.thisReplyStoppedBecauseOfAProblem");
  if (turn.status === 'interrupted') return t("client.chat.theConnectionWasInterruptedDuringThisReply");
  return t("client.chat.connectionInterruptedCodexIsRetrying");
}

export function ChatTurnSummary({ turn, threadId, onOpen, hideStopped = false }: {
  threadId?: string;
  turn: Turn; onOpen: (panel: TurnPanel, filePath?: string) => void; hideStopped?: boolean;
}) {
  useLanguage();
  const reviewAvailable = useTaskReviewAvailable(turn.status);
  const files = useMemo(() => completedTurnFiles(turn), [turn]);
  const review = useMemo(() => turnReview(turn, threadId), [turn, threadId]);
  const generated = [...new Set(processOutputs(turn.items).filter(item => item.type === 'imageGeneration'
    && item.status === 'completed' && !item.failure).map(generatedImageSource).filter(Boolean))];
  const running = turn.status === 'inProgress';
  const details = useContext(DetailsContext);
  const savedCard = review.deferred && review.result !== 'empty' && !!details?.readSavedReview && !!threadId && !files.length;
  const hasFiles = !savedCard && (!!files.length || !!review.observation?.paths.length);
  return <section className="chat-turn-summary">
    {!running && !hasFiles && (review.deferred || review.result === 'empty' || turn.reviewIncomplete)
      && <TurnReviewNotice review={review} actions={review.deferred && reviewAvailable &&
        <button type="button" className="chat-task-result" onClick={() => onOpen('result')}>
          {t('client.taskReview.reviewResult')}</button>} />}
    {generated.length > 0 && <div className={thumbnailStyles.group} aria-label={t("client.chat.generatedImage")}>
      {generated.map(source => <ChatImage key={source} source={source} thumbnail={generated.length > 1}
        description={t("client.chat.generatedImage")} />)}
    </div>}
    {!!turn.plan?.length && <button type="button" className="chat-plan-summary" aria-label={t("client.chat.viewTaskPlan")}
      onClick={() => onOpen('plan')}><strong>{t("client.chat.taskPlan")}</strong>
      <span>{turn.plan.filter(step => step.status === 'completed').length}/{turn.plan.length}</span>
      <ChevronRight size={15} /></button>}
    {hasFiles && <ChatTurnFiles files={files} review={review} running={running} onOpen={filePath => onOpen('changes', filePath)}
      onResult={reviewAvailable ? () => onOpen('result') : undefined} />}
    {turn.status === 'interrupted' && !hideStopped && <p className="chat-muted">{t("client.chat.generationStopped")}</p>}
  </section>;
}
