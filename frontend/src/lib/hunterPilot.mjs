import { HUNTER_CHECK_PHASES } from './hunterChecklist.mjs';
import { leadOriginGroups } from './leadSources.mjs';

export async function loadHunterPilot(client, channel) {
  const [checks, confirmations] = await Promise.all([
    loadAutomaticChecks(client, channel),
    client.from('hunter_check_confirmations').select('check_key, evidence')
      .eq('channel_id', channel.id),
  ]);
  if (confirmations.error && confirmations.error.code !== 'PGRST205') {
    throw new Error('No se pudieron consultar las confirmaciones del canal.');
  }
  const byKey = new Map((confirmations.data ?? []).map(row => [row.check_key, row]));
  const automatic = new Map(checks.map(check => [check.key, check]));
  const pull = leadOriginGroups(channel.lead_source).includes('pull');
  return HUNTER_CHECK_PHASES.flatMap(({ phase, deadline, checks: catalog }) => catalog
    .filter(([key]) => key !== 'pull_teams_first' || pull)
    .map(([key, label, block, priority]) => {
      const detected = automatic.get(key);
      const check = {
        key, label, block, priority, phase, deadline,
        source: detected?.source ?? 'Ficha, investigación, actividad o acta',
        state: detected?.state ?? 'GAP',
        evidence: detected?.evidence ?? 'Contrasta este requisito con las evidencias del canal y confirma lo comprobado.',
      };
      const confirmation = byKey.get(check.key);
      return {
        ...check,
        confirmation,
        canConfirm: !confirmations.error,
        state: confirmation ? 'Confirmado' : check.state,
        source: confirmation ? 'Validación manual del equipo comercial' : check.source,
        evidence: confirmation
          ? ['Confirmación manual del equipo comercial.', confirmation.evidence].filter(Boolean).join(' ')
          : check.evidence,
      };
    }));
}

async function loadAutomaticChecks(client, channel) {
  const [interactions, minutes, visits, activity, businessCase] = await Promise.all([
    client.from('channel_interactions').select('created_at, planned_date, is_completed, interaction_type, notes')
      .eq('channel_id', channel.id).in('interaction_type', ['meeting', 'visit'])
      .or('is_completed.eq.true,and(is_completed.is.null,planned_date.is.null)')
      .order('created_at').limit(100),
    client.from('channel_meetings').select('meeting_date').eq('channel_id', channel.id)
      .order('meeting_date').limit(1),
    client.from('visits').select('checkin_at').eq('channel_id', channel.id)
      .not('checkin_at', 'is', null).order('checkin_at').limit(1),
    client.from('channel_interactions').select('created_at').eq('channel_id', channel.id).limit(1),
    client.from('business_cases').select('file_name').eq('channel_id', channel.id)
      .eq('document_type', 'business_case').limit(1),
  ]);
  if (interactions.error || minutes.error || visits.error) {
    throw new Error('No se pudieron comprobar las evidencias del canal.');
  }
  const meetings = interactions.data.filter(row => row.interaction_type === 'meeting');
  const teams = meetings.filter(row => /^Teams:/i.test(row.notes ?? ''));
  const date = row => (row.planned_date || row.created_at || '').slice(0, 10);
  const knownDates = [...meetings.map(date), ...(minutes.data ?? []).map(row => row.meeting_date)].filter(Boolean).sort();
  const firstMeeting = knownDates[0];
  const hasMeeting = Boolean(firstMeeting);
  const leadOrigins = leadOriginGroups(channel.lead_source);
  const pull = leadOrigins.includes('pull');
  const firstVisit = [visits.data?.[0]?.checkin_at?.slice(0,10), ...interactions.data.filter(row => row.interaction_type === 'visit').map(date)].filter(Boolean).sort()[0];
  const teamsDate = teams.map(date).filter(Boolean).sort()[0];
  // A date alone cannot establish the sequence of meetings on the same day.
  const teamsFirst = Boolean(teamsDate && teamsDate === firstMeeting &&
    knownDates.filter(day => day === firstMeeting).length === 1 && (!firstVisit || teamsDate < firstVisit));

  const hasActivity = Boolean(activity.data?.length || minutes.data?.length || visits.data?.length);
  const hasVolume = Number(channel.volume_amount) > 0 && Boolean(channel.volume_unit);
  return [
    { key: 'company_identity', source: 'Ficha del canal', state: channel.name && channel.cif ? 'Hipótesis' : 'GAP', evidence: channel.name && channel.cif ? 'Constan la razón social y el CIF. Contrasta también la actividad y el sector.' : 'Comprueba la razón social, su identificador, la actividad y el sector.' },
    { key: 'initial_contacts', source: 'Ficha del canal', state: channel.contact_name ? 'Hipótesis' : 'GAP', evidence: channel.contact_name ? 'Hay un contacto registrado. Contrasta su función en la cuenta.' : 'Identifica los primeros interlocutores.' },
    { key: 'first_activity', source: 'Actividad, visitas y actas', state: hasActivity ? 'Confirmado' : 'GAP', evidence: hasActivity ? 'Consta actividad en la ficha.' : 'Registra la primera actuación comercial.' },
    { key: 'negotiated_volume', source: 'Volumen anual negociado', state: hasVolume ? 'Confirmado' : 'GAP', evidence: hasVolume ? `Volumen registrado: ${channel.volume_amount} ${channel.volume_unit}.` : 'Registra el volumen negociado y su unidad.' },
    { key: 'economic_report', source: 'Ficha del canal', state: channel.informe_economico_url ? 'Confirmado' : 'GAP', evidence: channel.informe_economico_url ? 'Consta un informe económico adjunto.' : 'Adjunta el informe económico requerido.' },
    { key: 'validated_business_case', source: 'Documentos comerciales', state: businessCase.data?.length ? 'Hipótesis' : 'GAP', evidence: businessCase.data?.length ? 'Hay un Business Case adjunto. Registra quién lo validó y dónde consta.' : 'Adjunta el Business Case y acredita su validación.' },
    { key: 'bilateral_contact', source: 'Actividad y actas', label: 'Contacto bilateral efectivo', state: hasMeeting ? 'Confirmado' : 'GAP', evidence: hasMeeting ? 'Reunión realizada o acta registrada.' : 'Confirma que hubo conversación o respuesta.' },
    { key: 'first_meeting', source: 'Actividad y actas', label: 'Primera reunión realizada', state: hasMeeting ? 'Confirmado' : 'GAP', evidence: hasMeeting ? 'Actividad realizada o acta en la ficha.' : 'Registra la reunión cuando se celebre.' },
    ...(pull ? [{ key: 'pull_teams_first', source: 'Historial de reuniones y visitas', label: 'Primera reunión por Teams (Pull)', state: teamsFirst ? 'Confirmado' : 'GAP', evidence: teamsFirst ? 'Reunión de Teams confirmada en el historial.' : 'Comprueba la modalidad y el orden de las reuniones.' }] : []),
    { key: 'local_kam', label: 'Consulta al KAM de zona', state: 'GAP', evidence: 'Identifica al KAM y deja constancia de la consulta. La respuesta puede quedar pendiente.' },
    { key: 'mutual_fit', label: 'Encaje e interés por ambas partes', state: 'GAP', evidence: 'Contrasta el modelo y el interés con lo recogido en el acta o la conversación.' },
    {
      key: 'supported_potential', source: 'Ficha del canal', label: 'Potencial sustentado',
      state: Number(channel.volume_amount) > 0 && channel.volume_unit ? 'Hipótesis' : 'GAP',
      evidence: Number(channel.volume_amount) > 0 && channel.volume_unit
        ? 'Hay volumen registrado. Contrasta los supuestos y la fuente.'
        : 'Identifica una cifra o rango, su unidad y la base de cálculo.',
    },
    { key: 'office_visit', source: 'Historial de visitas', label: 'Visita presencial en oficinas', state: firstVisit ? 'Hipótesis' : 'GAP', evidence: firstVisit ? 'Hay una visita registrada. Confirma que se celebró en las oficinas.' : 'Pendiente para cerrar Negociación.' },
  ];
}
