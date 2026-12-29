import DiscardFields from '../components/DiscardFields';
import { pipelineRequirementsMessage } from '../lib/pipelineRequirements.mjs';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuthContext } from '../components/AuthProvider';
import { PipelineCaesNetworks, StageChannelPicker } from '../components/PipelineCaesNetworks';
import AnerrFollowup from '../components/AnerrFollowup';
import { useAnerrAccess } from '../lib/anerr';
import { useChannelTypes } from '../hooks/useChannelTypes';
import { leadOriginGroups, normalizeLeadSources } from '../lib/leadSources.mjs';
import { formatVolume, getVolumeConfig, VOLUME_UNITS } from '../components/VolumeEditor';
import {
  PIPELINE_CONFIG, discardValidation, STATUS_CONFIG, STATUS_LIST as CRM_STATUS_LIST, STATUS_TO_DEFAULT_STAGE, LEAD_SOURCE_OPTIONS,
} from '../lib/crmConstants';
import {
  Loader2, ChevronRight, ChevronDown, X, Check, Filter,
  Calendar, Users, TrendingUp, Clock, Building2
} from 'lucide-react';

const STATUS_LIST = CRM_STATUS_LIST.map(status => (
  status.key === 'pendiente_contacto' ? { ...status, label: 'Investigación' } : status
));

function daysSince(dateStr) {
  if (!dateStr) return null;
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
}

function getDateRange(period) {
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  let start = new Date();
  start.setHours(0, 0, 0, 0);

  if (period === 'week') {
    const day = start.getDay() || 7;
    start.setDate(start.getDate() - day + 1);
  } else if (period === 'month') {
    start.setDate(1);
  } else if (period === 'quarter') {
    const q = Math.floor(start.getMonth() / 3) * 3;
    start.setMonth(q, 1);
  }
  return { start, end: now };
}

function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

// ============ GET CHANNEL LAST ACTIVITY ============
async function getChannelLastActivity(channelId) {
  try {
    const results = await Promise.allSettled([
      supabase.from('visits').select('checkin_at').eq('channel_id', channelId).order('checkin_at', { ascending: false }).limit(1),
      supabase.from('channel_interactions').select('created_at').eq('channel_id', channelId).order('created_at', { ascending: false }).limit(1),
      supabase.from('channel_meetings').select('created_at').eq('channel_id', channelId).order('created_at', { ascending: false }).limit(1),
      supabase.from('channel_notes').select('created_at').eq('channel_id', channelId).order('created_at', { ascending: false }).limit(1),
    ]);

    const dates = [];
    if (results[0].status === 'fulfilled' && results[0].value.data?.length > 0) {
      dates.push(new Date(results[0].value.data[0].checkin_at));
    }
    if (results[1].status === 'fulfilled' && results[1].value.data?.length > 0) {
      dates.push(new Date(results[1].value.data[0].created_at));
    }
    if (results[2].status === 'fulfilled' && results[2].value.data?.length > 0) {
      dates.push(new Date(results[2].value.data[0].created_at));
    }
    if (results[3].status === 'fulfilled' && results[3].value.data?.length > 0) {
      dates.push(new Date(results[3].value.data[0].created_at));
    }

    return dates.length > 0 ? new Date(Math.max(...dates.map(d => d.getTime()))).toISOString() : null;
  } catch (err) {
    console.error('Error getting channel last activity:', err);
    return null;
  }
}

// ============ CHANNEL CARD ============
function LeadOriginBadge({ sources }) {
  const values = normalizeLeadSources(sources);
  const selected = LEAD_SOURCE_OPTIONS.filter(option => values.includes(option.value));
  const groups = leadOriginGroups(sources);
  const title = selected.length ? selected.map(option => option.label).join(', ') : 'El canal no tiene un origen de lead informado';
  return (
    <div className="mb-1 mt-1 flex flex-wrap gap-1" title={title} aria-label={`Origen del lead: ${groups.length ? groups.join(' y ').toUpperCase() : 'sin definir'}`}>
      {groups.length ? groups.map(group => (
        <span key={group} className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${group === 'push' ? 'bg-blue-50 text-blue-700' : 'bg-teal-50 text-teal-700'}`}>
          {group.toUpperCase()}
        </span>
      )) : <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">Origen sin definir</span>}
    </div>
  );
}

function ChannelCard({ channel, onDragStart, stage, onClick, typeMap, showKam, dateType, classifications }) {
  const daysInStage = daysSince(channel.pipeline_stage_changed_at || channel.updated_at);
  const lastVisitDays = channel.last_visit_at ? daysSince(channel.last_visit_at) : null;
  const isActive = channel.status === 'activo' || stage.key === 'active';
  const unworked = channel.status === 'pendiente_contacto' && channel.has_activity === false;
  const isDragging = useRef(false);
  const classLabel = (classifications || []).map(c => c.canal_corto).join(', ');

  return (
    <div draggable
      onDragStart={(e) => { isDragging.current = true; e.dataTransfer.setData('text/plain', channel.id); e.dataTransfer.effectAllowed = 'move'; onDragStart(channel.id); }}
      onDragEnd={() => { isDragging.current = false; }}
      onClick={() => { if (!isDragging.current) onClick(channel.id); }}
      className={`border rounded-xl p-2.5 cursor-pointer active:cursor-grabbing hover:shadow-md transition-all group ${unworked ? 'bg-amber-50' : 'bg-white'}`}
      style={{ borderColor: unworked ? '#e5b755' : isActive ? '#d7dde7' : stage.border }}>
      <div className="flex items-start justify-between gap-1.5 mb-1">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold truncate group-hover:text-[#E87A1E] transition-colors">{channel.name}</div>
          <div className="text-[9px] text-[#5a6078] truncate">{classLabel || 'Sin clasificación'}</div>
          {unworked && <span className="text-[10px] font-semibold text-amber-800">Sin actividad</span>}
        </div>
        <ChevronRight size={11} className="text-[#c5cbd6] group-hover:text-[#E87A1E] transition-colors flex-shrink-0 mt-0.5" />
      </div>

      {channel.anerr_link && <span className="mr-1 text-[10px] font-bold text-brand-600">{channel.anerr_link}</span>}
      <LeadOriginBadge sources={channel.lead_source} />

      {showKam && channel.profiles?.full_name && (
        <div className="text-[10px] text-[#E87A1E] font-medium mb-1">{channel.profiles.full_name}</div>
      )}

      <div className="text-[9px] text-[#8b90a0] mb-1">
        {dateType === 'creation'
          ? `Creado: ${formatShortDate(channel.created_at)}`
          : `Actividad: ${formatShortDate(channel.last_activity_at || channel.pipeline_stage_changed_at || channel.updated_at)}`}
      </div>

      {channel.volume_amount != null && channel.volume_unit && (
        <div className="mb-1">
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded"
            style={{ background: getVolumeConfig(channel.volume_unit).bg, color: getVolumeConfig(channel.volume_unit).color }}>
            {formatVolume(channel.volume_amount, channel.volume_unit)} {getVolumeConfig(channel.volume_unit).unit}
          </span>
        </div>
      )}

      {(channel.potencial_caes || channel.potencial_energia) && (
        <div className="flex gap-1 mb-1">
          {channel.potencial_caes && (
            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-400">
              CAES: {channel.potencial_caes}
            </span>
          )}
          {channel.potencial_energia && (
            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-navy-500/10 text-navy-400">
              E: {channel.potencial_energia}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {daysInStage !== null && (
            <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
              isActive ? 'bg-[#eef1f5] text-[#5a6078]' :
              daysInStage > 14 ? 'bg-red-500/20 text-red-400' :
              daysInStage > 7  ? 'bg-amber-500/20 text-amber-400' :
              'bg-[#dde1e8] text-[#5a6078]'
            }`}>{isActive ? `Activo · ${daysInStage} ${daysInStage === 1 ? 'día' : 'días'}` : `${daysInStage}d en fase`}</span>
          )}
        </div>
        {lastVisitDays !== null && (
          <span className={`text-[9px] font-semibold ${
            lastVisitDays > 10 ? 'text-red-400' : lastVisitDays > 5 ? 'text-amber-400' : 'text-[#8b90a0]'
          }`}>Visita: {lastVisitDays}d</span>
        )}
      </div>
    </div>
  );
}

// ============ PIPELINE COLUMN ============
function PipelineColumn({ stage, channels, selectedIds, onSelect, onDrop, onDragStart, dragOver, setDragOver, onChannelClick, typeMap, showKam, dateType, classificationsByChannel }) {
  const isOver = dragOver === stage.key;
  const visible = selectedIds.length ? channels.filter(channel => selectedIds.includes(channel.id)) : channels;

  const volTotals = {};
  channels.forEach(ch => {
    if (ch.volume_amount != null && ch.volume_unit) {
      if (!volTotals[ch.volume_unit]) volTotals[ch.volume_unit] = 0;
      volTotals[ch.volume_unit] += parseFloat(ch.volume_amount);
    }
  });
  const hasVolumes = Object.keys(volTotals).length > 0;

  return (
    <div className="flex flex-col min-w-[110px] flex-1"
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOver(stage.key); }}
      onDragLeave={() => setDragOver(null)}
      onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); onDrop(id, stage.key); setDragOver(null); }}>
      <div className="flex items-center gap-2 mb-1 px-1 min-w-0">
        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: stage.color }} />
        <span className="text-[11px] font-bold uppercase tracking-wide whitespace-nowrap" style={{ color: stage.color }}>{stage.label}</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#dde1e8] text-[#5a6078] flex-shrink-0">{channels.length}</span>
      </div>
      <StageChannelPicker stage={stage} channels={channels} selectedIds={selectedIds} onSelect={onSelect} />
      {hasVolumes && (
        <div className="flex flex-wrap gap-1 px-1 mb-2">
          {Object.entries(volTotals).map(([unitKey, total]) => {
            const cfg = getVolumeConfig(unitKey);
            return (
              <span key={unitKey} className="text-[8px] font-bold px-1.5 py-0.5 rounded-full"
                style={{ background: cfg.bg, color: cfg.color }}>
                {formatVolume(total, unitKey)} {cfg.unit}
              </span>
            );
          })}
        </div>
      )}
      <div className={`flex-1 space-y-2 p-1.5 rounded-xl min-h-[120px] transition-colors ${isOver ? 'bg-[#1a1a2e] ring-1' : 'bg-transparent'}`}
        style={isOver ? { ringColor: stage.color } : {}}>
        {visible.map(ch => (
          <ChannelCard key={ch.id} channel={ch} stage={stage} onDragStart={onDragStart}
            onClick={onChannelClick} typeMap={typeMap} showKam={showKam} dateType={dateType}
            classifications={classificationsByChannel?.[ch.id]} />
        ))}
        {visible.length === 0 && !isOver && (
          <div className="flex items-center justify-center h-20 border border-dashed border-[#dde1e8] rounded-xl">
            <span className="text-[10px] text-[#c5cbd6]">Sin canales</span>
          </div>
        )}
        {isOver && (
          <div className="flex items-center justify-center h-14 border-2 border-dashed rounded-xl" style={{ borderColor: stage.color, backgroundColor: stage.bg }}>
            <span className="text-xs font-semibold" style={{ color: stage.color }}>Soltar aquí</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ============ MOBILE VIEW ============
function PipelineMobile({ channelsByStage, selections, onSelect, onMove, loading, onChannelClick, showKam, dateType }) {
  const [expandedStage, setExpandedStage] = useState(null);
  const [movingChannel, setMovingChannel] = useState(null);

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-[#E87A1E]" /></div>;

  return (
    <div className="space-y-2">
      {STATUS_LIST.map(stage => {
        const channels = channelsByStage[stage.key] || [];
        const isExpanded = expandedStage === stage.key;
        const selectedIds = selections[stage.key] ?? [];
        const visible = selectedIds.length ? channels.filter(channel => selectedIds.includes(channel.id)) : channels;
        return (
          <div key={stage.key}>
            <button onClick={() => setExpandedStage(isExpanded ? null : stage.key)}
              className="w-full flex items-center gap-3 p-3 rounded-xl transition-colors"
              style={{ backgroundColor: isExpanded ? stage.bg : 'transparent', border: `1px solid ${isExpanded ? stage.border : '#dde1e8'}` }}>
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: stage.color }} />
              <span className="text-sm font-bold flex-1 text-left" style={{ color: isExpanded ? stage.color : '#1a1a2e' }}>{stage.label}</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: stage.bg, color: stage.color }}>{channels.length}</span>
              <ChevronRight size={14} style={{ color: '#8b90a0', transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }} />
            </button>
            <StageChannelPicker stage={stage} channels={channels} selectedIds={selectedIds}
              onSelect={(key, ids) => { onSelect(key, ids); setExpandedStage(key); }} />
            {isExpanded && (
              <div className="mt-1 ml-5 space-y-1.5 pb-2">
                {visible.length === 0 && <div className="text-xs text-[#8b90a0] py-3 text-center">Sin canales para esta selección</div>}
                {visible.map(ch => (
                  <div key={ch.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-[#ffffff] border" style={{ borderColor: stage.border }}>
                    <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onChannelClick(ch.id)}>
                      <div className="text-sm font-semibold truncate hover:text-[#E87A1E] transition-colors">{ch.name}</div>
                      {ch.anerr_link && <span className="mr-1 text-[10px] font-bold text-brand-600">{ch.anerr_link}</span>}
                      <LeadOriginBadge sources={ch.lead_source} />
                      <div className="text-[10px] text-[#8b90a0]">
                        {showKam && ch.profiles?.full_name ? `${ch.profiles.full_name} · ` : ''}
                        {dateType === 'creation' ? `Creado: ${formatShortDate(ch.created_at)}` : `Actividad: ${formatShortDate(ch.last_activity_at || ch.pipeline_stage_changed_at || ch.updated_at)}`}
                      </div>
                      {ch.volume_amount != null && ch.volume_unit && (
                        <span className="inline-block mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded"
                          style={{ background: getVolumeConfig(ch.volume_unit).bg, color: getVolumeConfig(ch.volume_unit).color }}>
                          {formatVolume(ch.volume_amount, ch.volume_unit)} {getVolumeConfig(ch.volume_unit).unit}
                        </span>
                      )}
                    </div>
                    {movingChannel === ch.id ? (
                      <div className="flex gap-1 flex-wrap justify-end max-w-[180px]">
                        {STATUS_LIST.filter(s => s.key !== stage.key).map(s => (
                          <button key={s.key} onClick={() => { onMove(ch.id, s.key); setMovingChannel(null); }}
                            className="text-[9px] font-semibold px-2 py-1 rounded-md" style={{ backgroundColor: s.bg, color: s.color, border: `1px solid ${s.border}` }}>{s.label}</button>
                        ))}
                        <button onClick={() => setMovingChannel(null)} className="text-[9px] px-1.5 py-1 text-[#8b90a0]"><X size={12} /></button>
                      </div>
                    ) : (
                      <button onClick={() => setMovingChannel(ch.id)}
                        className="text-[10px] font-semibold px-2 py-1 rounded-md bg-[#dde1e8] text-[#5a6078]">Mover →</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ============ KAM SELECTOR ============
function KamSelector({ kams, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClick(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const current = selected === 'all' ? { name: 'Todo el equipo', zone: '' } : kams.find(k => k.id === selected) || {};

  return (
    <div ref={ref} className="relative mb-3">
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-[#f7f8fa] border border-[#dde1e8] rounded-xl hover:border-[#c5cbd6] transition-colors">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold text-white"
            style={{ background: selected === 'all' ? '#003E6B' : '#E87A1E' }}>
            {selected === 'all' ? '👥' : current.name?.charAt(0) || '?'}
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold text-[#1a1a2e]">{current.name || current.full_name}</div>
            <div className="text-[10px] text-[#8b90a0]">
              {selected === 'all' ? `${kams.length} KAMs` : `Zona ${current.zone || '-'}`}
            </div>
          </div>
        </div>
        <ChevronDown size={14} className="text-[#8b90a0]" />
      </button>

      {open && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#dde1e8] rounded-xl shadow-lg z-20 overflow-hidden max-h-64 overflow-y-auto">
          <button onClick={() => { onChange('all'); setOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-[#f7f8fa] border-b border-[#eef0f4]">
            <div className="w-7 h-7 rounded-lg bg-[#003E6B] flex items-center justify-center text-[10px] font-bold text-white">👥</div>
            <div className="flex-1 text-left">
              <div className="text-xs font-semibold text-[#1a1a2e]">Todo el equipo</div>
              <div className="text-[9px] text-[#8b90a0]">{kams.length} KAMs</div>
            </div>
            {selected === 'all' && <span className="text-[#E87A1E] font-bold text-xs">✓</span>}
          </button>
          {kams.map(kam => (
            <button key={kam.id} onClick={() => { onChange(kam.id); setOpen(false); }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-[#f7f8fa] border-b border-[#eef0f4] last:border-0">
              <div className="w-7 h-7 rounded-lg bg-[#E87A1E] flex items-center justify-center text-[10px] font-bold text-white">
                {kam.full_name?.charAt(0) || '?'}
              </div>
              <div className="flex-1 text-left">
                <div className="text-xs font-semibold text-[#1a1a2e]">{kam.full_name}</div>
                <div className="text-[9px] text-[#8b90a0]">Zona {kam.zone || '-'}</div>
              </div>
              {selected === kam.id && <span className="text-[#E87A1E] font-bold text-xs">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ============ MAIN PAGE ============
export default function PipelinePage() {
  const { user, profile, isManager } = useAuthContext();
  const canUseAnerr = useAnerrAccess(user?.id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [networksOpen, setNetworksOpen] = useState(() => searchParams.get('view') === 'redes-caes');
  const [stageSelections, setStageSelections] = useState({});
  const [anerrOpen, setAnerrOpen] = useState(() => searchParams.get('anerr') === '1');
  const [anerrView, setAnerrView] = useState(() => searchParams.get('view') === 'seguimiento' ? 'seguimiento' : 'pipeline');
  const [anerrLink, setAnerrLink] = useState('');
  const anerrActive = canUseAnerr && anerrOpen && !networksOpen;
  const { typeMap } = useChannelTypes();
  const [channels, setChannels] = useState([]);
  const [activityChannelIds, setActivityChannelIds] = useState(new Set());
  const [classificationsByChannel, setClassificationsByChannel] = useState({});
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [pendingReject, setPendingReject] = useState(null);
  const [pendingTransition, setPendingTransition] = useState(null);
  const scrollRef = useRef(null);
  const [loadingActivities, setLoadingActivities] = useState(false);

  const [period, setPeriod] = useState(() => searchParams.get('period') || 'all');
  const [dateType, setDateType] = useState(() => searchParams.get('dateType') || 'creation');
  const [selectedKam, setSelectedKam] = useState(() => searchParams.get('kam') || 'all');
  const [leadOrigin, setLeadOrigin] = useState(() => ['push', 'pull'].includes(searchParams.get('origin')) ? searchParams.get('origin') : 'all');
  const [customFrom, setCustomFrom] = useState(() => searchParams.get('from') || '');
  const [customTo, setCustomTo] = useState(() => searchParams.get('to') || '');

  const [teamKams, setTeamKams] = useState([]);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 640);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (networksOpen) params.set('view', 'redes-caes');
    else if (anerrOpen) {
      params.set('anerr', '1');
      if (anerrView === 'seguimiento') params.set('view', anerrView);
    }
    if (selectedKam !== 'all') params.set('kam', selectedKam);
    if (leadOrigin !== 'all') params.set('origin', leadOrigin);
    if (period !== 'all') params.set('period', period);
    if (dateType !== 'creation') params.set('dateType', dateType);
    if (period === 'custom' && customFrom) params.set('from', customFrom);
    if (period === 'custom' && customTo) params.set('to', customTo);
    setSearchParams(params, { replace: true });
  }, [selectedKam, leadOrigin, period, dateType, customFrom, customTo, anerrOpen, anerrView, networksOpen, setSearchParams]);

  useEffect(() => { if (user) { loadChannels(); if (isManager) loadTeamKams(); } }, [user]);
  useEffect(() => {
  if (!user || period === 'all' || dateType !== 'activity_change') {
    setActivityChannelIds(new Set());
    return;
  }

  let cancelled = false;

  async function loadActivityIds() {
    const range = getPeriodRange(period);
    if (!range) {
      setActivityChannelIds(new Set());
      return;
    }

    const startIso = range.start.toISOString();
    const endIso = range.end.toISOString();
    const startDate = range.start.toISOString().slice(0, 10);
    const endDate = range.end.toISOString().slice(0, 10);

    const kamFilter = selectedKam !== 'all' ? selectedKam : (!isManager ? user.id : null);

    const [interactionsRes, plannedVisitsRes, visitsRes, pipelineHistoryRes] = await Promise.all([
      (() => {
        let q = supabase.from('channel_interactions')
          .select('channel_id, user_id, planned_date, created_at')
          .or(`and(planned_date.gte.${startDate},planned_date.lte.${endDate}),and(created_at.gte.${startIso},created_at.lte.${endIso})`);
        if (kamFilter) q = q.eq('user_id', kamFilter);
        return q;
      })(),
      (() => {
        let q = supabase.from('planned_visits')
          .select('channel_id, kam_id, planned_date')
          .gte('planned_date', startDate).lte('planned_date', endDate);
        if (kamFilter) q = q.eq('kam_id', kamFilter);
        return q;
      })(),
      (() => {
        let q = supabase.from('visits')
          .select('channel_id, kam_id, checkin_at')
          .gte('checkin_at', startIso).lte('checkin_at', endIso);
        if (kamFilter) q = q.eq('kam_id', kamFilter);
        return q;
      })(),
      (() => {
        let q = supabase.from('channel_pipeline_history')
          .select('channel_id, changed_by, created_at')
          .gte('created_at', startIso).lte('created_at', endIso);
        if (kamFilter) q = q.eq('changed_by', kamFilter);
        return q;
      })(),
    ]);

    const ids = new Set();
    (interactionsRes.data || []).forEach(r => r.channel_id && ids.add(r.channel_id));
    (plannedVisitsRes.data || []).forEach(r => r.channel_id && ids.add(r.channel_id));
    (visitsRes.data || []).forEach(r => r.channel_id && ids.add(r.channel_id));
    (pipelineHistoryRes.data || []).forEach(r => r.channel_id && ids.add(r.channel_id));

    if (!cancelled) setActivityChannelIds(ids);
  }

  loadActivityIds().catch(console.error);
  return () => { cancelled = true; };
}, [user, period, dateType, customFrom, customTo, selectedKam, isManager]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), toast.duration || 2500); return () => clearTimeout(t); } }, [toast]);

  useEffect(() => {
   if (dateType === 'activity_change' && period !== 'all' && !loadingActivities) {
      enrichChannelsWithActivity();
    }
  }, [dateType, period]);

  async function enrichChannelsWithActivity() {
    setLoadingActivities(true);
    try {
      const enriched = await Promise.all(
        channels.map(async (ch) => {
          const lastActivity = await getChannelLastActivity(ch.id);
          return { ...ch, last_activity_at: lastActivity };
        })
      );
      setChannels(enriched);
    } catch (err) {
      console.error('Error enriching channels with activity:', err);
    } finally {
      setLoadingActivities(false);
    }
  }

  async function loadTeamKams() {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, zone, role')
        .or('role.eq.kam,full_name.ilike.Claudia,full_name.ilike.Claudia *')
        .eq('is_active', true)
        .order('full_name');
      setTeamKams(data || []);
    } catch (err) { console.error(err); }
  }

  async function loadChannels() {
    setLoading(true);
    try {
      let query = supabase
        .from('channels')
        .select(`*, visits(checkin_at), profiles!channels_assigned_to_fkey(full_name, zone),
          hunter_interactions:channel_interactions(id), hunter_minutes:channel_meetings(id),
          hunter_planned:planned_visits(id), hunter_notes:channel_notes(id)`)
        .limit(1, { referencedTable: 'hunter_interactions' })
        .limit(1, { referencedTable: 'hunter_minutes' })
        .limit(1, { referencedTable: 'hunter_planned' })
        .limit(1, { referencedTable: 'hunter_notes' })
        .order('updated_at', { ascending: false });

      if (!isManager) query = query.eq('assigned_to', user.id);

      const { data, error } = await query;
      if (error) throw error;

      const enriched = (data || []).map(ch => ({
        ...ch,
        last_visit_at: ch.visits?.length > 0
          ? ch.visits.sort((a, b) => new Date(b.checkin_at) - new Date(a.checkin_at))[0].checkin_at
          : null,
        has_activity: [ch.visits, ch.hunter_interactions, ch.hunter_minutes, ch.hunter_planned, ch.hunter_notes]
          .some(rows => rows?.length > 0),
        visits: undefined,
        hunter_interactions: undefined,
        hunter_minutes: undefined,
        hunter_planned: undefined,
        hunter_notes: undefined,
      }));

      setChannels(enriched);

      const ids = enriched.map(ch => ch.id);
      if (ids.length > 0) {
        const { data: cls } = await supabase
          .from('channel_classifications')
          .select('channel_id, channel_classification(canal)')
          .in('channel_id', ids);
        const grouped = {};
        (cls || []).forEach(c => {
          if (!c.channel_classification) return;
          if (!grouped[c.channel_id]) grouped[c.channel_id] = [];
          if (!grouped[c.channel_id].some(g => g.canal_corto === c.channel_classification.canal)) {
            grouped[c.channel_id].push({ canal_corto: c.channel_classification.canal });
          }
        });
        setClassificationsByChannel(grouped);
      } else {
        setClassificationsByChannel({});
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }
  function getPeriodRange(periodKey) {
  if (periodKey === 'custom') {
    if (!customFrom || !customTo) return null;
    return { start: new Date(customFrom), end: new Date(customTo + 'T23:59:59') };
  }
  return getDateRange(periodKey);
}

  function isCaesChannel(channel) {
    return (classificationsByChannel[channel.id] || []).some(classification =>
      classification.canal_corto?.trim().toLowerCase().includes('cae')
    ) || channel.channel_type?.trim().toLowerCase().includes('cae') || Boolean(channel.potencial_caes);
  }

  async function moveChannel(channelId, newStatusKey, rejectionReason, transitionData) {
    const oldChannels = [...channels];
    const channel = channels.find(c => c.id === channelId);
    if (!channel || channel.status === newStatusKey) return;

    const requirements = pipelineRequirementsMessage(channel, newStatusKey);
    if (requirements) {
      setDraggingId(null);
      setToast({ message: requirements, color: '#ef4444', duration: 8500 });
      return;
    }

    const isCaes = isCaesChannel(channel);
    if (newStatusKey === 'en_proceso_alta' && !transitionData) {
      setPendingTransition({ channelId, statusKey: newStatusKey, kind: 'onboarding', isCaes });
      return;
    }
    if (newStatusKey === 'activo' && isCaes && !transitionData) {
      setPendingTransition({ channelId, statusKey: newStatusKey, kind: 'active', isCaes: true });
      return;
    }

    if ((newStatusKey === 'rechazado' || newStatusKey === 'cierre_sin_acuerdo') && !rejectionReason) {
      setPendingReject({ channelId, statusKey: newStatusKey });
      return;
    }

    const oldStatusKey = channel.status;
    const oldStatusObj = STATUS_LIST.find(s => s.key === oldStatusKey);
    const newStatusObj = STATUS_LIST.find(s => s.key === newStatusKey);
    const now = new Date().toISOString();
    const newPipelineStage = STATUS_TO_DEFAULT_STAGE[newStatusKey] || channel.pipeline_stage;
    const oldStageKey = channel.pipeline_stage;

    setChannels(prev => prev.map(c =>
      c.id === channelId
        ? { ...c, ...transitionData, pipeline_stage: newPipelineStage, status: newStatusKey, pipeline_stage_changed_at: now, updated_at: now, ...(rejectionReason || { rejection_reason: null, rejection_subreason: null, rejection_observations: null }) }
        : c
    ));

    try {
      const updateData = { pipeline_stage: newPipelineStage, status: newStatusKey, pipeline_stage_changed_at: now };
      if (transitionData) Object.assign(updateData, transitionData);
      Object.assign(updateData, rejectionReason || {
        rejection_reason: null, rejection_subreason: null, rejection_observations: null,
      });

      const { error } = await supabase.from('channels').update(updateData).eq('id', channelId);
      if (error) throw error;

      await supabase.from('channel_pipeline_history').insert({
        channel_id: channelId, from_stage: oldStageKey, to_stage: newPipelineStage, changed_by: user.id,
      });

      setToast({ message: `${channel.name}: ${oldStatusObj?.label} → ${newStatusObj?.label}`, color: newStatusObj?.color });
    } catch (err) {
      setChannels(oldChannels);
      setToast({ message: err?.message?.startsWith('Para cambiar de fase, debes ') ? err.message : 'Error al mover canal', color: '#ef4444', duration: 8500 });
    }
    setDraggingId(null);
  }

  function handleChannelClick(channelId) {
    const pipelineParams = new URLSearchParams();
    if (networksOpen) pipelineParams.set('view', 'redes-caes');
    else if (anerrActive) {
      pipelineParams.set('anerr', '1');
      if (anerrView === 'seguimiento') pipelineParams.set('view', anerrView);
    }
    if (selectedKam !== 'all') pipelineParams.set('kam', selectedKam);
    if (leadOrigin !== 'all') pipelineParams.set('origin', leadOrigin);
    if (period !== 'all') pipelineParams.set('period', period);
    if (dateType !== 'creation') pipelineParams.set('dateType', dateType);
    if (period === 'custom' && customFrom) pipelineParams.set('from', customFrom);
    if (period === 'custom' && customTo) pipelineParams.set('to', customTo);
    const query = pipelineParams.toString();
    const returnTo = query ? `/pipeline?${query}` : '/pipeline';
    navigate(`/channels?detail=${channelId}&returnTo=${encodeURIComponent(returnTo)}`);
  }

  const filteredChannels = channels.filter(ch => {
    if (anerrActive && (!ch.anerr_link || (anerrLink && ch.anerr_link !== anerrLink))) return false;
    if (selectedKam !== 'all' && ch.assigned_to !== selectedKam) return false;
    if (!anerrActive && leadOrigin !== 'all' && !leadOriginGroups(ch.lead_source).includes(leadOrigin)) return false;
    if (period === 'all') return true;
    if (dateType === 'activity_change') {
  return activityChannelIds.has(ch.id);
}

    let range;
    if (period === 'custom') {
      if (!customFrom || !customTo) return true;
      range = { start: new Date(customFrom), end: new Date(customTo + 'T23:59:59') };
    } else {
      range = getDateRange(period);
    }

    const dateField = dateType === 'creation' 
      ? ch.created_at 
      : (ch.last_activity_at || ch.pipeline_stage_changed_at || ch.updated_at);
    
    if (!dateField) return false;
    const d = new Date(dateField);
    return d >= range.start && d <= range.end;
  });

  const channelsByStage = {};
  STATUS_LIST.forEach(s => { channelsByStage[s.key] = []; });
  filteredChannels.forEach(ch => {
    const key = ch.status;
    if (channelsByStage[key]) channelsByStage[key].push(ch);
  });

  const inProcess = ['en_desarrollo', 'en_evaluacion', 'en_proceso_alta'];
  const totalInPipeline = filteredChannels.filter(c => inProcess.includes(c.status)).length;
  const newLeads     = filteredChannels.filter(c => c.status === 'pendiente_contacto').length;
  const advanced     = filteredChannels.filter(c => inProcess.includes(c.status)).length;
  const closed       = filteredChannels.filter(c => c.status === 'activo').length;
  const closedNoDeal = filteredChannels.filter(c => ['rechazado', 'cierre_sin_acuerdo'].includes(c.status)).length;

  const teamBreakdown = isManager && selectedKam === 'all' ? teamKams.map(kam => {
    const kamChannels = filteredChannels.filter(c => c.assigned_to === kam.id);
    return {
      ...kam,
      leads:    kamChannels.filter(c => c.status === 'pendiente_contacto').length,
      pipeline: kamChannels.filter(c => inProcess.includes(c.status)).length,
      closed:   kamChannels.filter(c => c.status === 'activo').length,
      total:    kamChannels.length,
    };
  }).filter(k => k.total > 0) : [];

  const showKam = isManager && selectedKam === 'all';

  const periodLabel = (() => {
    if (period === 'all') return 'Todos';
    if (period === 'custom' && customFrom && customTo) return `${customFrom} — ${customTo}`;
    const r = getDateRange(period);
    return `${r.start.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${r.end.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  })();

  function selectStageChannels(stage, ids) {
    setStageSelections(current => ({ ...current, [stage]: ids }));
  }

  function switchPortfolio(view) {
    setNetworksOpen(view === 'networks');
    setAnerrOpen(view === 'anerr');
    setStageSelections({});
  }

  const portfolioNavigation = (
    <nav aria-label="Vistas del pipeline" className="mb-4 inline-flex flex-wrap gap-1 rounded-xl border border-surface-3 bg-surface-1 p-1">
      {[
        ['general', 'General', !anerrActive && !networksOpen],
        ...(canUseAnerr ? [['anerr', 'ANERR', anerrActive]] : []),
        ['networks', 'Redes CAEs', networksOpen],
      ].map(([view, label, active]) => (
        <button key={view} type="button" aria-pressed={active} onClick={() => switchPortfolio(view)}
          className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${active
            ? 'bg-navy-700 text-white shadow-sm' : 'text-navy-700 hover:bg-navy-50'}`}>
          {label}
        </button>
      ))}
    </nav>
  );

  const anerrNavigation = anerrActive && (
    <div className="mb-4 rounded-xl border border-navy-100 bg-navy-50 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-extrabold text-navy-700">Cartera ANERR</h1>
      </div>
      <div className="mt-3 flex w-fit gap-1 rounded-lg border border-navy-100 bg-white p-1" role="group" aria-label="Vista ANERR">
        {[['pipeline', 'Pipeline'], ['seguimiento', 'Seguimiento']].map(([view, label]) => (
          <button key={view} type="button" aria-pressed={anerrView === view} onClick={() => setAnerrView(view)}
            className={`rounded-md px-3 py-1.5 text-xs font-bold ${anerrView === view ? 'bg-navy-700 text-white' : 'text-navy-700 hover:bg-navy-50'}`}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );

  if (networksOpen) return (
    <div>{portfolioNavigation}
      <PipelineCaesNetworks channels={channels} loading={loading} onChannelClick={handleChannelClick} />
    </div>
  );

  if (anerrActive && anerrView === 'seguimiento') return (
    <div>{portfolioNavigation}{anerrNavigation}<AnerrFollowup onChannelClick={handleChannelClick} /></div>
  );

  return (
    <div>
      {portfolioNavigation}
      {anerrNavigation}
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-extrabold tracking-tight">{anerrActive ? 'Pipeline ANERR' : 'Pipeline'}</h1>
          </div>
          <p className="text-xs text-[#5a6078]">
            {filteredChannels.length} canales · {totalInPipeline} en proceso
            {period !== 'all' && ` · ${periodLabel}`}
          </p>
        </div>
        {isManager && (
          <div className="px-2 py-1 bg-navy-50 border border-navy-100 rounded-lg">
            <span className="text-[9px] font-bold text-navy-600 uppercase">{profile?.role === 'director' ? 'Director' : 'Manager'}</span>
          </div>
        )}
      </div>

      {isManager && teamKams.length > 0 && (
        <KamSelector kams={teamKams} selected={selectedKam} onChange={setSelectedKam} />
      )}

      {anerrActive ? (
        <label className="mb-3 flex w-fit items-center gap-2 text-xs font-semibold">
          Etiqueta
          <select value={anerrLink} onChange={event => setAnerrLink(event.target.value)} className="rounded-lg border border-surface-3 bg-white px-3 py-2">
            <option value="">Todas</option>
            <option value="ANERR">ANERR</option>
            <option value="ORIGEN ANERR">ORIGEN ANERR</option>
          </select>
        </label>
      ) : (
      <div className="mb-3 flex items-center gap-2">
        <span className="text-xs font-semibold text-[#5a6078]">Origen</span>
        <div role="group" aria-label="Filtrar por origen del lead" className="inline-flex rounded-lg border border-[#dde1e8] bg-[#f7f8fa] p-1">
          {[{ key: 'all', label: 'TODOS' }, { key: 'push', label: 'PUSH' }, { key: 'pull', label: 'PULL' }].map(option => (
            <button key={option.key} type="button" aria-pressed={leadOrigin === option.key} onClick={() => setLeadOrigin(option.key)}
              className={`rounded-md px-3 py-2 text-xs font-bold transition-colors ${leadOrigin === option.key ? 'bg-white text-[#003E6B] shadow-sm' : 'text-[#5a6078] hover:bg-white/60'}`}>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      )}

      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide mb-3">
        {[
          { key: 'all', label: 'Todos' },
          { key: 'week', label: 'Esta semana' },
          { key: 'month', label: 'Este mes' },
          { key: 'quarter', label: 'Trimestre' },
          { key: 'custom', label: '📅 Personalizado' },
        ].map(p => (
          <button key={p.key} onClick={() => setPeriod(p.key)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors"
            style={{
              background: period === p.key ? 'rgba(232,122,30,0.1)' : '#f7f8fa',
              color: period === p.key ? '#E87A1E' : '#8b90a0',
              border: `1px solid ${period === p.key ? '#E87A1E' : '#dde1e8'}`,
            }}>{p.label}</button>
        ))}
      </div>

      {period !== 'all' && (
        <div className="bg-[#f7f8fa] border border-[#dde1e8] rounded-xl p-2.5 mb-3">
          <div className="flex items-center gap-2">
            {period === 'custom' ? (
              <>
                <div className="flex-1">
                  <div className="text-[8px] font-bold text-[#8b90a0] uppercase mb-0.5">Desde</div>
                  <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)}
                    className="w-full px-2 py-1.5 bg-white border border-[#dde1e8] rounded-lg text-[11px] text-[#1a1a2e]" />
                </div>
                <span className="text-[#c5cbd6] mt-3">→</span>
                <div className="flex-1">
                  <div className="text-[8px] font-bold text-[#8b90a0] uppercase mb-0.5">Hasta</div>
                  <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)}
                    className="w-full px-2 py-1.5 bg-white border border-[#dde1e8] rounded-lg text-[11px] text-[#1a1a2e]" />
                </div>
              </>
            ) : (
              <div className="flex-1 text-xs text-[#5a6078] font-medium">{periodLabel}</div>
            )}
            <div className="flex flex-col gap-1">
              {[{ key: 'creation', label: 'Creación' }, { key: 'activity_change', label: 'Cambios de actividad' }].map(dt => (
                <button key={dt.key} onClick={() => setDateType(dt.key)}
                  className="px-2 py-0.5 rounded text-[9px] font-bold transition-all"
                  style={{
                    background: dateType === dt.key ? 'rgba(232,122,30,0.1)' : 'transparent',
                    color: dateType === dt.key ? '#E87A1E' : '#8b90a0',
                    border: `1px solid ${dateType === dt.key ? '#E87A1E' : '#dde1e8'}`,
                  }}>{dt.label}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {loadingActivities && dateType !== 'creation' && (
        <div className="mb-3 p-2 bg-navy-50 border border-navy-100 rounded-lg flex items-center gap-2">
          <Loader2 size={14} className="animate-spin text-navy-600" />
          <span className="text-xs text-navy-600 font-semibold">Cargando actividad...</span>
        </div>
      )}

      {period !== 'all' && (
        <div className="flex gap-2 mb-3">
          {[
            { val: newLeads,     label: 'Nuevos leads',  color: '#5a6078' },
            { val: advanced,     label: 'En proceso',    color: '#003E6B' },
            { val: closed,       label: 'Activos',       color: '#16a34a' },
            { val: closedNoDeal, label: 'Sin acuerdo',   color: '#ef4444' },
          ].map((k, i) => (
            <div key={i} className="flex-1 bg-white border border-[#dde1e8] rounded-xl p-2.5 text-center">
              <div className="text-lg font-extrabold" style={{ color: k.color }}>{k.val}</div>
              <div className="text-[8px] font-semibold text-[#8b90a0] uppercase tracking-wider mt-0.5">{k.label}</div>
            </div>
          ))}
        </div>
      )}

      {isManager && selectedKam === 'all' && period !== 'all' && teamBreakdown.length > 0 && (
        <div className="bg-[#f7f8fa] border border-[#dde1e8] rounded-xl p-2.5 mb-3">
          <div className="text-[9px] font-bold text-[#8b90a0] uppercase tracking-wider mb-2">Desglose por KAM</div>
          <div className="space-y-1">
            {teamBreakdown.map(kam => (
              <button key={kam.id} onClick={() => setSelectedKam(kam.id)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white transition-colors text-left">
                <div className="w-6 h-6 rounded-md bg-[#FEF3E8] flex items-center justify-center text-[10px] font-bold text-[#E87A1E]">
                  {kam.full_name?.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-semibold text-[#1a1a2e] truncate">{kam.full_name}</div>
                  <div className="text-[9px] text-[#8b90a0]">Zona {kam.zone || '-'}</div>
                </div>
                <div className="flex gap-3 text-center">
                  <div><div className="text-[11px] font-bold text-[#E87A1E]">{kam.leads}</div><div className="text-[7px] text-[#8b90a0]">Leads</div></div>
                  <div><div className="text-[11px] font-bold text-[#003E6B]">{kam.pipeline}</div><div className="text-[7px] text-[#8b90a0]">Pipeline</div></div>
                  <div><div className="text-[11px] font-bold text-[#16a34a]">{kam.closed}</div><div className="text-[7px] text-[#8b90a0]">Activos</div></div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {(() => {
        const volTotals = {};
        filteredChannels.forEach(ch => {
          if (ch.volume_amount != null && ch.volume_unit) {
            if (!volTotals[ch.volume_unit]) volTotals[ch.volume_unit] = 0;
            volTotals[ch.volume_unit] += parseFloat(ch.volume_amount);
          }
        });
        return Object.keys(volTotals).length > 0 ? (
          <div className="bg-[#f7f8fa] border border-[#dde1e8] rounded-xl p-2.5 mb-3">
            <div className="text-[9px] font-bold text-[#8b90a0] uppercase tracking-wider mb-2">Volumen total en pipeline</div>
            <div className="flex gap-2">
              {VOLUME_UNITS.map(u => {
                const total = volTotals[u.key] || 0;
                if (total === 0) return null;
                return (
                  <div key={u.key} className="flex-1 rounded-lg p-2 text-center" style={{ background: u.bg }}>
                    <div className="text-lg font-extrabold" style={{ color: u.color }}>{formatVolume(total, u.key)}</div>
                    <div className="text-[9px] font-semibold" style={{ color: u.color }}>{u.label}</div>
                    <div className="text-[7px] text-[#8b90a0]">{u.unit}</div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null;
      })()}

      <div className="flex mb-3 h-2 rounded-full overflow-hidden bg-[#dde1e8]">
        {STATUS_LIST.map(stage => {
          const count = channelsByStage[stage.key]?.length || 0;
          return (
            <div key={stage.key} style={{ width: `${100 / STATUS_LIST.length}%`, backgroundColor: stage.color }}
              className="transition-all duration-300" title={`${stage.label}: ${count}`} />
          );
        })}
      </div>

      {loading || loadingActivities ? (
        <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-[#E87A1E]" /></div>
      ) : isMobile ? (
        <PipelineMobile channelsByStage={channelsByStage} selections={stageSelections} onSelect={selectStageChannels} onMove={moveChannel} loading={loading}
          onChannelClick={handleChannelClick} typeMap={typeMap} showKam={showKam} dateType={dateType}
          classificationsByChannel={classificationsByChannel} />
      ) : (
        <div ref={scrollRef} className="flex gap-2 overflow-x-auto scrollbar-hide pb-4" style={{ minHeight: 300 }}>
          {STATUS_LIST.map(stage => (
            <PipelineColumn key={stage.key} stage={stage} channels={channelsByStage[stage.key] || []}
              selectedIds={stageSelections[stage.key] ?? []} onSelect={selectStageChannels}
              onDrop={moveChannel} onDragStart={setDraggingId} dragOver={dragOver} setDragOver={setDragOver}
              onChannelClick={handleChannelClick} typeMap={typeMap} showKam={showKam} dateType={dateType}
              classificationsByChannel={classificationsByChannel} />
          ))}
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 left-4 right-4 sm:left-auto sm:right-4 sm:w-80 px-4 py-3 rounded-xl text-center text-sm font-bold shadow-xl z-50"
          style={{ backgroundColor: toast.color || '#6366f1', color: '#fff' }}>{toast.message}</div>
      )}

      {pendingReject && (
        <RejectReasonModal
          channelName={channels.find(c => c.id === pendingReject.channelId)?.name || ''}
          statusKey={pendingReject.statusKey}
          statusLabel={STATUS_LIST.find(s => s.key === pendingReject.statusKey)?.label || ''}
          onConfirm={(reason) => { moveChannel(pendingReject.channelId, pendingReject.statusKey, reason); setPendingReject(null); }}
          onCancel={() => setPendingReject(null)}
        />
      )}
      {pendingTransition && (
        <PipelineTransitionModal
          channel={channels.find(channel => channel.id === pendingTransition.channelId)}
          kind={pendingTransition.kind}
          isCaes={pendingTransition.isCaes}
          onCancel={() => setPendingTransition(null)}
          onConfirm={values => {
            moveChannel(pendingTransition.channelId, pendingTransition.statusKey, null, values);
            setPendingTransition(null);
          }}
        />
      )}
    </div>
  );
}

const ONBOARDING_OPTIONS = [
  ['documentation_requested', 'Documentación solicitada al canal'],
  ['sauc_opening', 'Apertura de SAUC'],
  ['delayed_by_channel', 'Proceso demorado por el canal'],
  ['order_contract_activated', 'Pedido y contrato activados'],
  ['user_created', 'Alta de usuario'],
  ['onboarding_completed', 'Proceso de alta finalizado'],
];
const ROLE_OPTIONS = [['pending', 'Pendiente de definir'], ['promoter', 'Promotor'], ['promoter_ot', 'Promotor + OT'], ['promoter_ot_verifier', 'Promotor + OT + Verificador']];
const CONTRACT_OPTIONS = [['pending', 'Pendiente de definir'], ['model_2_alternative_payer', 'Modelo 2 · Pagador alternativo'], ['model_3_savings_facilitator', 'Modelo 3 · Facilitador de ahorro'], ['aggregator_of_aggregators', 'Agregador de agregadores']];
const TIER_OPTIONS = [['pending', 'Pendiente de definir'], ['tier_a', 'Tramo A'], ['tier_b', 'Tramo B'], ['tier_c', 'Tramo C']];
const OFFICE_OPTIONS = [['sinceo2', 'SINCEO2'], ['e_program', 'E-PROGRAM'], ['unassigned', 'Sin OT asignada']];
const VERIFIER_OPTIONS = [['margube', 'MARGUBE'], ['eqa', 'EQA'], ['oca', 'OCA'], ['unassigned', 'Sin verificador asignado']];
const PLATFORM_OPTIONS = [['mascara', 'Máscara'], ['natureco', 'Natureco'], ['smartfy', 'Smartfy']];

function TransitionField({ label, value, options, onChange, required = true }) {
  return <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}{required ? ' *' : ''}</span>
    <select value={value} onChange={event => onChange(event.target.value)} className="w-full rounded-xl border border-surface-3 bg-white px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none">
      {required && <option value="" disabled>Seleccionar…</option>}
      {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
    </select>
  </label>;
}

function TransitionTextField({ label, value, onChange, required = false }) {
  return <label className="block">
    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}{required ? ' *' : ' · opcional'}</span>
    <input type="text" value={value} onChange={event => onChange(event.target.value)}
      className="w-full rounded-xl border border-surface-3 bg-white px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
      placeholder="Introducir número de pedido" />
  </label>;
}

function PipelineTransitionModal({ channel, kind, isCaes, onConfirm, onCancel }) {
  const [values, setValues] = useState(kind === 'onboarding' ? {
    onboarding_status: channel?.onboarding_status || 'documentation_requested',
    caes_platform: channel?.caes_platform || '',
    caes_role: channel?.caes_role || 'pending',
    caes_contract_model: channel?.caes_contract_model || 'pending',
    caes_remuneration_tier: channel?.caes_remuneration_tier || 'pending',
  } : {
    caes_technical_office: channel?.caes_technical_office || 'unassigned',
    caes_verifier: channel?.caes_verifier || 'unassigned',
    caes_order_number: channel?.caes_order_number || '',
  });
  const [validationError, setValidationError] = useState('');
  const update = (field, value) => setValues(current => ({ ...current, [field]: value }));
  const confirm = () => {
    if (kind === 'onboarding' && isCaes && !values.caes_platform) {
      setValidationError('Selecciona la plataforma antes de iniciar el proceso de alta.');
      return;
    }
    if (kind === 'active' && !values.caes_order_number.trim()) {
      setValidationError('Introduce el número de pedido antes de activar el canal.');
      return;
    }
    const stored = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === 'pending' || value === '' ? null : value]));
    if (kind === 'onboarding') stored.onboarding_status_changed_at = new Date().toISOString();
    onConfirm(stored);
  };

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="w-full max-w-lg rounded-2xl border border-surface-3 bg-white p-5 shadow-2xl">
      <h3 className="text-base font-bold text-text-primary">{kind === 'onboarding' ? 'Iniciar proceso de alta' : 'Activar canal CAEs'}</h3>
      <p className="mb-4 mt-1 text-xs text-text-secondary">Completa la información de <strong>{channel?.name}</strong> antes de confirmar el cambio.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {kind === 'onboarding' ? <>
          <div className={isCaes ? 'sm:col-span-2' : ''}><TransitionField label="Estado del alta" value={values.onboarding_status} options={ONBOARDING_OPTIONS} onChange={value => update('onboarding_status', value)} /></div>
          {isCaes && <>
            <div className="sm:col-span-2"><TransitionField label="Plataforma" value={values.caes_platform} options={PLATFORM_OPTIONS} onChange={value => { update('caes_platform', value); setValidationError(''); }} /></div>
            <TransitionField label="Rol" value={values.caes_role} options={ROLE_OPTIONS} onChange={value => update('caes_role', value)} />
            <TransitionField label="Modelo de contrato" value={values.caes_contract_model} options={CONTRACT_OPTIONS} onChange={value => update('caes_contract_model', value)} />
            <TransitionField label="Tramo retributivo" value={values.caes_remuneration_tier} options={TIER_OPTIONS} onChange={value => update('caes_remuneration_tier', value)} />
          </>}
        </> : <>
          <TransitionField label="Oficina técnica" value={values.caes_technical_office} options={OFFICE_OPTIONS} required={false} onChange={value => update('caes_technical_office', value)} />
          <TransitionField label="Verificador" value={values.caes_verifier} options={VERIFIER_OPTIONS} required={false} onChange={value => update('caes_verifier', value)} />
          <div className="sm:col-span-2"><TransitionTextField label="Número de Pedido" value={values.caes_order_number} required onChange={value => { update('caes_order_number', value); setValidationError(''); }} /></div>
        </>}
      </div>
      {validationError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{validationError}</p>}
      <div className="mt-5 flex gap-2">
        <button onClick={onCancel} className="flex-1 rounded-xl border border-surface-3 py-2.5 text-sm font-semibold text-text-secondary hover:bg-surface-1">Cancelar</button>
        <button onClick={confirm} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600">Confirmar y mover</button>
      </div>
    </div>
  </div>;
}

function RejectReasonModal({ channelName, statusKey, statusLabel, onConfirm, onCancel }) {
  const [discard, setDiscard] = useState({});
  const pending = discardValidation(statusKey, discard);

  function handleConfirm() {
    if (pending) return;
    onConfirm({
      ...discard,
      rejection_subreason: discard.rejection_subreason || null,
      rejection_observations: discard.rejection_observations.trim(),
    });
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-surface-3 rounded-2xl w-full max-w-sm p-5">
        <h3 className="font-bold text-sm text-text-primary mb-1">Motivo de descarte</h3>
        <p className="text-xs text-text-secondary mb-3">
          Vas a mover <strong>{channelName}</strong> a <strong>{statusLabel}</strong>. Indica el motivo:
        </p>
        <DiscardFields status={statusKey} value={discard} onChange={setDiscard} />
        <div className="mt-3 flex gap-2">
          <button onClick={onCancel}
            className="flex-1 py-2.5 border border-surface-3 text-text-secondary text-sm font-semibold rounded-xl hover:bg-surface-1 transition-colors">
            Cancelar
          </button>
          <button onClick={handleConfirm} disabled={Boolean(pending)}
            className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-bold rounded-xl transition-colors">
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
