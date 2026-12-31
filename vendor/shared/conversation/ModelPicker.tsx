import { AntigravityOptions, AntigravityVersions, useAntigravityPicker } from './AntigravityPicker';
import { displayText, uiText } from "../localization/uiText";
import { useEffect, useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { useModelRefresh } from "../remote-chat/client/useModelRefresh";
import { Button, Input, Popover, Tooltip } from "antd";
import { Check, ChevronLeft, RefreshCw, Search, Zap } from "lucide-react";
import type { Model } from "../conversation/types";
import { modelSelectionError, resolveModelSelection, type ModelSelection } from "../conversation/modelSelection";
import { EffortLabel, ReasoningSlider } from "./ReasoningSlider";
import { useModelSearch } from './useModelSearch';
import styles from "./ModelPicker.module.less";
import { EFFORT_LABELS, type RequestSpeed } from '../remote-chat/composer';
import { requestSpeedSuffix, speedBoltCount } from '../remote-chat/requestSpeed';
export interface ModelPickerProps extends ModelSelection {
  models: Model[];
  disabled: boolean;
  placement?: 'topLeft' | 'topRight';
  canRestart?: boolean;
  speed?: RequestSpeed;
  renderSpeed?: (active: boolean) => ReactNode;
  onChange: (selection: ModelSelection) => void;
  onRetry?: () => void | Promise<void>;
  error?: string;
}

function moveModelFocus(event: KeyboardEvent<HTMLDivElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]"));
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  let next = (current + (event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = buttons.length - 1;
  event.preventDefault();
  buttons[next]?.focus();
}

function ModelList({ picker, models, model, onSelect, onBack, onRefresh, refreshing }: {
  picker: ReturnType<typeof useAntigravityPicker>;
  models: Model[]; model: string; onSelect: (model: string) => void; onBack: () => void;
  onRefresh?: () => Promise<void>; refreshing: boolean;
}) {
  const { search, setSearch, searchable, matches } = useModelSearch(models);
  return <div className={styles.models}>
    <div className={styles.listHeader}>
      <button type="button" className={styles.listHeading} onClick={onBack}
        aria-label={uiText("client.chat.backToReasoningEffort")}>
        <ChevronLeft size={12} /><span>{uiText("client.shared.chooseModel")}</span>
      </button>
      <Tooltip title={uiText("client.chat.refresh")} styles={{ root: { maxWidth: 400 } }}>
        <Button type="text" size="small" className={styles.refresh} icon={<RefreshCw size={14} />}
          aria-label={uiText("client.chat.refresh")} aria-busy={refreshing}
          disabled={!onRefresh} onClick={onRefresh} />
      </Tooltip>
    </div>
    {searchable && <Input size="small" className={styles.search} autoFocus
      prefix={<Search size={12} />} placeholder={uiText("client.chat.searchModels")}
      aria-label={uiText("client.chat.searchModels")} value={search} allowClear
      onChange={(event) => setSearch(event.target.value)} />}
    <div className={styles.modelList} role="menu" aria-label={uiText("client.shared.chooseModel")} onKeyDown={moveModelFocus}>
      {picker.managed ? <AntigravityOptions matches={matches} model={model} last={picker.last}
        imageLabel={uiText('client.chat.image')}
        searching={!!search.trim()} optionClass={styles.modelOption} onSelect={onSelect} /> : matches.map((entry) => <button key={entry.model} type="button" role="menuitemradio"
        className={styles.modelOption} aria-checked={model === entry.model}
        autoFocus={!searchable && model === entry.model} onClick={() => onSelect(entry.model)}>
        <span>{entry.displayName || entry.model}</span>
        {model === entry.model && <Check size={14} />}
      </button>)}
      {!matches.length && <p className={styles.hint}>{uiText("client.chat.noModelsFound")}</p>}
    </div>
  </div>;
}

export function ModelPicker(props: ModelPickerProps) {
  const { models, onChange } = props;
  const { model, effort } = resolveModelSelection(models, props);
  const picker = useAntigravityPicker(models, { model, effort });
  const unavailable = modelSelectionError(models, { model, effort });
  const disabled = props.disabled || !model;
  const [open, setOpen] = useState(false);
  const [choosingModel, setChoosingModel] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLButtonElement>(null);
  const { refreshing, refresh } = useModelRefresh(props.onRetry);
  const selected = models.find((entry) => entry.model === model);
  const modelLabel = selected?.displayName || model || uiText("client.chat.loadingModels");
  const effortLabel = displayText(EFFORT_LABELS[effort] || effort);
  const speedBolts = speedBoltCount(props.speed ?? 'normal');
  const recommended = resolveModelSelection(models, { model, effort: "" });
  // A restartable catalog refresh briefly disables the trigger. Restore its open list when ready.
  useEffect(() => {
    if (disabled && (!props.canRestart || props.error)) setOpen(false);
  }, [disabled, props.canRestart, props.error]);
  const focusHeading = () => requestAnimationFrame(() => {
    // A user may already have tabbed to the slider after choosing a model.
    if (document.activeElement === document.body || document.activeElement === trigger.current) {
      heading.current?.focus({ preventScroll: true });
    }
  });
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setChoosingModel(false);
    if (trigger.current?.matches(':focus-visible')) focusHeading();
  };
  const escape = (event: KeyboardEvent) => {
    if (!open || event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.stopPropagation();
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const back = () => {
    setChoosingModel(false);
    focusHeading();
  };
  const selectModel = (value: string) => {
    onChange(picker.choose(value));
    back();
  };
  const panel = <div className={styles.panel} role="dialog" aria-label={uiText("client.chat.modelAndReasoningEffort")}
    onKeyDown={escape}>
    {choosingModel ? <ModelList picker={picker} models={models} model={model} onSelect={selectModel}
      refreshing={refreshing} onRefresh={props.onRetry ? refresh : undefined}
      onBack={back} /> : <><ReasoningSlider key={model} headingRef={heading}
        model={selected} modelLabel={modelLabel} effort={effort} recommended={recommended.effort}
        translate={displayText} onChoose={() => setChoosingModel(true)}
        speed={props.renderSpeed?.(open && !disabled)} onChange={effort => onChange({ model, effort })} />
      <AntigravityVersions variants={picker.variants} model={model} defaultLabel={uiText('client.configHelp.default')}
        onSelect={id => { onChange(picker.choose(id)); }} /></>}
  </div>;
  if (!model || !models.length || (props.disabled && (props.error || props.canRestart))) {
    const loading = (props.disabled && !props.error) || refreshing;
    let label = uiText("client.chat.noModelsAvailableClickToRetry");
    if (loading) label = uiText("client.chat.loadingModels");
    else if (props.error) label = uiText("client.chat.couldNotLoadModelsClickToRetry");
    return <button type="button" className={`${styles.trigger} ${styles.catalogStatus}`}
      disabled={(loading && !props.canRestart) || !props.onRetry}
      aria-busy={loading} onClick={refresh}>
      <span className={styles.triggerModel}>{label}</span>
      {loading && props.canRestart && <RefreshCw className={styles.refresh} size={14}
        aria-label={uiText("client.chat.refresh")} />}
    </button>;
  }
  return <Popover trigger="click" placement={props.placement ?? 'topRight'} arrow={false}
    destroyOnHidden open={open && !disabled}
    onOpenChange={changeOpen} content={panel} styles={{ root: { maxWidth: 400 },
      body: { padding: 0, borderRadius: 16, overflow: "hidden", boxShadow: "0 4px 16px rgb(0 0 0 / 8%)" } }}>
    <Tooltip title={unavailable ? uiText(unavailable) : undefined} styles={{ root: { maxWidth: 400 } }}>
    <button ref={trigger} type="button" className={styles.trigger} disabled={disabled} onKeyDown={escape}
      aria-haspopup="dialog" aria-expanded={open && !disabled}
      data-model-unavailable={unavailable ? true : undefined}
      aria-label={uiText("client.conversation.modelAndReasoningEffort", { value1: modelLabel, value2: effortLabel })
        + requestSpeedSuffix(props.speed, displayText)}>
      <span className={styles.triggerModel}>{modelLabel}</span>
      {effortLabel && <span className={styles.triggerEffort}>
        <EffortLabel effort={effort} translate={displayText} unavailable={!!unavailable} />
      </span>}
      {speedBolts > 0 && <span className={styles.triggerSpeed} aria-hidden="true" data-speed={props.speed}>
        <span className={styles.speedSeparator}>·</span>
        {Array.from({ length: speedBolts }, (_, index) => <Zap key={index} size="1em" />)}
      </span>}
    </button>
    </Tooltip>
  </Popover>;
}
