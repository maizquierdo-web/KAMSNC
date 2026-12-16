/**
 * CRM para KAMs — Constantes compartidas
 *
 * Todas las definiciones de campos, estados, tipos y opciones.
 * Importar desde aquí en vez de definir en cada componente.
 */

// ============ STATUS CONFIG (única fuente de verdad para colores de estados) ============
// Incluye TANTO clases Tailwind (para badges en ChannelsPage, etc.) COMO colores hex
// (para estilos inline en PipelinePage, barras de progreso, etc.).
// Si cambias un color, cámbialo aquí y se reflejará en todo el CRM.
export const STATUS_CONFIG = {
  pendiente_contacto: { label: 'Pendiente contacto', color: '#94a3b8', bg: 'bg-slate-500/20',  text: 'text-slate-400',  border: 'border-slate-500/30',  bg_rgba: 'rgba(148,163,184,0.1)', border_rgba: 'rgba(148,163,184,0.25)' },
  en_desarrollo:      { label: 'Contactado',      color: '#4f7ba7', bg: 'bg-navy-400/20',   text: 'text-navy-400',   border: 'border-navy-400/30',   bg_rgba: 'rgba(79,123,167,0.1)',  border_rgba: 'rgba(79,123,167,0.25)'  },
  en_evaluacion:      { label: 'En negociación',      color: '#003E6B', bg: 'bg-navy-500/20',   text: 'text-navy-500',   border: 'border-navy-500/30',   bg_rgba: 'rgba(0,62,107,0.1)',    border_rgba: 'rgba(0,62,107,0.25)'    },
  en_proceso_alta:    { label: 'En proceso de alta', color: '#003259', bg: 'bg-navy-600/20',   text: 'text-navy-600',   border: 'border-navy-600/30',   bg_rgba: 'rgba(0,50,89,0.1)',     border_rgba: 'rgba(0,50,89,0.25)'     },
  activo:             { label: 'Activo',             color: '#22c55e', bg: 'bg-green-500/20',  text: 'text-green-500',  border: 'border-green-500/30',  bg_rgba: 'rgba(34,197,94,0.1)',   border_rgba: 'rgba(34,197,94,0.25)'   },
  rechazado:          { label: 'Rechazado',          color: '#dc2626', bg: 'bg-red-600/20',    text: 'text-red-600',    border: 'border-red-600/30',    bg_rgba: 'rgba(220,38,38,0.1)',   border_rgba: 'rgba(220,38,38,0.25)'   },
  cierre_sin_acuerdo: { label: 'Cierre sin acuerdo', color: '#dc2626', bg: 'bg-red-600/20',    text: 'text-red-600',    border: 'border-red-600/30',    bg_rgba: 'rgba(220,38,38,0.1)',   border_rgba: 'rgba(220,38,38,0.25)'   },
};

// Array de estados en orden, derivado de STATUS_CONFIG.
// Usado en PipelinePage (columnas del Kanban y barra de progreso).
export const STATUS_LIST = Object.entries(STATUS_CONFIG).map(([key, cfg]) => ({
  key,
  label: cfg.label,
  color: cfg.color,
  bg: cfg.bg_rgba,
  border: cfg.border_rgba,
}));

// ============ MOTIVOS DE DESCARTE ============
export const REJECTION_REASON_OPTIONS = {
  "rechazado": {
    "No hay necesidad en zona": [],
    "No encaja el modelo de colaboración": [],
    "Capacidad operativa insuficiente": [
      "Volumen comercial insuficiente",
      "Capacidad técnica u operativa insuficiente"
    ],
    "Conflicto de interés / canal vetado": [],
    "Colaboración existente con Naturgy": []
  },
  "cierre_sin_acuerdo": {
    "Falta de interés": [
      "Ghosting / no responde",
      "Rechazo explícito",
      "Exclusividad con otra comercializadora",
      "No quiere vender energía"
    ],
    "No encaja el modelo de negocio": [
      "Condiciones económicas",
      "Operativa comercial",
      "Mínimos de volumen",
      "Complejidad administrativa / contractual"
    ]
  }
};

export function discardValidation(status, { rejection_reason, rejection_subreason, rejection_observations }) {
  const options = REJECTION_REASON_OPTIONS[status];
  if (!options) return '';
  if (!Object.hasOwn(options, rejection_reason)) return 'Selecciona un motivo de descarte.';
  const subreasons = options[rejection_reason];
  if (subreasons.length && !subreasons.includes(rejection_subreason)) return 'Selecciona un submotivo.';
  if (!rejection_observations?.trim()) return 'Escribe las observaciones del descarte.';
  return '';
}

// ============ PIPELINE CONFIG (stage → label) ============
export const PIPELINE_CONFIG = {
  lead:           'Lead',
  first_contact:  'Primer contacto',
  proposal:       'Propuesta',
  negotiation:    'Negociación',
  onboarding:     'En proceso alta',
  active:         'Activo',
  closed_no_deal: 'Sin acuerdo',
};

// ============ PIPELINE STAGES (array completo, para DashboardPage y formularios) ============
// Colores diferenciados para cada fase del pipeline (distinto de los estados/status,
// porque un pipeline stage puede mapearse a varios statuses).
export const PIPELINE_STAGES = [
  { key: 'lead',           label: 'Lead',             color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', border: 'rgba(148,163,184,0.25)' },
  { key: 'first_contact',  label: 'Primer contacto',  color: '#7499bd', bg: 'rgba(116,153,189,0.1)', border: 'rgba(116,153,189,0.25)' },
  { key: 'proposal',       label: 'Propuesta',        color: '#4f7ba7', bg: 'rgba(79,123,167,0.1)',  border: 'rgba(79,123,167,0.25)'  },
  { key: 'negotiation',    label: 'Negociación',      color: '#d97706', bg: 'rgba(217,119,6,0.1)',   border: 'rgba(217,119,6,0.25)'   },
  { key: 'onboarding',     label: 'En proceso alta',  color: '#003E6B', bg: 'rgba(0,62,107,0.1)',    border: 'rgba(0,62,107,0.25)'    },
  { key: 'active',         label: 'Activo',           color: '#22c55e', bg: 'rgba(34,197,94,0.1)',   border: 'rgba(34,197,94,0.25)'   },
  { key: 'closed_no_deal', label: 'Sin acuerdo',      color: '#dc2626', bg: 'rgba(220,38,38,0.1)',   border: 'rgba(220,38,38,0.25)'   },
];

// Stages disponibles al CREAR un canal (sin "closed_no_deal" — no tiene sentido nacer ya cerrado)
export const CREATABLE_PIPELINE_STAGES = PIPELINE_STAGES.filter(s => s.key !== 'closed_no_deal');

export const STAGE_LABELS = Object.fromEntries(PIPELINE_STAGES.map(s => [s.key, s.label]));

export const ACTIVE_PIPELINE_STAGES = ['first_contact', 'proposal', 'negotiation', 'onboarding'];
export const TERMINAL_STAGES        = ['active', 'closed_no_deal'];
export const INITIAL_STAGE          = 'lead';

export const STATUS_TO_DEFAULT_STAGE = {
  pendiente_contacto: 'lead',
  en_desarrollo:       'first_contact',
  en_evaluacion:        'negotiation',
  en_proceso_alta:     'onboarding',
  activo:              'active',
  rechazado:           'closed_no_deal',
  cierre_sin_acuerdo:  'closed_no_deal',
};

// ============ stage -> status (única fuente de verdad, usada en todo el CRM) ============
export function stageToStatus(stage) {
  if (stage === 'active')         return 'activo';
  if (stage === 'lead')           return 'pendiente_contacto';
  if (stage === 'closed_no_deal') return 'cierre_sin_acuerdo';
  if (stage === 'onboarding')     return 'en_proceso_alta';
  if (['first_contact', 'proposal', 'negotiation'].includes(stage)) return 'en_desarrollo';
  return 'pendiente_contacto';
}

// ============ SECTOR CAE (referencia informativa; ya NO es un campo propio del canal:
// la clasificación CAEs > Subcanal ya cubre esta información) ============
export const SECTOR_CAE_OPTIONS = [
  'Aislamiento térmico',
  'Aerotermia',
  'Climatización',
  'BACS',
  'Rehabilitación envolvente',
  'ACS',
  'Iluminación',
  'Vehículo eléctrico',
  'Neumáticos',
  'Tratamiento de aguas',
  'Industrial',
  'Otros',
];

// ============ POTENCIAL ============
export const POTENCIAL_OPTIONS = ['Bajo', 'Medio', 'Alto', 'Muy Alto'];

export const POTENCIAL_CONFIG = [
  { key: 'Bajo',     label: 'Bajo',     color: '#94a3b8', bg: '#f1f5f9' },
  { key: 'Medio',    label: 'Medio',    color: '#f59e0b', bg: '#fffbeb' },
  { key: 'Alto',     label: 'Alto',     color: '#E87A1E', bg: '#FEF3E8' },
  { key: 'Muy Alto', label: 'Muy Alto', color: '#dc2626', bg: '#fef2f2' },
];

// ============ COMUNIDADES AUTÓNOMAS ============
export const COMUNIDADES_AUTONOMAS = [
  'Andalucía', 'Aragón', 'Asturias', 'Baleares', 'Canarias', 'Cantabria',
  'Castilla-La Mancha', 'Castilla y León', 'Cataluña', 'Ceuta',
  'Comunidad Valenciana', 'Extremadura', 'Galicia', 'La Rioja', 'Madrid',
  'Melilla', 'Murcia', 'Navarra', 'País Vasco',
];

// ============ ORIGEN DEL LEAD ============
export { LEAD_SOURCE_OPTIONS } from './leadSources.mjs';

// ============ ZONAS ============
export const ZONES = ['Norte', 'Centro', 'Este'];

// ============ CLASIFICACIÓN DE CANAL ============
// Única fuente de verdad para "qué tipo de canal es". Sustituye a los antiguos
// campos sueltos tipo_canal_caes/sector_cae: la rama "CAEs" ya cubre esos sectores.
export const CHANNEL_CATEGORIES = {
  'Energia': {
    subcategories: ['Mayorista', 'Integral', 'PYMEs'],
  },
  'Solar': {
    subcategories: ['Venta', 'Instalador', 'Integral'],
  },
  'CAEs': {
    subcategories: [
      'Aislamiento', 'Aerotermia', 'Climatización', 'BACS',
      'Rehabilitación', 'ACS', 'Iluminación', 'VE', 'Industrial', 'Otros',
    ],
  },
  'Otros': {
    subcategories: ['Financiero', 'Tecnológico', 'Consultoría', 'Otro'],
  },
};

// ============ ACTIVITY TYPES ============
// Las categorías se distinguen por icono y etiqueta. El color informa del estado,
// no del canal utilizado, para evitar una interfaz "arcoíris".
export const ACTIVITY_VISUAL = {
  color: '#003E6B',
  bg: '#e8eef4',
  border: '#9eb7d1',
};

export const ACTION_TYPES = [
  { key: 'visit',    label: 'Visita',    icon: '📍', ...ACTIVITY_VISUAL },
  { key: 'call',     label: 'Llamada',   icon: '📞', ...ACTIVITY_VISUAL },
  { key: 'email',    label: 'Email',     icon: '📧', ...ACTIVITY_VISUAL },
  { key: 'whatsapp', label: 'WhatsApp',  icon: '💬', ...ACTIVITY_VISUAL },
  { key: 'meeting',  label: 'Reunión',   icon: '👥', ...ACTIVITY_VISUAL },
  { key: 'linkedin', label: 'LinkedIn',  icon: '💼', ...ACTIVITY_VISUAL },
  { key: 'other',    label: 'Otro',      icon: '📋', ...ACTIVITY_VISUAL },
];

// ============ RESULT OPTIONS ============
export const RESULT_OPTIONS = [
  { key: 'positive', label: 'Positiva', color: '#16a34a', bg: 'bg-green-50', text: 'text-green-600' },
  { key: 'neutral',  label: 'Neutral',  color: '#f59e0b', bg: 'bg-amber-50', text: 'text-amber-600' },
  { key: 'negative', label: 'Negativa', color: '#ef4444', bg: 'bg-red-50',   text: 'text-red-600'   },
];

// ============ VOLUME UNITS ============
export const VOLUME_UNITS = [
  { key: 'residencial', label: 'Residencial', unit: 'SWE+SWG', color: '#3b82f6', bg: '#eff6ff' },
  { key: 'pymes',       label: 'PYMEs',       unit: 'GWh',     color: '#8b5cf6', bg: '#f3eeff' },
  { key: 'caes',        label: 'CAEs',        unit: 'GWh',     color: '#16a34a', bg: '#e6f5ed' },
  { key: 'solar',       label: 'Solar',       unit: 'kWp',     color: '#f59e0b', bg: '#fffbeb' },
];
