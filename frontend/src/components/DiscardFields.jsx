import { REJECTION_REASON_OPTIONS } from '../lib/crmConstants';

const fieldClass = 'mt-1 w-full rounded-xl border border-surface-3 bg-white px-3 py-2 text-sm';

export default function DiscardFields({ status, value, onChange }) {
  const options = REJECTION_REASON_OPTIONS[status] ?? {};
  const reason = value.rejection_reason ?? '';
  const subreasons = Object.hasOwn(options, reason) ? options[reason] : [];
  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold">
        Motivo principal *
        <select className={fieldClass} value={reason} required onChange={event => onChange({
          ...value, rejection_reason: event.target.value, rejection_subreason: '',
        })}>
          <option value="">Selecciona un motivo</option>
          {reason && !Object.hasOwn(options, reason) && <option value={reason}>{reason} (histórico)</option>}
          {Object.keys(options).map(option => <option key={option}>{option}</option>)}
        </select>
      </label>
      {subreasons.length > 0 && (
        <label className="block text-xs font-semibold">
          Submotivo *
          <select className={fieldClass} value={value.rejection_subreason ?? ''} required
            onChange={event => onChange({ ...value, rejection_subreason: event.target.value })}>
            <option value="">Selecciona un submotivo</option>
            {subreasons.map(option => <option key={option}>{option}</option>)}
          </select>
        </label>
      )}
      <label className="block text-xs font-semibold">
        Observaciones *
        <textarea className={fieldClass} rows={3} value={value.rejection_observations ?? ''} required
          placeholder="Describe qué ha motivado el descarte"
          onChange={event => onChange({ ...value, rejection_observations: event.target.value })} />
      </label>
    </div>
  );
}
