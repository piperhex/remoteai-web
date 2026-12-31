import { AntigravityOptions, AntigravityVersions, useAntigravityPicker } from '../../conversation/AntigravityPicker';
import { displayText } from '../../localization/browserClient';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Input, Popover, Tooltip } from 'antd';
import { Check, ChevronLeft, Search } from 'lucide-react';
import { EFFORT_LABELS } from '../composer';
import { EffortLabel, ReasoningSlider } from '../../conversation/ReasoningSlider';
import { modelSelectionError, resolveModelSelection } from '../../conversation/modelSelection';
import { t, useLanguage } from '../../localization/browserClient';
import type { ComposerProps } from './composerProps';
import type { Model } from './types';
import './composerModelPicker.css';
import { RequestSpeedButton } from '../RequestSpeedButton';
import { requestSpeedSuffix } from '../requestSpeed';
import { ComposerSpeedIndicator } from './ComposerSpeedIndicator';
import { ModelRefreshButton } from './ModelRefreshButton';

const MODEL_SEARCH_THRESHOLD = 8;

function moveModelFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'));
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  let next = (current + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = buttons.length - 1;
  event.preventDefault();
  buttons[next]?.focus();
}

function ModelList({ picker, models, model, onSelect, onBack, titleAction }: {
  picker: ReturnType<typeof useAntigravityPicker>;
  models: Model[]; model: string; onSelect: (model: string) => void; onBack: () => void;
  titleAction: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const options = models.filter(entry => `${entry.displayName} ${entry.model}`.toLowerCase()
    .includes(query.trim().toLowerCase()));
  return <div className="composer-model-list-panel">
    <div className="composer-model-list-header">
      <button type="button" className="composer-model-list-heading" onClick={onBack}
        aria-label={t("client.chat.backToReasoningEffort")}><ChevronLeft size={12} /><span>{t("client.shared.chooseModel")}</span></button>
      {titleAction}
    </div>
    {models.length > MODEL_SEARCH_THRESHOLD && <Input size="small" className="composer-model-search"
      prefix={<Search size={12} />} placeholder={t("client.chat.searchModels")} aria-label={t("client.chat.searchModels")}
      value={query} allowClear onChange={event => setQuery(event.target.value)} />}
    <div className="composer-model-list" role="menu" aria-label={t("client.shared.chooseModel")} onKeyDown={moveModelFocus}>
      {picker.managed ? <AntigravityOptions matches={options} model={model} last={picker.last}
        imageLabel={t('client.chat.image')}
        searching={!!query.trim()} optionClass="composer-model-option" onSelect={onSelect} /> : options.map(entry => <button key={entry.model} type="button" role="menuitemradio"
        className="composer-model-option" aria-checked={model === entry.model}
        autoFocus={models.length <= MODEL_SEARCH_THRESHOLD && model === entry.model}
        onClick={() => onSelect(entry.model)}>
        <span>{entry.displayName || entry.model}</span>{model === entry.model && <Check size={14} />}
      </button>)}
      {!options.length && <p className="composer-model-hint">{t("client.chat.noModelsFound")}</p>}
    </div>
  </div>;
}

export function ComposerModelPicker({ models, selection, updateSettings, settingsBusy, ready, refreshModels,
  beforeOpen }: Pick<ComposerProps,
  'models' | 'selection' | 'updateSettings' | 'settingsBusy' | 'ready' | 'refreshModels'>
  & { beforeOpen: () => void }) {
  useLanguage();
  const [open, setOpen] = useState(false);
  const [choosingModel, setChoosingModel] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLButtonElement>(null);
  const { model, effort } = resolveModelSelection(models, selection);
  const picker = useAntigravityPicker(models, { model, effort });
  const unavailable = modelSelectionError(models, { model, effort });
  const selected = models.find(entry => entry.model === model);
  const modelLabel = selected?.displayName || model || t("client.shared.syncingModels");
  const effortLabel = displayText(EFFORT_LABELS[effort] || effort);
  const recommended = resolveModelSelection(models, { model, effort: '' });
  const changeOpen = (next: boolean) => {
    if (next) beforeOpen();
    setOpen(next);
    setChoosingModel(false);
  };
  const returnToReasoning = () => { setChoosingModel(false); requestAnimationFrame(() => heading.current?.focus()); };
  const panel = <div className="composer-model-panel"
    role="dialog" aria-label={t("client.chat.modelAndReasoningEffort")}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); changeOpen(false); trigger.current?.focus(); }
    }}>
    {choosingModel ? <ModelList picker={picker} models={models} model={model} onBack={returnToReasoning}
      titleAction={<ModelRefreshButton compact ready={ready} refreshModels={refreshModels} />}
      onSelect={value => {
        void updateSettings(picker.choose(value)); returnToReasoning();
      }} /> : <><ReasoningSlider key={model}
        model={selected} modelLabel={modelLabel} effort={effort} recommended={recommended.effort}
        translate={displayText} onChoose={() => setChoosingModel(true)} headingRef={heading}
        speed={selection.speed !== undefined && <RequestSpeedButton speed={selection.speed}
          busy={settingsBusy} translate={displayText} onChange={speed => { void updateSettings({ speed }); }} />}
        onChange={effort => { void updateSettings({ model, effort }); }} />
      <AntigravityVersions variants={picker.variants} model={model} defaultLabel={t('client.configHelp.default')}
        onSelect={id => { void updateSettings(picker.choose(id)); }} /></>}
  </div>;
  return <Popover trigger="click" placement="topRight" arrow={false} open={open && !!model}
    onOpenChange={changeOpen} content={panel} destroyOnHidden styles={{ root: { maxWidth: 400 },
      body: { padding: 0, borderRadius: 16, overflow: 'hidden', boxShadow: '0 4px 16px rgb(0 0 0 / 8%)' } }}>
    <Tooltip title={unavailable ? t(unavailable) : undefined} styles={{ root: { maxWidth: 400 } }}>
    <button ref={trigger} type="button" className="chat-model" disabled={!model}
      data-model-unavailable={unavailable ? true : undefined}
      aria-haspopup="dialog" aria-expanded={open && !!model}
      aria-label={t("client.chat.modelAndReasoningEffort.bae75e", { model: modelLabel, effort: effortLabel })
        + requestSpeedSuffix(selection.speed, displayText)}
      onKeyDown={event => { if (event.key === 'Escape') changeOpen(false); }}>
      <span className="chat-model-name">{modelLabel}</span>
      {effortLabel && <span className="chat-model-effort">
        <EffortLabel effort={effort} translate={displayText} unavailable={!!unavailable} />
      </span>}
      <ComposerSpeedIndicator speed={selection.speed} />
    </button>
    </Tooltip>
  </Popover>;
}
