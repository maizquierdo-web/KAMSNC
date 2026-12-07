import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { loadHunterPilot } from '../lib/hunterPilot.mjs';

export default function HunterPilotChecks({ channel, refreshKey }) {
  const [checks, setChecks] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    setChecks(null);
    setFailed(false);
    loadHunterPilot(supabase, channel).then(
      result => { if (current) setChecks(result); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [channel, refreshKey]);

  return (
    <details className="mb-3 rounded-xl border border-surface-3 bg-white p-3.5">
      <summary className="cursor-pointer text-sm font-bold text-text-primary">Cualificación comercial · Piloto</summary>
      <p className="mt-2 text-xs text-text-secondary">Revisa las evidencias antes de avanzar. Los nuevos checks son orientativos durante el piloto.</p>
      {failed && <p role="alert" className="mt-2 text-xs text-red-600">No se pudieron consultar las evidencias de la ficha.</p>}
      {!checks && !failed && <p role="status" className="mt-2 text-xs text-text-secondary">Comprobando evidencias…</p>}
      {checks && <ul className="mt-2 divide-y divide-surface-3">
        {checks.map(check => <li key={check.label} className="py-2">
          <div className="flex flex-wrap justify-between gap-1 text-xs font-semibold">
            <span>{check.label}</span>
            <span className={check.state === 'Confirmado' ? 'text-emerald-700' : 'text-amber-800'}>{check.state}</span>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">{check.evidence}</p>
        </li>)}
      </ul>}
    </details>
  );
}
