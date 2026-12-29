import { useState } from 'react';
import { Building2, Network } from 'lucide-react';
import { STATUS_CONFIG } from '../lib/crmConstants';

const aggregatorModel = 'aggregator_of_aggregators';
const sortByName = (a, b) => a.name.localeCompare(b.name, 'es');

export function StageChannelPicker({ stage, channels, selectedIds, onSelect }) {
  const [search, setSearch] = useState('');
  if (!channels.length && !selectedIds.length) return null;
  const query = search.trim().toLocaleLowerCase('es');
  const options = channels.filter(channel => channel.name.toLocaleLowerCase('es').includes(query));
  const selectedCount = channels.filter(channel => selectedIds.includes(channel.id)).length;

  return (
    <details className="mx-1 mb-2 rounded-lg border border-surface-3 bg-white text-xs">
      <summary className="cursor-pointer px-2 py-1.5 font-semibold text-navy-700"
        aria-label={`Filtrar canales en ${stage.label}`}>
        {selectedIds.length ? `${selectedCount} seleccionados` : 'Filtrar canales'}
      </summary>
      <div className="space-y-2 border-t border-surface-3 p-2">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)}
          aria-label={`Buscar canales en ${stage.label}`} placeholder="Buscar canal"
          className="w-full min-w-0 rounded border border-surface-3 px-1.5 py-1" />
        <button type="button" className="text-navy-700 underline disabled:opacity-40" disabled={!selectedIds.length}
          onClick={() => onSelect(stage.key, [])}>Mostrar todos</button>
        <div className="max-h-44 space-y-1 overflow-y-auto">
          {options.map(channel => (
            <label key={channel.id} className="flex items-start gap-1.5 py-1">
              <input type="checkbox" className="mt-0.5 shrink-0" checked={selectedIds.includes(channel.id)}
                onChange={event => onSelect(stage.key, event.target.checked
                  ? [...selectedIds, channel.id] : selectedIds.filter(id => id !== channel.id))} />
              <span className="min-w-0 break-words">{channel.name}</span>
            </label>
          ))}
          {!options.length && <p className="text-text-muted">Sin coincidencias</p>}
        </div>
      </div>
    </details>
  );
}

function ChannelRow({ channel, main, onChannelClick }) {
  const status = STATUS_CONFIG[channel.status];
  const Icon = main ? Network : Building2;
  return (
    <button type="button" onClick={() => onChannelClick(channel.id)}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-navy-50">
      <Icon size={16} aria-hidden="true" className="shrink-0 text-navy-600" />
      <span className="min-w-0 flex-1 break-words text-sm font-bold text-navy-700">{channel.name}</span>
      {status && <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
        style={{ backgroundColor: status.bg, color: status.color }}>{status.label}</span>}
    </button>
  );
}

export function PipelineCaesNetworks({ channels, loading, onChannelClick }) {
  const aggregators = channels.filter(channel => channel.caes_contract_model === aggregatorModel).sort(sortByName);
  const known = new Set(aggregators.map(channel => channel.id));
  const children = new Map();
  const pending = [];
  const outsideView = [];
  for (const channel of channels) {
    const parent = channel.caes_parent_channel_id;
    if (known.has(parent)) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(channel);
    } else if (parent) {
      outsideView.push(channel);
    } else if (channel.caes_is_installer) {
      pending.push(channel);
    }
  }

  return (
    <section aria-labelledby="caes-networks-title">
      <h1 id="caes-networks-title" className="mb-3 text-xl font-extrabold tracking-tight">Redes CAEs</h1>
      {loading ? <p role="status" className="text-sm text-text-secondary">Cargando redes…</p> : (
        <>
          {!aggregators.length && !pending.length && !outsideView.length &&
            <p className="rounded-xl border border-surface-3 bg-white p-4 text-sm text-text-secondary">No hay redes CAE visibles.</p>}
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {aggregators.map(aggregator => {
              const installers = (children.get(aggregator.id) ?? []).sort(sortByName);
              return (
                <article key={aggregator.id} className="rounded-xl border border-surface-3 bg-white p-3">
                  <ChannelRow main channel={aggregator} onChannelClick={onChannelClick} />
                  <p className="mb-2 ml-8 text-xs text-text-secondary">
                    {installers.length} {installers.length === 1 ? 'instalador visible' : 'instaladores visibles'}
                  </p>
                  {installers.length > 0 && <ul className="ml-4 border-l border-navy-200 pl-3">
                    {installers.map(channel => <li key={channel.id}>
                      <ChannelRow channel={channel} onChannelClick={onChannelClick} />
                    </li>)}
                  </ul>}
                </article>
              );
            })}
            {[
              ['Instaladores pendientes de vincular', pending],
              ['Instaladores con agregador fuera de tu vista', outsideView],
            ].filter(([, records]) => records.length > 0).map(([title, records]) => (
              <article key={title} className="rounded-xl border border-surface-3 bg-white p-3">
                <h2 className="mb-2 text-sm font-bold">{title}</h2>
                <ul>{records.sort(sortByName).map(channel => <li key={channel.id}>
                  <ChannelRow channel={channel} onChannelClick={onChannelClick} />
                </li>)}</ul>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
