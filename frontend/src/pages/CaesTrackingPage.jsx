import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useAuthContext } from '../components/AuthProvider';
import { supabase } from '../lib/supabase';
import { fetchAllRows } from '../lib/rvc.mjs';

const year = 2027;
const quarters = [1, 2, 3, 4];
const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const mwh = value => value == null ? 'Sin informar' : number.format(value) + ' MWh';
const sum = values => {
  const reported = values.filter(value => value != null);
  return reported.length ? reported.reduce((total, value) => total + Number(value), 0) : null;
};
const exportNumber = value => value == null ? null : Number(value);
const csvText = value => typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;

export default function CaesTrackingPage() {
  const { user, isManager } = useAuthContext();
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [owner, setOwner] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [format, setFormat] = useState('xlsx');
  const [exportError, setExportError] = useState('');
  const scope = user ? user.id + ':' + Boolean(isManager) : '';

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    setResults(null);
    setError('');
    setOwner('all');
    setExportError('');
    const read = (table, fields) => fetchAllRows(() => {
      const query = supabase.from(table)
        .select(`channel_id,${fields},channels!inner(name,assigned_to)`)
        .eq('year', year);
      if (table === 'channel_caes_development') query.order('quarter');
      return isManager ? query : query.eq('channels.assigned_to', user.id);
    }, 500, 'channel_id');
    async function load() {
      try {
        const [annual, quarterly] = await Promise.all([
          read('channel_caes_annual_commitments', 'committed_mwh'),
          read('channel_caes_development', 'quarter,committed_mwh,delivered_mwh'),
        ]);
        if (!active) return;
        const channels = new Map();
        for (const row of [...annual, ...quarterly]) {
          if (!channels.has(row.channel_id)) {
            channels.set(row.channel_id, {
              id: row.channel_id, name: row.channels.name, owner: row.channels.assigned_to,
              annual: null, quarters: {},
            });
          }
          const channel = channels.get(row.channel_id);
          if (row.quarter == null) channel.annual = row.committed_mwh;
          else channel.quarters[row.quarter] = row;
        }
        const owners = [...new Set([...channels.values()].map(channel => channel.owner).filter(Boolean))];
        let profiles = [];
        if (owners.length && isManager) {
          const response = await supabase.from('profiles').select('id, full_name').in('id', owners);
          if (response.error) throw response.error;
          profiles = response.data;
        }
        if (active) setResults({
          scope,
          profiles,
          channels: [...channels.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')),
        });
      } catch {
        if (active) setError('No se pudo cargar el seguimiento CAEs.');
      }
    }
    load();
    return () => { active = false; };
  }, [scope, retry]);

  if (error) return <p role="alert" className="text-sm text-red-600">{error} <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>Reintentar</button></p>;
  if (!results || results.scope !== scope) return <p role="status" className="text-sm text-text-secondary">Cargando seguimiento CAEs…</p>;

  const channels = results.channels.filter(channel => !isManager || owner === 'all' || channel.owner === owner);
  const names = new Map(results.profiles.map(profile => [profile.id, profile.full_name]));
  const periods = quarters.map(quarter => ({
    quarter,
    commitment: sum(channels.map(channel => channel.quarters[quarter]?.committed_mwh)),
    production: sum(channels.map(channel => channel.quarters[quarter]?.delivered_mwh)),
  }));
  const annual = sum(channels.map(channel => channel.annual));
  const production = sum(periods.map(period => period.production));
  const scale = Math.max(1, ...periods.flatMap(period => [period.commitment ?? 0, period.production ?? 0]));
  const progress = annual > 0 && production != null ? percent.format(production / annual) : 'Sin informar';

  async function exportData() {
    setExporting(true);
    setExportError('');
    try {
      const XLSX = await import('xlsx');
      const rows = channels.map(channel => ({
        Canal: channel.name,
        ...(isManager ? { KAM: names.get(channel.owner) || '' } : {}),
        'Compromiso anual (MWh)': exportNumber(channel.annual),
        ...Object.fromEntries(quarters.flatMap(quarter => [
          [`T${quarter} compromiso (MWh)`, exportNumber(channel.quarters[quarter]?.committed_mwh)],
          [`T${quarter} producción (MWh)`, exportNumber(channel.quarters[quarter]?.delivered_mwh)],
        ])),
      }));
      if (format === 'csv') {
        const safeRows = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, csvText(value)])));
        const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(safeRows), { FS: ';' });
        const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'seguimiento_caes_2027.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Canales');
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([
          { Periodo: 'Anual', 'Compromiso (MWh)': annual, 'Producción (MWh)': production },
          ...periods.map(period => ({
            Periodo: 'T' + period.quarter, 'Compromiso (MWh)': period.commitment, 'Producción (MWh)': period.production,
          })),
        ]), 'Resumen');
        XLSX.writeFile(workbook, 'seguimiento_caes_2027.xlsx');
      }
    } catch {
      setExportError('No se pudo generar el archivo. Vuelve a intentarlo.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold text-text-primary">Seguimiento CAEs 2027</h1>
        <div className="flex flex-wrap items-center gap-2">
          {isManager && <select aria-label="Cartera por KAM" value={owner} onChange={event => setOwner(event.target.value)} className="rounded-lg border border-surface-3 bg-white px-2 py-2 text-sm">
            <option value="all">Equipo CAEs</option>
            {results.profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.full_name}</option>)}
          </select>}
          <select aria-label="Formato de extracción" value={format} onChange={event => setFormat(event.target.value)} className="rounded-lg border border-surface-3 bg-white px-2 py-2 text-sm">
            <option value="xlsx">Excel</option><option value="csv">CSV</option>
          </select>
          <button type="button" disabled={!channels.length || exporting} onClick={exportData}
            className="flex items-center gap-2 rounded-lg bg-navy-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">
            <Download size={15} />{exporting ? 'Preparando…' : 'Extraer'}
          </button>
        </div>
      </header>
      {exportError && <p role="alert" className="text-sm text-red-600">{exportError}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Compromiso anual', mwh(annual)],
          ['Compromiso T1', mwh(periods[0].commitment)],
          ['Producción acumulada', mwh(production)],
          ['Cumplimiento anual', progress],
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-surface-3 bg-white p-3 sm:p-4">
          <p className="text-sm text-text-secondary">{label}</p>
          <p className="mt-1 text-lg font-bold text-navy-700 sm:text-xl">{value}</p>
        </div>)}
      </div>
      <section className="rounded-xl border border-surface-3 bg-white p-4">
        <h2 className="font-bold text-text-primary">Avance anual</h2>
        <p className="mt-2 text-sm text-text-secondary">{production != null && annual != null ? `${mwh(production)} de ${mwh(annual)}` : `Producción: ${mwh(production)} · Compromiso: ${mwh(annual)}`}</p>
        <div aria-hidden="true" className="mt-2 h-3 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-teal-600"
            style={{ width: `${annual > 0 ? Math.min(100, 100 * (production ?? 0) / annual) : 0}%` }} />
        </div>
      </section>
      <section className="rounded-xl border border-surface-3 bg-white p-4">
        <h2 className="font-bold text-text-primary">Compromiso y producción por trimestre</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {periods.map(period => <div key={period.quarter} className="space-y-2 rounded-lg border border-surface-3 p-3">
            <h3 className="text-sm font-bold text-text-primary">T{period.quarter}</h3>
            {[['Compromiso', period.commitment, 'bg-navy-600'], ['Producción', period.production, 'bg-teal-600']].map(([label, value, color]) => (
              <div key={label}>
                <p className="flex justify-between gap-2 text-xs text-text-secondary"><span>{label}</span><strong>{mwh(value)}</strong></p>
                <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${100 * (value ?? 0) / scale}%` }} />
                </div>
              </div>
            ))}
          </div>)}
        </div>
      </section>
      <section className="rounded-xl border border-surface-3 bg-white p-4">
        <h2 className="font-bold text-text-primary">Desglose por canal</h2>
        {channels.length === 0 ? <p className="mt-2 text-sm text-text-secondary">No hay compromisos ni producción registrados para esta cartera.</p> :
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-surface-3 text-left text-xs text-text-secondary">
                <th scope="col" className="py-2">Canal</th>
                {isManager && <th scope="col" className="px-2">KAM</th>}
                <th scope="col" className="px-2 text-right">Compromiso anual</th>
                <th scope="col" className="px-2 text-right">Compromiso T1</th>
                <th scope="col" className="px-2 text-right">Producción acumulada</th>
              </tr></thead>
              <tbody>{channels.map(channel => <tr key={channel.id} className="border-b border-surface-3 last:border-0">
                <th scope="row" className="py-2 text-left font-semibold">{channel.name}</th>
                {isManager && <td className="px-2">{names.get(channel.owner) || '—'}</td>}
                <td className="whitespace-nowrap px-2 text-right">{mwh(channel.annual)}</td>
                <td className="whitespace-nowrap px-2 text-right">{mwh(channel.quarters[1]?.committed_mwh)}</td>
                <td className="whitespace-nowrap px-2 text-right">{mwh(sum(quarters.map(quarter => channel.quarters[quarter]?.delivered_mwh)))}</td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>
    </div>
  );
}
