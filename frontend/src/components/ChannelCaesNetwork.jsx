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
  const role = isAggregator ? 'aggregator' : channel.caes_is_installer ? 'installer' : '';
  const [draftRole, setDraftRole] = useState(role);
  const [selected, setSelected] = useState(parentId ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setRecords(null);
    setError('');
    setDraftRole(role);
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
  }, [open, isAggregator, channel.id, parentId, role]);

  const nextParent = draftRole === 'installer' ? selected || null : null;
  const changed = draftRole !== role || nextParent !== parentId;

  async function save(event) {
    event.preventDefault();
    if (saving || !changed) return;
    setSaving(true);
    setError('');
    try {
      const update = supabase.from('channels')
        .update({
          caes_parent_channel_id: nextParent,
          caes_is_installer: draftRole === 'installer',
          ...(draftRole === 'aggregator' && !isAggregator ? { caes_contract_model: aggregatorModel } : {}),
          ...(isAggregator && draftRole !== 'aggregator' ? { caes_contract_model: null } : {}),
        }).eq('id', channel.id).eq('caes_is_installer', channel.caes_is_installer);
      const matchingRole = channel.caes_contract_model
        ? update.eq('caes_contract_model', channel.caes_contract_model)
        : update.is('caes_contract_model', null);
      const { data, error: saveError } = await (parentId
        ? matchingRole.eq('caes_parent_channel_id', parentId)
        : matchingRole.is('caes_parent_channel_id', null))
        .select('caes_parent_channel_id, caes_is_installer, caes_contract_model').maybeSingle();
      if (saveError) throw saveError;
      if (!data) {
        setError('El vínculo cambió o no tienes permiso para editarlo. Actualiza la ficha.');
        return;
      }
      onUpdate(data);
    } catch (saveError) {
      const code = saveError?.code;
      if (code === '42501') {
        setError('Tu perfil no tiene permiso para guardar este cambio en la ficha.');
      } else if (['23001', '23503', '23514'].includes(code)) {
        setError(isAggregator && draftRole !== 'aggregator'
          ? 'Desvincula primero a los instaladores para cambiar el rol del agregador.'
          : 'Comprueba que el canal principal sigue configurado como Agregador de agregadores y que el instalador está en una ficha distinta.');
      } else {
        const reference = /^[A-Z0-9]{5,8}$/.test(code ?? '') ? ' Código: ' + code + '.' : '';
        setError('No se pudo guardar el vínculo.' + reference);
      }
    } finally {
      setSaving(false);
    }
  }

  const parent = records?.find(record => record.id === parentId);

  return (
    <details className="mb-3 rounded-xl border border-surface-3 bg-white p-3.5"
      onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-bold text-text-primary">
        Red CAEs{role && (isAggregator ? ' · Agregador de agregadores' : ' · Instalador')}
      </summary>
      {!records && !error && <p className="mt-2 text-xs" role="status">Cargando canales…</p>}
      {isAggregator && records && (
        <div className="mt-2 space-y-2 text-xs">
          <p>Da de alta cada instalador como canal CAEs y marca la etiqueta Instalador en su ficha y selecciona este agregador.</p>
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
      {records && (
        <form onSubmit={save} className="mt-2 space-y-2 text-xs">
          <label className="block font-semibold">
            Etiqueta en la red CAEs
            <select className="mt-1 block w-full rounded-lg border border-surface-3 bg-white p-2"
              value={draftRole} disabled={saving} onChange={event => {
                setDraftRole(event.target.value);
                setSelected(event.target.value === 'installer' ? parentId ?? '' : '');
              }}>
              <option value="">Sin etiqueta</option>
              <option value="aggregator">Agregador de agregadores</option>
              <option value="installer">Instalador</option>
            </select>
          </label>
          {draftRole === 'aggregator' && !isAggregator && <p>Se guardará Agregador de agregadores como modelo de contrato.</p>}
          {draftRole === 'installer' && <>
          {parent && <p>Canal principal · <ChannelLink channel={parent} /></p>}
          <label className="block font-semibold">
            Agregador de agregadores
            <select className="mt-1 block w-full rounded-lg border border-surface-3 bg-white p-2"
              value={selected} disabled={saving} onChange={event => setSelected(event.target.value)}>
              <option value="">Sin canal principal</option>
              {parentId && !parent && <option value={parentId} disabled>Canal principal vinculado fuera de esta lista</option>}
              {!isAggregator && records.map(record => <option key={record.id} value={record.id}>{record.name}</option>)}
            </select>
          </label>
          </>}
          <button type="submit" disabled={saving || !changed}
            className="rounded-lg bg-navy-700 px-3 py-1.5 font-bold text-white disabled:opacity-50">
            {saving ? 'Guardando…' : 'Guardar red CAEs'}
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-xs text-red-700" role="alert">{error}</p>}
    </details>
  );
}
