import { useState } from 'react';
import { CHANNEL_CATEGORIES } from '../lib/crmConstants';
import { supabase } from '../lib/supabase';

const actions = CHANNEL_CATEGORIES.CAEs.subcategories;
const format = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const empty = {};

export default function CaesActionVolumeShare({ channel, onSaved }) {
  const available = channel.caes_action_volume_share !== undefined;
  const shares = channel.caes_action_volume_share ?? empty;
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const entries = Object.entries(draft ?? shares).filter(([, value]) => value !== '');
  const invalid = entries.some(([, value]) => !/^\d{1,3}([.,]\d{1,2})?$/.test(String(value))
    || Number(String(value).replace(',', '.')) > 100);
  const points = invalid ? 0 : entries.reduce(
    (total, [, value]) => total + Math.round(Number(String(value).replace(',', '.')) * 100), 0
  );
  const exceeds = points > 10000;
  const validation = invalid ? 'Introduce porcentajes entre 0 y 100 con hasta dos decimales.'
    : exceeds ? 'El total asignado supera el 100 %.' : '';

  async function save(event) {
    event.preventDefault();
    if (validation || saving) return;
    setSaving(true);
    setError('');
    try {
      const nextShares = Object.fromEntries(entries.map(
        ([action, value]) => [action, Number(String(value).replace(',', '.'))]
      ));
      const { data, error: saveError } = await supabase.from('channels')
        .update({ caes_action_volume_share: nextShares }).eq('id', channel.id)
        .select('caes_action_volume_share').single();
      if (saveError) throw saveError;
      onSaved(data.caes_action_volume_share);
      setDraft(null);
      setNotice('Reparto guardado.');
    } catch (saveError) {
      setError(saveError.code === '23514'
        ? 'Revisa que el reparto total no supere el 100 %.'
        : 'No se pudo guardar el reparto. Vuelve a intentarlo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mb-3 rounded-xl border border-surface-3 bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-text-primary">Potencial por actuación</h2>
        {available && draft === null && (
          <button type="button" className="rounded border border-navy-200 px-2.5 py-1.5 text-xs font-bold text-navy-700"
            onClick={() => { setNotice(''); setError(''); setDraft({ ...shares }); }}>Editar reparto</button>
        )}
      </div>
      {!available ? <p className="mt-2 text-xs text-text-secondary">Pendiente de habilitar en la base de datos.</p>
        : draft === null ? (
          <div className="mt-2 space-y-2 text-xs text-text-secondary">
            {entries.length ? (
              <ul className="flex flex-wrap gap-2">
                {entries.map(([action, value]) => <li key={action} className="rounded bg-navy-50 px-2 py-1">{action} · {format.format(value)} %</li>)}
              </ul>
            ) : <p>Reparto de volumen sin informar.</p>}
            {entries.length > 0 && <p>Total asignado {format.format(points / 100)} % · Pendiente {format.format((10000 - points) / 100)} %</p>}
          </div>
        ) : (
          <form onSubmit={save} className="mt-2 space-y-3">
            <p className="text-xs text-text-secondary">Indica qué porcentaje del volumen potencial corresponde a cada actuación.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {actions.map(action => (
                <label key={action} className="flex items-center justify-between gap-2 rounded border border-surface-3 p-2 text-xs">
                  <span>{action}</span>
                  <span className="flex items-center gap-1">
                    <input type="text" inputMode="decimal" aria-label={action + ' (%)'}
                      className="w-16 rounded border border-surface-3 px-1.5 py-1"
                      value={draft[action] ?? ''} disabled={saving}
                      onChange={event => setDraft(current => ({ ...current, [action]: event.target.value }))} /> %
                  </span>
                </label>
              ))}
            </div>
            {!invalid && <p className="text-xs font-semibold" aria-live="polite">
              Total asignado {format.format(points / 100)} %
              {!exceeds && <> · Pendiente {format.format((10000 - points) / 100)} %</>}
            </p>}
            {(validation || error) && <p role="alert" className="text-xs text-red-700">{validation || error}</p>}
            <div className="flex gap-3 text-xs font-bold">
              <button type="submit" disabled={Boolean(validation) || saving}
                className="rounded bg-navy-700 px-3 py-1.5 text-white disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar reparto'}</button>
              <button type="button" disabled={saving} onClick={() => setDraft(null)}>Cancelar</button>
            </div>
          </form>
        )}
      {notice && <p className="mt-2 text-xs text-emerald-700" role="status">{notice}</p>}
    </section>
  );
}
