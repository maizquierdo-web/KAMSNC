import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const emptyQuarter = {
  committed_mwh: '', delivered_mwh: '', commercial_followup: '', next_action: '', next_action_date: '',
};
const inputClass = 'mt-1 w-full rounded-lg border border-surface-3 bg-white px-3 py-2 text-sm text-text-primary';
const volume = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

export default function ChannelCaesDevelopment({ channelId }) {
  const [year, setYear] = useState(2027);
  const [quarter, setQuarter] = useState(1);
  const [annual, setAnnual] = useState(null);
  const [annualDraft, setAnnualDraft] = useState('');
  const [annualMessage, setAnnualMessage] = useState(null);
  const [annualSaving, setAnnualSaving] = useState(false);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(emptyQuarter);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(false);
    setMessage(null);
    setAnnualMessage(null);
    async function load() {
      try {
        const [{ data, error }, annualResult] = await Promise.all([
          supabase.from('channel_caes_development').select('*').eq('channel_id', channelId).eq('year', year),
          supabase.from('channel_caes_annual_commitments').select('committed_mwh').eq('channel_id', channelId).eq('year', year).maybeSingle(),
        ]);
        if (!current) return;
        if (error || annualResult.error) throw error || annualResult.error;
        const commitment = annualResult.data?.committed_mwh ?? null;
        setAnnual(commitment);
        setAnnualDraft(commitment == null ? '' : String(commitment));
        setRows(data);
        setQuarter(1);
        setForm(data.find(row => row.quarter === 1) ?? emptyQuarter);
      } catch {
        if (current) setLoadError(true);
      } finally {
        if (current) setLoading(false);
      }
    }
    load();
    return () => { current = false; };
  }, [channelId, year, reload]);

  async function saveAnnual(event) {
    event.preventDefault();
    if (annualSaving || loading || loadError || annualDraft === '') return;
    setAnnualSaving(true);
    setAnnualMessage(null);
    const committed_mwh = Number(annualDraft);
    try {
      const table = supabase.from('channel_caes_annual_commitments');
      const write = annual == null
        ? table.insert({ channel_id: channelId, year, committed_mwh })
        : table.update({ committed_mwh }).eq('channel_id', channelId).eq('year', year).eq('committed_mwh', annual);
      const { data, error } = await write.select('committed_mwh').maybeSingle();
      if (error?.code === '23505' || (!error && !data)) {
        setAnnualMessage({ error: true, text: 'El compromiso ha cambiado o ya no tienes permiso. Reabre la ficha antes de guardar.' });
        return;
      }
      if (error) throw error;
      setAnnual(data.committed_mwh);
      setAnnualDraft(String(data.committed_mwh));
      setAnnualMessage({ text: 'Compromiso anual guardado.' });
    } catch {
      setAnnualMessage({ error: true, text: 'No se pudo guardar el compromiso anual. Vuelve a intentarlo.' });
    } finally {
      setAnnualSaving(false);
    }
  }

  function selectQuarter(value) {
    setQuarter(value);
    setForm(rows.find(row => row.quarter === value) ?? emptyQuarter);
    setMessage(null);
  }

  async function save(event) {
    event.preventDefault();
    if (saving || loading || loadError) return;
    setSaving(true);
    setMessage(null);
    const previous = rows.find(row => row.quarter === quarter);
    const values = {
      committed_mwh: form.committed_mwh === '' || form.committed_mwh == null ? null : Number(form.committed_mwh),
      delivered_mwh: form.delivered_mwh === '' || form.delivered_mwh == null ? null : Number(form.delivered_mwh),
      commercial_followup: form.commercial_followup.trim(),
      next_action: form.next_action.trim(),
      next_action_date: form.next_action_date || null,
    };
    try {
      const table = supabase.from('channel_caes_development');
      const write = previous
        ? table.update(values)
          .eq('channel_id', channelId).eq('year', year).eq('quarter', quarter).eq('updated_at', previous.updated_at)
        : table.insert({ ...values, channel_id: channelId, year, quarter });
      const { data, error } = await write.select().maybeSingle();
      if (error?.code === '23505' || (!error && !data)) {
        setMessage({ error: true, text: 'Hay otra versión del trimestre o han cambiado tus permisos. Copia tus cambios antes de recargar.' });
        return;
      }
      if (error) throw error;
      setRows(current => [...current.filter(row => row.quarter !== quarter), data]);
      setForm(data);
      setMessage({ text: 'Trimestre guardado.' });
    } catch {
      setMessage({ error: true, text: 'No se pudo guardar el trimestre. Comprueba tus permisos o vuelve a intentarlo.' });
    } finally {
      setSaving(false);
    }
  }

  const original = rows.find(row => row.quarter === quarter) ?? emptyQuarter;
  const dirty = Object.keys(emptyQuarter).some(key => String(form[key] ?? '') !== String(original[key] ?? ''));
  const field = key => ({
    value: form[key] ?? '',
    onChange: event => {
      setForm(current => ({ ...current, [key]: event.target.value }));
      setMessage(null);
    },
  });
  const annualDirty = annualDraft !== String(annual ?? '');
  return (
    <section className="rounded-xl border border-surface-3 bg-white p-3.5 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-text-primary">Desarrollo CAEs</h2>
        <div role="group" aria-label="Año de seguimiento" className="flex gap-1 rounded-lg border border-surface-3 p-1">
          {[2026, 2027].map(value => (
            <button type="button" key={value} aria-pressed={year === value}
              disabled={value !== year && (saving || dirty || annualSaving || annualDirty)}
              onClick={() => setYear(value)}
              className={`rounded-md px-3 py-1.5 text-xs font-bold disabled:opacity-40 ${year === value ? 'bg-navy-700 text-white' : 'text-text-secondary hover:bg-surface-1'}`}>
              {value}
            </button>
          ))}
        </div>
      </div>
      {loading && <p role="status" className="text-sm text-text-secondary">Cargando desarrollo CAEs…</p>}
      {loadError && <p role="alert" className="text-sm text-red-600">
        No se pudo cargar el desarrollo CAEs. <button className="underline" onClick={() => setReload(key => key + 1)}>Reintentar</button>
      </p>}
      {!loading && !loadError && <>
        <form onSubmit={saveAnnual} className="mb-5 border-b border-surface-3 pb-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-xs font-semibold">Compromiso anual {year} (MWh)
              <input type="number" min="0" max="99999999999.999" step="0.001" className={inputClass}
                value={annualDraft} disabled={annualSaving} onChange={event => {
                  setAnnualDraft(event.target.value);
                  setAnnualMessage(null);
                }} />
            </label>
            <button type="submit" disabled={annualSaving || !annualDirty || annualDraft === ''}
              className="rounded-lg bg-navy-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">
              {annualSaving ? 'Guardando…' : 'Guardar compromiso anual'}
            </button>
            {annualDirty && <button type="button" disabled={annualSaving} className="px-2 py-2 text-xs"
              onClick={() => { setAnnualDraft(String(annual ?? '')); setAnnualMessage(null); }}>Cancelar</button>}
          </div>
          {annualMessage && <p role={annualMessage.error ? 'alert' : 'status'}
            className={annualMessage.error ? 'mt-2 text-xs text-red-600' : 'mt-2 text-xs text-text-secondary'}>{annualMessage.text}</p>}
        </form>
        <h3 className="mb-2 text-sm font-bold">Compromisos trimestrales</h3>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Trimestres">
          {[1, 2, 3, 4].map(value => {
            const amount = rows.find(row => row.quarter === value)?.committed_mwh;
            return <button type="button" key={value} aria-pressed={quarter === value}
              disabled={saving || (dirty && quarter !== value)} onClick={() => selectQuarter(value)}
              className={'rounded-lg border px-3 py-2 text-left text-xs disabled:opacity-60 ' +
                (quarter === value ? 'border-navy-400 bg-navy-50' : 'border-surface-3 hover:bg-surface-0')}>
              <span className="block font-bold">T{value}</span>
              <span className="text-text-secondary">{amount == null ? 'Sin compromiso' : volume.format(amount) + ' MWh'}</span>
            </button>;
          })}
        </div>
        <form onSubmit={save} className="space-y-3">
          <fieldset disabled={saving} className="space-y-3">
            <legend className="mb-2 text-sm font-bold">Seguimiento comercial · T{quarter} {year}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold">Compromiso (MWh)
                <input type="number" min="0" max="99999999999.999" step="0.001" className={inputClass} {...field('committed_mwh')} />
              </label>
              <label className="text-xs font-semibold">Volumen realizado (MWh)
                <input type="number" min="0" max="99999999999.999" step="0.001" className={inputClass} {...field('delivered_mwh')} />
              </label>
            </div>
            <label className="block text-xs font-semibold">Avances, compromisos y bloqueos
              <textarea rows={3} maxLength={4000} className={inputClass} {...field('commercial_followup')} />
            </label>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <label className="text-xs font-semibold">Próxima acción comercial
                <input maxLength={500} className={inputClass} {...field('next_action')} />
              </label>
              <label className="text-xs font-semibold">Fecha prevista
                <input type="date" className={inputClass} {...field('next_action_date')} />
              </label>
            </div>
          </fieldset>
          {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-xs text-red-600' : 'text-xs text-text-secondary'}>{message.text}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!dirty || saving} className="rounded-lg bg-navy-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">
              {saving ? 'Guardando…' : 'Guardar trimestre'}
            </button>
            {dirty && <button type="button" disabled={saving} onClick={() => selectQuarter(quarter)} className="rounded-lg px-3 py-2 text-xs font-semibold">Cancelar cambios</button>}
          </div>
        </form>
      </>}
    </section>
  );
}
