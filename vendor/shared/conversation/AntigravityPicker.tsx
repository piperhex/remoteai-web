import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import type { Model } from './types';
import { resolveModelSelection, type ModelSelection } from './modelSelection';
import styles from './AntigravityPicker.module.less';

// Versions are real upstream IDs. Never synthesize a missing base or share its effort list.
function family(id: string) {
  return id.replace(/^(gemini-.+)-(sonar|tiered)$/, '$1');
}

function section(id: string) {
  if (id.startsWith('claude-')) return 'Claude';
  if (/(-image$|-nano-banana)/.test(id)) return 'Image';
  if (id.startsWith('gemini-2.')) return 'Gemini 2.x';
  if (id.startsWith('gemini-3')) return 'Gemini 3';
  if (id.startsWith('gemini-4')) return 'Gemini 4';
  return 'Gemini';
}

export function useAntigravityPicker(models: Model[], selection: ModelSelection) {
  const [last, setLast] = useState(() => new Map<string, ModelSelection>());
  const managed = models.length > 0 && models.every(entry => entry.antigravity);
  const { model, effort } = selection;
  useEffect(() => {
    if (!managed) {
      setLast(previous => previous.size ? new Map() : previous);
    } else if (models.some(entry => entry.model === model)) {
      setLast(previous => {
        const saved = previous.get(family(model));
        if (saved?.model === model && saved.effort === effort) return previous;
        return new Map(previous).set(family(model), { model, effort });
      });
    }
  }, [managed, models, model, effort]);
  const variants = managed ? models.filter(entry => family(entry.model) === family(model)) : [];
  function choose(id: string) {
    const saved = last.get(family(id));
    const preferred = saved?.model === id ? saved.effort : family(id) === family(model) ? effort : '';
    const target = models.find(entry => entry.model === id);
    const supported = target?.supportedReasoningEfforts.some(level => level.reasoningEffort === preferred);
    return resolveModelSelection(models, { model: id, effort: managed && supported ? preferred : '' });
  }
  return { managed, variants, choose, last };
}

type Picker = ReturnType<typeof useAntigravityPicker>;
export function AntigravityOptions({ matches, last, model, searching, onSelect, optionClass, imageLabel }: {
  matches: Model[]; last: Picker['last']; model: string; searching: boolean;
  onSelect: (id: string) => void; optionClass: string; imageLabel: string;
}) {
  const [expanded, setExpanded] = useState(() => section(model) === 'Gemini 2.x');
  const groups = new Map<string, Model[]>();
  for (const entry of matches) {
    const key = family(entry.model);
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }
  return <>{['Claude', 'Gemini 4', 'Gemini', 'Gemini 3', 'Gemini 2.x', 'Image'].map(label => {
    const rows = [...groups].filter(([key]) => section(key) === label)
      .sort(([a], [b]) => label === 'Gemini 3' ? b.localeCompare(a, 'en', { numeric: true }) : 0);
    if (!rows.length) return null;
    const title = label === 'Image' ? imageLabel : label;
    const fold = label === 'Gemini 2.x' && !searching;
    return <div key={label} className={styles.group} data-family={label} role="group" aria-label={title}>
      {fold ? <button type="button" className={styles.section} aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{label}{expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</button>
        : <div className={styles.section}>{title}</div>}
      {(!fold || expanded) && rows.map(([key, entries]) => {
        const active = entries.find(entry => entry.model === model);
        const base = entries.find(entry => entry.model === key);
        const target = active ?? entries.find(entry => entry.model === last.get(key)?.model) ?? base ?? entries[0];
        return <button key={key} type="button" role="menuitemradio" className={optionClass}
          aria-checked={!!active} onClick={() => onSelect(target.model)}>
          <span>{(base ?? target).displayName || target.model}</span>
          {active && <Check size={14} />}
        </button>;
      })}
    </div>;
  })}</>;
}

export function AntigravityVersions({ variants, model, onSelect, defaultLabel }: {
  variants: Model[]; model: string; onSelect: (id: string) => void; defaultLabel: string;
}) {
  if (variants.length < 2) return null;
  return <div className={styles.versions}>{variants.map(entry => {
    const id = entry.model;
    const label = id === family(id) ? defaultLabel : id.endsWith('-sonar') ? 'Sonar' : 'Tiered';
    return <button type="button" key={id} aria-pressed={id === model}
      onClick={() => onSelect(id)}>{label}</button>;
  })}</div>;
}
