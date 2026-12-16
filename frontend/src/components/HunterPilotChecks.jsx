import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { loadHunterPilot } from '../lib/hunterPilot.mjs';

export default function HunterPilotChecks({ channel, refreshKey }) {
  const [checks, setChecks] = useState(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    setFailed(false);
    loadHunterPilot(supabase, channel).then(
      result => { if (current) setChecks(result); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [channel, refreshKey, revision]);

  return (
    <details className="mb-3 rounded-xl border border-surface-3 bg-white p-3.5">
      <summary className="cursor-pointer text-sm font-bold text-text-primary">Hunter Canvas</summary>
      <p className="mt-2 text-xs text-text-secondary">Revisa las evidencias y confirma los pasos que hayas comprobado.</p>
      {failed && <p role="alert" className="mt-2 text-xs text-red-600">No se pudieron consultar las evidencias de la ficha.</p>}
      {!checks && !failed && <p role="status" className="mt-2 text-xs text-text-secondary">Comprobando evidencias…</p>}
      {checks?.some(check => !check.canConfirm) && (
        <p role="status" className="mt-2 text-xs text-text-secondary">Guardado de confirmaciones pendiente de activar.</p>
      )}
      {checks && ['Investigación', 'Contactado', 'Negociación'].map(phase => {
        const steps = checks.filter(check => check.phase === phase);
        const pending = steps.filter(check => check.state !== 'Confirmado').length;
        return (
          <details key={phase} className="mt-2 rounded-lg border border-surface-3 px-3 py-2">
            <summary className="cursor-pointer text-xs font-bold">{phase} · {pending} por comprobar</summary>
            <ul className="divide-y divide-surface-3">
              {steps.map(check => (
                <ChecklistStep key={check.key} channelId={channel.id} check={check}
                  onSaved={() => setRevision(value => value + 1)} />
              ))}
            </ul>
          </details>
        );
      })}
    </details>
  );
}

function ChecklistStep({ channelId, check, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(remove = false) {
    setSaving(true);
    setError('');
    try {
      const table = supabase.from('hunter_check_confirmations');
      const result = remove
        ? await table.delete().eq('channel_id', channelId).eq('check_key', check.key)
        : await table.upsert({
          channel_id: channelId,
          check_key: check.key,
          evidence: note.trim(),
        }, { onConflict: 'channel_id,check_key' });
      if (result.error) throw result.error;
      setEditing(false);
      onSaved();
    } catch {
      setError('No se pudo guardar el cambio. Vuelve a intentarlo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span>{check.label}</span>
        <div className="flex flex-wrap items-center gap-2">
          <span className={check.state === 'Confirmado' ? 'text-emerald-700' : 'text-amber-800'}>
            {check.state}{check.confirmation ? ' · Manual' : ''}
          </span>
          {check.canConfirm && !editing && (
            <button type="button" className="rounded border border-navy-200 px-2 py-1 text-navy-700"
              onClick={() => {
                setNote(check.confirmation?.evidence ?? '');
                setError('');
                setEditing(true);
              }}>
              {check.confirmation ? 'Editar confirmación' : 'Confirmar paso'}
            </button>
          )}
        </div>
      </div>
      <p className="mt-0.5 text-xs text-text-secondary">{check.evidence}</p>
      <p className="mt-1 text-[11px] text-text-secondary">
        {check.priority} · {check.block} · {check.source}
      </p>
      {editing && (
        <form className="mt-2 space-y-2" onSubmit={event => { event.preventDefault(); save(); }}>
          <label className="block text-xs font-semibold">
            Evidencia o referencia
            <textarea className="mt-1 block w-full rounded border border-surface-3 p-2 text-sm"
              rows={2} required maxLength={1500} value={note} disabled={saving}
              onChange={event => setNote(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <button type="submit" disabled={saving || !note.trim()} className="rounded bg-navy-700 px-2 py-1 text-white">
              {saving ? 'Guardando…' : 'Guardar confirmación'}
            </button>
            {check.confirmation && (
              <button type="button" disabled={saving} className="text-red-700" onClick={() => save(true)}>
                Retirar confirmación manual
              </button>
            )}
            <button type="button" disabled={saving} onClick={() => setEditing(false)}>Cancelar</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    </li>
  );
}
