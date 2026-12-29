import { useEffect, useState } from 'react';
import { Building2, Network } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { STATUS_CONFIG } from '../lib/crmConstants';

const commitmentYear = 2027;
const volumeFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const mwh = value => value == null ? 'Sin informar' : volumeFormat.format(value) + ' MWh';

async function loadCommitments(ids) {
  const values = new Map();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await supabase.from('channel_caes_annual_commitments')
      .select('channel_id, committed_mwh').eq('year', commitmentYear)
      .in('channel_id', ids.slice(offset, offset + 100));
    if (error) throw error;
    for (const row of data ?? []) {
      if (row.committed_mwh != null) values.set(row.channel_id, Number(row.committed_mwh));
    }
  }
  return values;
}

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

function ChannelRow({ channel, main, commitment, onChannelClick }) {
  const status = STATUS_CONFIG[channel.status];
  const Icon = main ? Network : Building2;
  return (
    <button type="button" onClick={() => onChannelClick(channel.id)}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-navy-50">
      <Icon size={16} aria-hidden="true" className="shrink-0 text-navy-600" />
      <span className="min-w-0 flex-1 break-words text-sm font-bold text-navy-700">{channel.name}</span>
      {commitment !== undefined && (
        <span className="shrink-0 rounded-md bg-navy-50 px-2 py-1 text-[11px] font-semibold text-navy-700">
          {commitment}
        </span>
      )}
      {status && <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
        style={{ backgroundColor: status.bg, color: status.color }}>{status.label}</span>}
    </button>
  );
}

export function PipelineCaesNetworks({ channels, loading, onChannelClick }) {
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (loading) return;
    let active = true;
    const ids = channels.filter(channel => channel.caes_parent_channel_id || channel.caes_is_installer)
      .map(channel => channel.id);
    loadCommitments(ids).then(
      values => { if (active) setResults({ channels, values }); },
      () => { if (active) setResults({ channels, failed: true }); },
    );
    return () => { active = false; };
  }, [channels, loading]);

  const current = results?.channels === channels ? results : null;
  const commitmentLabel = id => current?.failed ? 'No disponible'
    : current ? mwh(current.values.get(id)) : 'Cargando…';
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
      <h1 id="caes-networks-title" className="mb-1 text-xl font-extrabold tracking-tight">Redes CAEs</h1>
      <p className="mb-4 text-xs text-text-secondary">Compromiso anual {commitmentYear} · Suma de los compromisos de los instaladores visibles.</p>
      {current?.failed && <p role="alert" className="mb-3 text-xs text-red-700">No se han podido consultar los compromisos.</p>}
      {loading ? <p role="status" className="text-sm text-text-secondary">Cargando redes…</p> : (
        <>
          {!aggregators.length && !pending.length && !outsideView.length &&
            <p className="rounded-xl border border-surface-3 bg-white p-4 text-sm text-text-secondary">No hay redes CAE visibles.</p>}
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {aggregators.map(aggregator => {
              const installers = (children.get(aggregator.id) ?? []).sort(sortByName);
              const informed = installers.flatMap(({ id }) => current?.values?.has(id) ? [current.values.get(id)] : []);
              const total = informed.length ? informed.reduce((sum, value) => sum + value, 0) : null;
              const totalLabel = current?.failed ? 'No disponible' : current ? mwh(total) : 'Cargando…';
              return (
                <article key={aggregator.id} className="overflow-hidden rounded-xl border border-surface-3 bg-white">
                  <div className="border-b border-navy-100 bg-navy-50 p-3">
                    <ChannelRow main channel={aggregator} onChannelClick={onChannelClick} />
                    <div className="ml-8 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <p className="text-sm font-extrabold text-navy-700">{totalLabel}</p>
                      <p className="text-xs text-text-secondary">
                        Compromiso de la red · {installers.length} {installers.length === 1 ? 'instalador visible' : 'instaladores visibles'}
                        {current?.values && installers.length > 0 && ` · ${informed.length} con compromiso informado`}
                      </p>
                    </div>
                  </div>
                  {installers.length > 0 && <ul aria-label="Instaladores vinculados" className="px-4 pb-4">
                    {installers.map(channel => (
                      <li key={channel.id} className="group relative ml-3 pl-5 pt-3">
                        <span aria-hidden="true" className="absolute bottom-0 left-0 top-0 w-px bg-navy-200 group-last:bottom-1/2" />
                        <span aria-hidden="true" className="absolute left-0 top-[calc(50%+6px)] h-px w-5 bg-navy-200 group-last:top-1/2" />
                        <div className="rounded-lg border border-surface-3">
                          <ChannelRow channel={channel} commitment={commitmentLabel(channel.id)} onChannelClick={onChannelClick} />
                        </div>
                      </li>
                    ))}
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
                  <ChannelRow channel={channel} commitment={commitmentLabel(channel.id)} onChannelClick={onChannelClick} />
                </li>)}</ul>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
