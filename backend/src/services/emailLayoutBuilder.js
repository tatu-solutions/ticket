import { escapeHtml, formatSafeHtmlText } from '../utils/emailInboundUtils.js';

const DEFAULT_PRIMARY_COLOR = '#2563eb';
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export const STATUS_META = {
  novo: { label: 'Novo', bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' },
  new: { label: 'Novo', bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' },
  aberto: { label: 'Aberto', bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' },
  open: { label: 'Aberto', bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' },
  aguardando_aprovacao: { label: 'Aguardando Aprovação', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  pending_approval: { label: 'Aguardando Aprovação', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  em_progresso: { label: 'Em Progresso', bg: '#e0e7ff', color: '#4338ca', border: '#c7d2fe' },
  em_andamento: { label: 'Em Progresso', bg: '#e0e7ff', color: '#4338ca', border: '#c7d2fe' },
  in_progress: { label: 'Em Progresso', bg: '#e0e7ff', color: '#4338ca', border: '#c7d2fe' },
  aguardando_cliente: { label: 'Aguardando Cliente', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  waiting_client: { label: 'Aguardando Cliente', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  aguardando_terceiro: { label: 'Aguardando Terceiro', bg: '#ffedd5', color: '#c2410c', border: '#fed7aa' },
  pendente: { label: 'Pendente', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  pending: { label: 'Pendente', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  resolvido: { label: 'Resolvido', bg: '#d1fae5', color: '#047857', border: '#a7f3d0' },
  resolved: { label: 'Resolvido', bg: '#d1fae5', color: '#047857', border: '#a7f3d0' },
  fechado: { label: 'Fechado', bg: '#f3f4f6', color: '#374151', border: '#d1d5db' },
  closed: { label: 'Fechado', bg: '#f3f4f6', color: '#374151', border: '#d1d5db' },
  cancelado: { label: 'Cancelado', bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
  cancelled: { label: 'Cancelado', bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
};

export const PRIORITY_META = {
  baixa: { label: 'Baixa', bg: '#ecfeff', color: '#0e7490', border: '#a5f3fc' },
  low: { label: 'Baixa', bg: '#ecfeff', color: '#0e7490', border: '#a5f3fc' },
  media: { label: 'Média', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  média: { label: 'Média', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  normal: { label: 'Normal', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  medium: { label: 'Média', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  alta: { label: 'Alta', bg: '#ffedd5', color: '#c2410c', border: '#fed7aa' },
  high: { label: 'Alta', bg: '#ffedd5', color: '#c2410c', border: '#fed7aa' },
  urgente: { label: 'Urgente', bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
  urgent: { label: 'Urgente', bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
  critica: { label: 'Crítica', bg: '#7f1d1d', color: '#ffffff', border: '#7f1d1d' },
  crítica: { label: 'Crítica', bg: '#7f1d1d', color: '#ffffff', border: '#7f1d1d' },
  critical: { label: 'Crítica', bg: '#7f1d1d', color: '#ffffff', border: '#7f1d1d' },
};

const EVENT_TONES = {
  info: { bg: '#dbeafe', color: '#1d4ed8', accent: '#2563eb' },
  primary: { bg: '#e0e7ff', color: '#3730a3', accent: '#4f46e5' },
  success: { bg: '#d1fae5', color: '#065f46', accent: '#059669' },
  warning: { bg: '#fef3c7', color: '#92400e', accent: '#d97706' },
  orange: { bg: '#ffedd5', color: '#9a3412', accent: '#ea580c' },
  danger: { bg: '#fee2e2', color: '#991b1b', accent: '#dc2626' },
  neutral: { bg: '#f3f4f6', color: '#374151', accent: '#4b5563' },
  gold: { bg: '#fef9c3', color: '#854d0e', accent: '#ca8a04' },
};

export const sanitizeBrandColor = (color, fallback = DEFAULT_PRIMARY_COLOR) => {
  if (typeof color === 'string' && SAFE_HEX_COLOR_RE.test(color.trim())) {
    return color.trim();
  }
  return fallback;
};

export const sanitizeEmailHref = (url) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
    return trimmed;
  }
  return '';
};

export const resolveOrganizationLogoUrl = (logo) => {
  if (!logo || typeof logo !== 'string') return null;
  const trimmed = logo.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const apiBase = (
    process.env.BACKEND_PUBLIC_URL ||
    process.env.API_PUBLIC_URL ||
    'https://tdesk-backend.tatusolutions.com'
  ).replace(/\/+$/, '');
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${apiBase}${normalizedPath}`;
};

export const formatTicketStatus = (status) => {
  const key = String(status || '').trim().toLowerCase();
  if (STATUS_META[key]) return STATUS_META[key];
  const fallbackLabel = key
    ? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : 'Não definido';
  return { label: fallbackLabel, bg: '#f3f4f6', color: '#374151', border: '#d1d5db' };
};

export const formatTicketPriority = (priority) => {
  const key = String(priority || '').trim().toLowerCase();
  if (PRIORITY_META[key]) return PRIORITY_META[key];
  const fallbackLabel = key
    ? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : 'Normal';
  return { label: fallbackLabel, bg: '#f3f4f6', color: '#374151', border: '#d1d5db' };
};

export const renderBadgePill = (text, style = {}) => {
  const bg = sanitizeBrandColor(style.bg, '#f3f4f6');
  const color = sanitizeBrandColor(style.color, '#374151');
  const border = sanitizeBrandColor(style.border, bg);
  return `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;line-height:1.4;background-color:${bg};color:${color};border:1px solid ${border};">${escapeHtml(text)}</span>`;
};

export const formatEmailDate = (dateInput, timezone = 'Africa/Luanda') => {
  if (!dateInput) return '';
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';

  try {
    return new Intl.DateTimeFormat('pt-PT', {
      timeZone: timezone,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
};

export const formatDurationMinutes = (minutesInput) => {
  const totalMinutes = Number(minutesInput);
  if (!Number.isFinite(totalMinutes)) return '';
  const absMinutes = Math.max(0, Math.round(Math.abs(totalMinutes)));
  if (absMinutes < 1) return 'menos de 1 min';
  if (absMinutes < 60) return `${absMinutes} min`;
  const hours = Math.floor(absMinutes / 60);
  const mins = absMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
};

/**
 * Formata o tempo restante de SLA aceitando número (minutos), objeto { hours, minutes } ou string.
 */
export const formatSlaTimeRemaining = (timeRemaining) => {
  if (timeRemaining === null || timeRemaining === undefined) return '';
  if (typeof timeRemaining === 'number') {
    return formatDurationMinutes(timeRemaining);
  }
  if (typeof timeRemaining === 'object') {
    const hours = Number(timeRemaining.hours || 0);
    const minutes = Number(timeRemaining.minutes || 0);
    if (!Number.isFinite(hours) && !Number.isFinite(minutes)) return '';
    return formatDurationMinutes(Math.max(0, hours) * 60 + Math.max(0, minutes));
  }
  if (typeof timeRemaining === 'string') {
    return timeRemaining.trim();
  }
  return '';
};

export const formatFileSize = (bytes) => {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Constrói cartão estruturado com os metadados do ticket (tabela compatível com Gmail/Outlook).
 */
export const buildTicketMetadataCardHtml = (ticket = {}, context = {}) => {
  if (!ticket) return '';

  const timezone = context.timezone || context.organization?.settings?.timezone || 'Africa/Luanda';
  const statusMeta = formatTicketStatus(ticket.status);
  const priorityMeta = formatTicketPriority(ticket.priority);

  const requesterName =
    context.requesterName ||
    ticket.requester?.name ||
    ticket.requesterClientUser?.name ||
    ticket.requesterOrgUser?.name ||
    ticket.requesterUser?.name ||
    '';
  const clientCompany = context.clientCompanyName || ticket.client?.name || '';
  const requesterDisplay = requesterName
    ? clientCompany
      ? `${requesterName} (${clientCompany})`
      : requesterName
    : clientCompany;

  const assigneeName =
    context.assigneeName ||
    ticket.assignee?.name ||
    (context.showUnassigned ? 'Não atribuído' : '');

  const unitParts = [
    context.directionName || ticket.direction?.name,
    context.departmentName || ticket.department?.name,
    context.sectionName || ticket.section?.name,
  ].filter(Boolean);
  const unitDisplay = context.unitName || unitParts.join(' › ');
  const categoryName = context.categoryName || ticket.catalogCategory?.name || ticket.category?.name || '';

  const createdAtStr = formatEmailDate(ticket.createdAt, timezone);
  const slaDeadline =
    context.slaDeadline ||
    ticket.slaResolutionDueAt ||
    ticket.slaDueAt ||
    ticket.dueDate ||
    null;
  const slaDeadlineStr = formatEmailDate(slaDeadline, timezone);

  const rows = [];
  if (ticket.ticketNumber) {
    rows.push({ label: 'Ticket', valueHtml: `<strong style="color:#111827;">#${escapeHtml(ticket.ticketNumber)}</strong>` });
  }
  if (ticket.subject) {
    rows.push({ label: 'Assunto', valueHtml: `<strong style="color:#111827;">${escapeHtml(ticket.subject)}</strong>` });
  }
  if (ticket.status) {
    rows.push({ label: 'Estado', valueHtml: renderBadgePill(statusMeta.label, statusMeta) });
  }
  if (ticket.priority) {
    rows.push({ label: 'Prioridade', valueHtml: renderBadgePill(priorityMeta.label, priorityMeta) });
  }
  if (requesterDisplay) {
    rows.push({ label: 'Solicitante', valueHtml: escapeHtml(requesterDisplay) });
  }
  if (assigneeName) {
    rows.push({ label: 'Responsável', valueHtml: escapeHtml(assigneeName) });
  }
  if (unitDisplay) {
    rows.push({ label: 'Unidade', valueHtml: escapeHtml(unitDisplay) });
  }
  if (categoryName) {
    rows.push({ label: 'Categoria', valueHtml: escapeHtml(categoryName) });
  }
  if (createdAtStr) {
    rows.push({ label: 'Aberto em', valueHtml: escapeHtml(createdAtStr) });
  }
  if (slaDeadlineStr) {
    rows.push({ label: 'Prazo SLA', valueHtml: `<strong style="color:#b45309;">${escapeHtml(slaDeadlineStr)}</strong>` });
  }

  if (rows.length === 0) return '';

  const rowsHtml = rows
    .map(
      (row, idx) => `
      <tr>
        <td style="padding:9px 14px;width:136px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.03em;vertical-align:top;${idx > 0 ? 'border-top:1px solid #e5e7eb;' : ''}">
          ${escapeHtml(row.label)}
        </td>
        <td style="padding:9px 14px;font-size:14px;color:#1f2937;vertical-align:top;word-break:break-word;${idx > 0 ? 'border-top:1px solid #e5e7eb;' : ''}">
          ${row.valueHtml}
        </td>
      </tr>`
    )
    .join('');

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:separate;border-spacing:0;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin:18px 0;">
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
};

/**
 * Constrói bloco de destaque de SLA (Aviso 75%/90% ou Violação 100%) com barra visual de progresso.
 */
export const buildSlaHighlightHtml = ({
  mode = 'warning',
  type = 'resolution',
  percentage = 100,
  timeRemaining = null,
  violatedAt = null,
  timezone = 'Africa/Luanda',
} = {}) => {
  const isViolation = mode === 'violation';
  const metricLabel = type === 'response' ? 'Primeira Resposta' : 'Resolução';
  const numericPct = isViolation
    ? Math.max(100, Number(percentage) || 100)
    : Math.min(100, Math.max(0, Math.round(Number(percentage) || 0)));

  const palette = isViolation
    ? { bg: '#fef2f2', border: '#ef4444', title: '#991b1b', bar: '#dc2626', icon: '🚨' }
    : numericPct >= 90
      ? { bg: '#fff7ed', border: '#f97316', title: '#9a3412', bar: '#ea580c', icon: '⚠️' }
      : { bg: '#fffbeb', border: '#f59e0b', title: '#92400e', bar: '#d97706', icon: '⏱️' };

  const barWidth = Math.min(100, Math.max(6, numericPct));

  let detailLine = '';
  if (isViolation) {
    const violatedAtStr = formatEmailDate(violatedAt || new Date(), timezone);
    detailLine = `O prazo de <strong>${escapeHtml(metricLabel)}</strong> foi ultrapassado${violatedAtStr ? ` em <strong>${escapeHtml(violatedAtStr)}</strong>` : ''}. Ação imediata recomendada.`;
  } else {
    const remainingText = formatSlaTimeRemaining(timeRemaining);
    detailLine = remainingText
      ? `Foram consumidos <strong>${numericPct}%</strong> do prazo de <strong>${escapeHtml(metricLabel)}</strong>. Tempo restante estimado: <strong>${escapeHtml(remainingText)}</strong>.`
      : `Foram consumidos <strong>${numericPct}%</strong> do prazo de <strong>${escapeHtml(metricLabel)}</strong>. Priorize o atendimento para evitar violação de SLA.`;
  }

  const heading = isViolation
    ? `${palette.icon} SLA Violado — ${metricLabel}`
    : `${palette.icon} Alerta de SLA (${numericPct}%) — ${metricLabel}`;

  return `
    <div style="background-color:${palette.bg};border:1px solid ${palette.border};border-left:4px solid ${palette.border};border-radius:8px;padding:16px 18px;margin:16px 0;">
      <p style="margin:0 0 8px 0;font-size:15px;font-weight:700;color:${palette.title};">
        ${escapeHtml(heading)}
      </p>
      <p style="margin:0 0 12px 0;font-size:14px;line-height:1.55;color:#374151;">
        ${detailLine}
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="background-color:#e5e7eb;border-radius:999px;height:8px;overflow:hidden;padding:0;">
            <div style="background-color:${palette.bar};width:${barWidth}%;height:8px;border-radius:999px;"></div>
          </td>
          <td style="width:52px;text-align:right;font-size:12px;font-weight:700;color:${palette.title};padding-left:10px;white-space:nowrap;">
            ${numericPct}%
          </td>
        </tr>
      </table>
    </div>
  `;
};

/**
 * Constrói bloco de alterações "Antes → Agora" (status, prioridade, responsável, etc.).
 */
export const buildChangesListHtml = (changes = []) => {
  if (!Array.isArray(changes) || changes.length === 0) return '';

  const items = changes
    .map((item) => {
      const label = escapeHtml(item.label || 'Alteração');
      const fromHtml = item.fromHtml || (item.from ? escapeHtml(item.from) : '');
      const toHtml = item.toHtml || (item.to ? escapeHtml(item.to) : '');
      const diffHtml = fromHtml
        ? `${fromHtml} <span style="color:#9ca3af;font-weight:700;padding:0 6px;">&rarr;</span> ${toHtml}`
        : toHtml;
      return `
        <tr>
          <td style="padding:7px 0;font-size:13px;color:#4b5563;font-weight:600;width:130px;vertical-align:middle;">
            ${label}
          </td>
          <td style="padding:7px 0;font-size:14px;color:#111827;vertical-align:middle;">
            ${diffHtml}
          </td>
        </tr>`;
    })
    .join('');

  return `
    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:8px;padding:14px 16px;margin:16px 0;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">
        Resumo da atualização
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
        ${items}
      </table>
    </div>
  `;
};

/**
 * Constrói bloco destacado para comentários/respostas/descrições.
 */
export const buildMessageBlockHtml = ({
  authorName = '',
  authorRole = '',
  timestamp = null,
  content = '',
  contentHtml = '',
  isInternal = false,
  attachments = [],
  accentColor = DEFAULT_PRIMARY_COLOR,
  timezone = 'Africa/Luanda',
} = {}) => {
  const safeAccent = isInternal ? '#d97706' : sanitizeBrandColor(accentColor);
  const bg = isInternal ? '#fffbeb' : '#f8fafc';
  const border = isInternal ? '#fcd34d' : '#e2e8f0';
  const renderedContent = contentHtml || formatSafeHtmlText(content || '');
  const timeStr = formatEmailDate(timestamp, timezone);

  const metaParts = [];
  if (authorName) metaParts.push(`<strong style="color:#111827;">${escapeHtml(authorName)}</strong>`);
  if (authorRole) metaParts.push(`<span style="color:#6b7280;">(${escapeHtml(authorRole)})</span>`);
  if (timeStr) metaParts.push(`<span style="color:#9ca3af;">• ${escapeHtml(timeStr)}</span>`);

  const internalBadge = isInternal
    ? `<div style="margin-bottom:8px;">${renderBadgePill('🔒 Nota Interna (apenas equipa)', { bg: '#fef3c7', color: '#92400e', border: '#fcd34d' })}</div>`
    : '';

  const attachmentsHtml =
    Array.isArray(attachments) && attachments.length > 0
      ? `<div style="margin-top:12px;padding-top:10px;border-top:1px dashed #cbd5e1;font-size:12px;color:#475569;">
           <strong>📎 Anexos (${attachments.length}):</strong>
           ${attachments
             .map((att) => {
               const name = escapeHtml(att.filename || att.originalName || att.name || 'anexo');
               const size = formatFileSize(att.size);
               return size ? `${name} (${escapeHtml(size)})` : name;
             })
             .join(' • ')}
         </div>`
      : '';

  return `
    <div style="background-color:${bg};border:1px solid ${border};border-left:4px solid ${safeAccent};border-radius:8px;padding:16px 18px;margin:16px 0;">
      ${internalBadge}
      ${metaParts.length > 0 ? `<p style="margin:0 0 10px 0;font-size:13px;">${metaParts.join(' ')}</p>` : ''}
      <div style="font-size:14px;line-height:1.65;color:#1f2937;word-break:break-word;">
        ${renderedContent}
      </div>
      ${attachmentsHtml}
    </div>
  `;
};

/**
 * Renderiza o layout HTML completo e responsivo (100% estilos inline) do Email Design System do T-Desk.
 */
export const renderEnterpriseEmail = ({
  preheader = '',
  organizationName = 'T-Desk',
  logoUrl = null,
  primaryColor = DEFAULT_PRIMARY_COLOR,
  badgeText = '',
  badgeTone = 'info',
  title = '',
  subtitle = '',
  greeting = '',
  introHtml = '',
  highlightHtml = '',
  bodyHtml = '',
  ticketMetadataHtml = '',
  ctaLabel = '',
  ctaUrl = '',
  canReplyByEmail = false,
  replyToAddress = '',
  showReplyAboveLine = false,
  footerReason = '',
} = {}) => {
  const brandColor = sanitizeBrandColor(primaryColor);
  const tone = EVENT_TONES[badgeTone] || EVENT_TONES.info;
  const resolvedLogo = resolveOrganizationLogoUrl(logoUrl);
  const safeCtaUrl = sanitizeEmailHref(ctaUrl);
  const year = new Date().getFullYear();

  // Preheader invisível para pré-visualização limpa no Gmail/Outlook/Apple Mail
  const preheaderBlock = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f3f4f6;opacity:0;">${escapeHtml(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>`
    : '';

  const replyAboveMarker =
    showReplyAboveLine && canReplyByEmail
      ? `<p style="margin:0 0 12px 0;text-align:center;font-size:11px;color:#9ca3af;letter-spacing:0.03em;">&#8212;&#8212; Responda acima desta linha &#8212;&#8212;</p>`
      : '';

  const headerBrandHtml = resolvedLogo
    ? `<img src="${escapeHtml(resolvedLogo)}" alt="${escapeHtml(organizationName)}" style="max-height:36px;max-width:180px;display:block;border:0;outline:none;" />`
    : `<span style="font-size:15px;font-weight:700;color:#ffffff;letter-spacing:-0.01em;">${escapeHtml(organizationName)}</span>`;

  const badgeHtml = badgeText
    ? `<span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;background-color:${tone.bg};color:${tone.color};">${escapeHtml(badgeText)}</span>`
    : '';

  const ctaBlock =
    ctaLabel && safeCtaUrl
      ? `
        <div style="text-align:center;margin:26px 0 14px 0;">
          <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 28px;background-color:${brandColor};color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;letter-spacing:0.01em;">
            ${escapeHtml(ctaLabel)}
          </a>
        </div>
        <p style="margin:0 0 8px 0;text-align:center;font-size:11px;color:#9ca3af;word-break:break-all;">
          Ou copie este link no navegador: <a href="${escapeHtml(safeCtaUrl)}" style="color:#6b7280;text-decoration:underline;">${escapeHtml(safeCtaUrl)}</a>
        </p>`
      : '';

  const replyNoticeHtml = canReplyByEmail
    ? `<div style="margin-top:20px;padding:12px 14px;background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;font-size:12px;color:#1e40af;line-height:1.5;">
         💬 <strong>Resposta direta ativa:</strong> pode responder diretamente a este email${replyToAddress ? ` (${escapeHtml(replyToAddress)})` : ''} para atualizar o ticket sem precisar entrar no portal.
       </div>`
    : `<p style="margin:18px 0 0 0;font-size:12px;color:#6b7280;line-height:1.5;">
         Esta é uma notificação automática. Utilize o botão acima para acompanhar ou interagir no portal.
       </p>`;

  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title || organizationName)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#1f2937;-webkit-font-smoothing:antialiased;">
  ${preheaderBlock}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;border-collapse:separate;">
          <tr>
            <td>
              ${replyAboveMarker}
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 2px 8px rgba(15,23,42,0.06);">
              <!-- Cabeçalho Multi-Tenant -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:${brandColor};">
                <tr>
                  <td style="padding:20px 26px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;">
                      <tr>
                        <td style="vertical-align:middle;">
                          ${headerBrandHtml}
                        </td>
                        <td align="right" style="vertical-align:middle;">
                          ${badgeHtml}
                        </td>
                      </tr>
                    </table>
                    ${title ? `<h1 style="margin:14px 0 0 0;font-size:20px;line-height:1.35;font-weight:700;color:#ffffff;">${escapeHtml(title)}</h1>` : ''}
                    ${subtitle ? `<p style="margin:6px 0 0 0;font-size:13px;line-height:1.45;color:rgba(255,255,255,0.9);">${escapeHtml(subtitle)}</p>` : ''}
                  </td>
                </tr>
              </table>

              <!-- Corpo Principal -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;">
                <tr>
                  <td style="padding:26px;">
                    ${greeting ? `<p style="margin:0 0 12px 0;font-size:15px;color:#111827;">${greeting}</p>` : ''}
                    ${introHtml ? `<div style="font-size:14px;line-height:1.6;color:#374151;margin-bottom:14px;">${introHtml}</div>` : ''}
                    ${highlightHtml || ''}
                    ${bodyHtml || ''}
                    ${ticketMetadataHtml || ''}
                    ${ctaBlock}
                    ${replyNoticeHtml}
                  </td>
                </tr>
              </table>

              <!-- Rodapé -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:18px 26px;text-align:center;">
                    ${footerReason ? `<p style="margin:0 0 6px 0;font-size:12px;color:#6b7280;line-height:1.45;">${escapeHtml(footerReason)}</p>` : ''}
                    <p style="margin:0;font-size:12px;color:#9ca3af;">
                      &copy; ${year} <strong style="color:#6b7280;">${escapeHtml(organizationName)}</strong> • Powered by T-Desk
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

/**
 * Carrega branding e contexto completo (organização, solicitante, responsável, unidade, categoria)
 * de forma resiliente para enriquecer qualquer email relacionado a um ticket.
 */
export const loadTicketEmailContext = async (ticket, { organization = null } = {}) => {
  const ctx = {
    organization: organization || null,
    organizationName: organization?.name || process.env.SYSTEM_NAME || 'T-Desk',
    primaryColor: sanitizeBrandColor(organization?.primaryColor),
    logoUrl: organization?.logo || null,
    timezone: organization?.settings?.timezone || 'Africa/Luanda',
    requesterName: ticket?.requester?.name || ticket?.requesterClientUser?.name || ticket?.requesterOrgUser?.name || '',
    clientCompanyName: ticket?.client?.name || '',
    assigneeName: ticket?.assignee?.name || '',
    categoryName: ticket?.catalogCategory?.name || ticket?.category?.name || '',
    directionName: ticket?.direction?.name || '',
    departmentName: ticket?.department?.name || '',
    sectionName: ticket?.section?.name || '',
  };

  if (!ticket) return ctx;

  try {
    const models = await import('../modules/models/index.js');
    const tasks = [];

    if (!ctx.organization && ticket.organizationId && models.Organization) {
      tasks.push(
        models.Organization.findByPk(ticket.organizationId, {
          attributes: ['id', 'name', 'slug', 'logo', 'primaryColor', 'settings'],
        }).then((org) => {
          if (org) {
            ctx.organization = org;
            ctx.organizationName = org.name || ctx.organizationName;
            ctx.primaryColor = sanitizeBrandColor(org.primaryColor);
            ctx.logoUrl = org.logo || null;
            ctx.timezone = org.settings?.timezone || ctx.timezone;
          }
        })
      );
    }

    if (!ctx.assigneeName && ticket.assigneeId && models.OrganizationUser) {
      tasks.push(
        models.OrganizationUser.findByPk(ticket.assigneeId, { attributes: ['id', 'name', 'email'] }).then((u) => {
          if (u?.name) ctx.assigneeName = u.name;
        })
      );
    }

    if (!ctx.requesterName) {
      if (ticket.requesterType === 'client' && ticket.requesterClientUserId && models.ClientUser) {
        tasks.push(
          models.ClientUser.findByPk(ticket.requesterClientUserId, { attributes: ['id', 'name', 'email'] }).then((u) => {
            if (u?.name) ctx.requesterName = u.name;
          })
        );
      } else if (ticket.requesterType === 'organization' && ticket.requesterOrgUserId && models.OrganizationUser) {
        tasks.push(
          models.OrganizationUser.findByPk(ticket.requesterOrgUserId, { attributes: ['id', 'name', 'email'] }).then((u) => {
            if (u?.name) ctx.requesterName = u.name;
          })
        );
      } else if ((ticket.requesterUserId || ticket.requesterId) && models.User) {
        tasks.push(
          models.User.findByPk(ticket.requesterUserId || ticket.requesterId, { attributes: ['id', 'name', 'email'] }).then((u) => {
            if (u?.name) ctx.requesterName = u.name;
          })
        );
      }
    }

    if (!ctx.clientCompanyName && ticket.clientId && models.Client) {
      tasks.push(
        models.Client.findByPk(ticket.clientId, { attributes: ['id', 'name'] }).then((c) => {
          if (c?.name) ctx.clientCompanyName = c.name;
        })
      );
    }

    const resolvedCategoryId = ticket.catalogCategoryId || ticket.categoryId;
    if (!ctx.categoryName && resolvedCategoryId && models.CatalogCategory) {
      tasks.push(
        models.CatalogCategory.findByPk(resolvedCategoryId, { attributes: ['id', 'name'] }).then((cat) => {
          if (cat?.name) ctx.categoryName = cat.name;
        })
      );
    }

    if (!ctx.directionName && ticket.directionId && models.Direction) {
      tasks.push(
        models.Direction.findByPk(ticket.directionId, { attributes: ['id', 'name'] }).then((d) => {
          if (d?.name) ctx.directionName = d.name;
        })
      );
    }

    if (!ctx.departmentName && ticket.departmentId && models.Department) {
      tasks.push(
        models.Department.findByPk(ticket.departmentId, { attributes: ['id', 'name'] }).then((d) => {
          if (d?.name) ctx.departmentName = d.name;
        })
      );
    }

    if (!ctx.sectionName && ticket.sectionId && models.Section) {
      tasks.push(
        models.Section.findByPk(ticket.sectionId, { attributes: ['id', 'name'] }).then((s) => {
          if (s?.name) ctx.sectionName = s.name;
        })
      );
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  } catch {
    // Em ambientes de teste sem BD ativa, retorna o contexto já disponível no objeto ticket
  }

  return ctx;
};

export default {
  STATUS_META,
  PRIORITY_META,
  sanitizeBrandColor,
  sanitizeEmailHref,
  resolveOrganizationLogoUrl,
  formatTicketStatus,
  formatTicketPriority,
  renderBadgePill,
  formatEmailDate,
  formatDurationMinutes,
  formatSlaTimeRemaining,
  formatFileSize,
  buildTicketMetadataCardHtml,
  buildSlaHighlightHtml,
  buildChangesListHtml,
  buildMessageBlockHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
};
