import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { STATUS_CONFIG } from '../lib/crmConstants';
import { supabase } from '../lib/supabase';

const aggregatorModel = 'aggregator_of_aggregators';

function ChannelLink({ channel }) {
  return (
    <Link className="font-semibold text-navy-700 underline" to={'/channels?detail=' + channel.id}>
      {channel.name}
    </Link>
  );
}

export default function ChannelCaesNetwork({ channel, onUpdate }) {
  const parentId = channel.caes_parent_channel_id;
  const isAggregator = channel.caes_contract_model === aggregatorModel;
  const [open, setOpen] = useState(false);
  const [records, setRecords] = useState(null);
  const [selected, setSelected] = useState(parentId ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setRecords(null);
    setError('');
    setSelected(parentId ?? '');
    const channels = supabase.from('channels').select('id, name, status');
    const query = isAggregator
      ? channels.eq('caes_parent_channel_id', channel.id)
      : channels.eq('caes_contract_model', aggregatorModel).neq('id', channel.id);

    async function load() {
      try {
        const { data, error: loadError } = await query.order('name').order('id');
        if (loadError) throw loadError;
        if (current) setRecords(data ?? []);
      } catch {
        if (current) setError('No se pudo cargar la red CAEs. Cierra y vuelve a abrir esta sección.');
      }
    }
    load();
    return () => { current = false; };
  }, [open, isAggregator, channel.id, parentId]);

  async function save(event) {
    event.preventDefault();
    if (saving || selected === (parentId ?? '')) return;
    setSaving(true);
    setError('');
    try {
      const update = supabase.from('channels')
        .update({ caes_parent_channel_id: selected || null }).eq('id', channel.id);
      const { data, error: saveError } = await (parentId
        ? update.eq('caes_parent_channel_id', parentId)
        : update.is('caes_parent_channel_id', null))
        .select('caes_parent_channel_id').maybeSingle();
      if (saveError) throw saveError;
      if (!data) {
        setError('El vínculo cambió o no tienes permiso para editarlo. Actualiza la ficha.');
        return;
      }
      onUpdate(data);
    } catch (saveError) {
      setError(saveError.code === '23503' || saveError.code === '23514'
        ? 'No se pudo vincular el instalador al agregador seleccionado.'
        : 'No se pudo guardar el vínculo. Vuelve a intentarlo.');
    } finally {
      setSaving(false);
    }
  }

  const parent = records?.find(record => record.id === parentId);

  return (
    <details className="mb-3 rounded-xl border border-surface-3 bg-white p-3.5"
      onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-bold text-text-primary">
        {isAggregator ? 'Instaladores vinculados' : parentId ? 'Canal principal vinculado' : 'Canal principal CAEs'}
      </summary>
      {!records && !error && <p className="mt-2 text-xs" role="status">Cargando canales…</p>}
      {isAggregator && records && (
        <div className="mt-2 space-y-2 text-xs">
          <p>Da de alta cada instalador como canal CAEs y selecciónalo desde su ficha.</p>
          {records.length === 0 ? <p>No hay instaladores vinculados visibles.</p> : (
            <ul className="divide-y divide-surface-3">
              {records.map(installer => (
                <li key={installer.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <ChannelLink channel={installer} />
                  <span>{STATUS_CONFIG[installer.status]?.label || installer.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {!isAggregator && records && (
        <form onSubmit={save} className="mt-2 space-y-2 text-xs">
          {parent && <p>Canal principal · <ChannelLink channel={parent} /></p>}
          <label className="block font-semibold">
            Agregador de agregadores
            <select className="mt-1 block w-full rounded-lg border border-surface-3 bg-white p-2"
              value={selected} disabled={saving} onChange={event => setSelected(event.target.value)}>
              <option value="">Sin canal principal</option>
              {parentId && !parent && <option value={parentId} disabled>Canal principal vinculado fuera de esta lista</option>}
              {records.map(record => <option key={record.id} value={record.id}>{record.name}</option>)}
            </select>
          </label>
          <button type="submit" disabled={saving || selected === (parentId ?? '')}
            className="rounded-lg bg-navy-700 px-3 py-1.5 font-bold text-white disabled:opacity-50">
            {saving ? 'Guardando…' : 'Guardar vínculo'}
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-xs text-red-700" role="alert">{error}</p>}
    </details>
  );
}
