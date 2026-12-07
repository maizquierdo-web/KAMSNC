import { leadOriginGroups } from './leadSources.mjs';

export async function loadHunterPilot(client, channel) {
  const [interactions, minutes, visits] = await Promise.all([
    client.from('channel_interactions').select('created_at, planned_date, is_completed, interaction_type, notes')
      .eq('channel_id', channel.id).in('interaction_type', ['meeting', 'visit'])
      .or('is_completed.eq.true,and(is_completed.is.null,planned_date.is.null)')
      .order('created_at').limit(100),
    client.from('channel_meetings').select('meeting_date').eq('channel_id', channel.id)
      .order('meeting_date').limit(1),
    client.from('visits').select('checkin_at').eq('channel_id', channel.id)
      .not('checkin_at', 'is', null).order('checkin_at').limit(1),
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

  return [
    { label: 'Contacto bilateral efectivo', state: hasMeeting ? 'Confirmado' : 'GAP', evidence: hasMeeting ? 'Reunión realizada o acta registrada.' : 'Confirma que hubo conversación o respuesta.' },
    { label: 'Primera reunión realizada', state: hasMeeting ? 'Confirmado' : 'GAP', evidence: hasMeeting ? 'Actividad realizada o acta en la ficha.' : 'Registra la reunión cuando se celebre.' },
    ...(pull ? [{ label: 'Primera reunión por Teams (Pull)', state: teamsFirst ? 'Confirmado' : 'GAP', evidence: teamsFirst ? 'Reunión de Teams confirmada en el historial.' : 'Comprueba la modalidad y el orden de las reuniones.' }] : []),
    { label: 'Consulta al KAM de zona', state: 'GAP', evidence: 'Identifica al KAM y recoge el resultado de la consulta si todavía no consta.' },
    { label: 'Encaje e interés por ambas partes', state: 'GAP', evidence: 'Contrasta el modelo y el interés con lo recogido en el acta o la conversación.' },
    {
      label: 'Potencial sustentado',
      state: Number(channel.volume_amount) > 0 && channel.volume_unit ? 'Hipótesis' : 'GAP',
      evidence: Number(channel.volume_amount) > 0 && channel.volume_unit
        ? 'Hay volumen registrado. Contrasta los supuestos y la fuente.'
        : 'Identifica una cifra o rango, su unidad y la base de cálculo.',
    },
    { label: 'Visita presencial en oficinas', state: firstVisit ? 'Hipótesis' : 'GAP', evidence: firstVisit ? 'Hay una visita registrada. Confirma que se celebró en las oficinas.' : 'Pendiente para cerrar Negociación.' },
  ];
}
