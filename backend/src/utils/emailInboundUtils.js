import path from 'path';

const DANGEROUS_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.scr',
  '.vbs',
  '.vbe',
  '.js',
  '.jse',
  '.msi',
  '.ps1',
  '.sh',
  '.pif',
  '.hta',
  '.jar',
  '.cpl',
]);

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB

const AUTO_REPLY_SENDERS = [
  /^mailer-daemon@/i,
  /^postmaster@/i,
  /^no-?reply@/i,
  /^do-?not-?reply@/i,
  /^bounce[s]?@/i,
  /^auto-?reply@/i,
];

/**
 * Extrai o primeiro email válido de uma string tipo `"Nome <email@dominio.com>"` ou `"email@dominio.com"`.
 */
export const extractSingleEmail = (raw) => {
  if (!raw) return '';
  if (typeof raw === 'object') {
    const addr = raw.address || raw.Address || raw.email || raw.Email;
    if (addr) return String(addr).trim().toLowerCase();
    if (Array.isArray(raw.value) && (raw.value[0]?.address || raw.value[0]?.Address)) {
      return String(raw.value[0].address || raw.value[0].Address).trim().toLowerCase();
    }
    if (raw.text) return extractSingleEmail(raw.text);
    return '';
  }
  const str = String(raw).trim();
  const angleMatch = str.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angleMatch) return angleMatch[1].toLowerCase();
  const plainMatch = str.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  return plainMatch ? plainMatch[1].toLowerCase() : '';
};

/**
 * Extrai todos os endereços de email únicos de um campo (string, array, objeto mailparser).
 */
export const extractEmailList = (field) => {
  if (!field) return [];
  const results = [];

  const pushAddress = (val) => {
    const email = extractSingleEmail(val);
    if (email && !results.includes(email)) {
      results.push(email);
    }
  };

  if (typeof field === 'string') {
    field.split(/[,;]/).forEach(pushAddress);
  } else if (Array.isArray(field)) {
    field.forEach((item) => {
      if (typeof item === 'string') {
        item.split(/[,;]/).forEach(pushAddress);
      } else {
        pushAddress(item);
      }
    });
  } else if (typeof field === 'object') {
    if (Array.isArray(field.value)) {
      field.value.forEach(pushAddress);
    } else if (field.address || field.Address || field.email || field.Email || field.text) {
      pushAddress(field);
    }
  }

  return results;
};

/**
 * Extrai todos os destinatários possíveis por ordem de especificidade
 * (Delivered-To / X-Original-To / Envelope-To -> To -> Cc).
 */
export const extractAllRecipientEmails = (email) => {
  if (!email) return [];
  const headers = normalizeHeaders(email.headers);
  const orderedSources = [
    headers['x-original-to'],
    headers['delivered-to'],
    headers['envelope-to'],
    email.deliveredTo,
    email.originalTo,
    email.to,
    email.cc,
  ];

  const unique = [];
  for (const source of orderedSources) {
    for (const addr of extractEmailList(source)) {
      if (!unique.includes(addr)) {
        unique.push(addr);
      }
    }
  }
  return unique;
};

/**
 * Normaliza headers (Map, array [{name, value}], ou objeto) para objeto com chaves lowercase.
 */
export const normalizeHeaders = (headers) => {
  if (!headers) return {};
  const result = {};

  if (headers instanceof Map) {
    for (const [k, v] of headers.entries()) {
      result[String(k).toLowerCase()] = typeof v === 'object' && v?.text ? v.text : v;
    }
    return result;
  }

  if (Array.isArray(headers)) {
    for (const item of headers) {
      if (item?.name) {
        result[String(item.name).toLowerCase()] = item.value;
      }
    }
    return result;
  }

  if (typeof headers === 'object') {
    for (const [k, v] of Object.entries(headers)) {
      result[String(k).toLowerCase()] = v;
    }
  }

  return result;
};

/**
 * Extrai referência do ticket no assunto: suporta [#TKT-20261212-9545], [TKT-20261212-9545], [#TKT-000001], etc.
 */
export const extractTicketNumber = (subject) => {
  if (!subject || typeof subject !== 'string') return null;
  const match = subject.match(/\[#?(TKT-\d+(?:-\d+)?)\]/i) || subject.match(/\b(TKT-\d{8}-\d+)\b/i);
  return match ? match[1].toUpperCase() : null;
};

/**
 * Deteta auto-respostas (Out of Office), bounces, listas e loops do próprio sistema.
 * Retorna { isLoop: boolean, reason: string | null }.
 */
export const detectAutoReplyOrLoop = ({ headers = {}, from = '', subject = '', ownEmails = [] } = {}) => {
  const normalizedHeaders = normalizeHeaders(headers);
  const fromEmail = extractSingleEmail(from);

  if (!fromEmail) {
    return { isLoop: true, reason: 'missing_sender' };
  }

  // Próprio endereço do sistema/organização
  const normalizedOwn = ownEmails.map((e) => extractSingleEmail(e)).filter(Boolean);
  if (normalizedOwn.includes(fromEmail)) {
    return { isLoop: true, reason: 'self_sender_loop' };
  }

  // Remetentes automáticos conhecidos
  if (AUTO_REPLY_SENDERS.some((rx) => rx.test(fromEmail))) {
    return { isLoop: true, reason: 'system_noreply_sender' };
  }

  // RFC 3834 Auto-Submitted
  const autoSubmitted = String(normalizedHeaders['auto-submitted'] || '').toLowerCase().trim();
  if (autoSubmitted && autoSubmitted !== 'no') {
    return { isLoop: true, reason: `auto_submitted:${autoSubmitted}` };
  }

  // Exchange / Outlook X-Auto-Response-Suppress
  if (normalizedHeaders['x-auto-response-suppress']) {
    const val = String(normalizedHeaders['x-auto-response-suppress']).toLowerCase();
    if (val.includes('all') || val.includes('oof') || val.includes('auto')) {
      return { isLoop: true, reason: 'x_auto_response_suppress' };
    }
  }

  // Precedence: bulk | junk | auto_reply | list
  const precedence = String(normalizedHeaders['precedence'] || '').toLowerCase().trim();
  if (['bulk', 'junk', 'auto_reply', 'list'].includes(precedence)) {
    return { isLoop: true, reason: `precedence:${precedence}` };
  }

  // Header interno T-Desk (para evitar reprocessar nossos próprios envios)
  if (normalizedHeaders['x-tdesk-auto-generated'] === 'true') {
    return { isLoop: true, reason: 'tdesk_auto_generated' };
  }

  // Assuntos típicos de Out of Office
  if (/^(automatic reply|out of office|resposta autom[aá]tica|aus[êe]ncia tempor[aá]ria|undelivered mail|delivery status notification)/i.test(String(subject).trim())) {
    return { isLoop: true, reason: 'out_of_office_subject' };
  }

  return { isLoop: false, reason: null };
};

/**
 * Limpa citações anteriores e assinaturas em respostas por email (PT, EN, ES).
 */
export const cleanEmailReplyBody = (text = '', html = '') => {
  let raw = text;
  if (!raw && html) {
    raw = String(html)
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  if (!raw) return '';

  const lines = String(raw).replace(/\r\n/g, '\n').split('\n');
  const cleaned = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (
      /^--\s*$/.test(line) ||
      /^_{3,}$/.test(trimmed) ||
      /^-{3,}\s*(Original Message|Mensagem original|Forwarded message|Mensagem reencaminhada)/i.test(trimmed) ||
      /^On .+ wrote:$/i.test(trimmed) ||
      /^Em .+ escreveu:$/i.test(trimmed) ||
      /^No dia .+ escreveu:$/i.test(trimmed) ||
      /^El .+ escribi[óo]:$/i.test(trimmed) ||
      /^(From|De):\s*.+$/i.test(trimmed) ||
      /^(Sent from my|Enviado do meu|Enviado desde mi)/i.test(trimmed)
    ) {
      break;
    }

    if (!trimmed.startsWith('>')) {
      cleaned.push(line);
    }
  }

  return cleaned.join('\n').trim();
};

/**
 * Valida se um anexo é seguro (bloqueia executáveis/scripts e tamanho acima de 20 MB).
 */
export const isSafeAttachment = (filename, sizeBytes = 0) => {
  if (!filename || typeof filename !== 'string') {
    return { safe: false, reason: 'invalid_filename' };
  }

  const ext = path.extname(filename).toLowerCase();
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return { safe: false, reason: `blocked_extension:${ext}` };
  }

  if (Number(sizeBytes) > MAX_ATTACHMENT_BYTES) {
    return { safe: false, reason: 'file_too_large' };
  }

  return { safe: true, reason: null };
};

/**
 * Normaliza payloads de diferentes provedores de Inbound Webhook (Resend, Brevo, Cloudflare, Mailgun, genérico).
 */
export const normalizeInboundWebhookPayload = (body = {}) => {
  // Resend Inbound envolve os dados em { type: 'email.received', data: { ... } }
  const data = body?.data && (body.type === 'email.received' || body.data.from) ? body.data : body;

  // Brevo Inbound envia { items: [ { From, To, Cc, Subject, RawTextBody, RawHtmlBody, MessageId, Headers, Attachments } ] }
  const item = Array.isArray(data?.items) && data.items[0] ? data.items[0] : data;

  const headers = normalizeHeaders(item.headers || item.Headers || {});
  const fromRaw = item.from || item.From || item.sender || '';
  const fromEmail = extractSingleEmail(fromRaw);
  const fromName =
    item.fromName ||
    (typeof fromRaw === 'object' ? fromRaw.Name || fromRaw.name : '') ||
    (typeof fromRaw === 'string' && fromRaw.includes('<') ? fromRaw.split('<')[0].replace(/["']/g, '').trim() : '');

  const toList = extractEmailList(item.to || item.To || item.recipient);
  const ccList = extractEmailList(item.cc || item.Cc);

  const subject = item.subject || item.Subject || 'Sem assunto';
  const text = item.text || item.RawTextBody || item['stripped-text'] || item['body-plain'] || '';
  const html = item.html || item.RawHtmlBody || item['body-html'] || '';
  const bodyText = cleanEmailReplyBody(text, html);

  const rawAttachments = item.attachments || item.Attachments || [];
  const attachments = Array.isArray(rawAttachments)
    ? rawAttachments
        .map((att) => {
          const filename = att.filename || att.Name || att.name || 'attachment';
          const contentType = att.contentType || att.ContentType || att.type || 'application/octet-stream';
          let content = att.content || att.Content || null;
          if (typeof content === 'string') {
            content = Buffer.from(content, 'base64');
          }
          const size = att.size || att.ContentLength || (content ? content.length : 0);
          return { filename, contentType, content, size };
        })
        .filter((att) => att.content)
    : [];

  const recipients = extractAllRecipientEmails({
    headers,
    deliveredTo: item.deliveredTo || item.delivered_to,
    originalTo: item.originalTo || item.original_to,
    to: toList,
    cc: ccList,
  });

  const messageId =
    item.messageId ||
    item.MessageId ||
    item.message_id ||
    headers['message-id'] ||
    null;

  const inReplyTo =
    item.inReplyTo ||
    item.InReplyTo ||
    item.in_reply_to ||
    headers['in-reply-to'] ||
    null;

  const referencesRaw = item.references || item.References || headers['references'] || null;
  const references = Array.isArray(referencesRaw)
    ? referencesRaw
    : typeof referencesRaw === 'string'
      ? referencesRaw.split(/\s+/).filter(Boolean)
      : [];

  return {
    from: fromEmail,
    fromName: fromName || fromEmail.split('@')[0] || 'Utilizador',
    to: toList[0] || recipients[0] || '',
    toList,
    cc: ccList,
    recipients,
    subject,
    body: bodyText || subject,
    text,
    html,
    headers,
    messageId,
    inReplyTo,
    references,
    attachments,
    date: item.date || item.SentAtDate ? new Date(item.date || item.SentAtDate) : new Date(),
  };
};

/**
 * Escapa caracteres especiais HTML para prevenir XSS ou quebra de layout em emails.
 */
export const escapeHtml = (input = '') => {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Escapa HTML e converte quebras de linha em <br/> para renderização segura em emails.
 */
export const formatSafeHtmlText = (input = '') => {
  return escapeHtml(input).replace(/\r?\n/g, '<br/>');
};

export default {
  extractSingleEmail,
  extractEmailList,
  extractAllRecipientEmails,
  normalizeHeaders,
  extractTicketNumber,
  detectAutoReplyOrLoop,
  cleanEmailReplyBody,
  isSafeAttachment,
  normalizeInboundWebhookPayload,
  escapeHtml,
  formatSafeHtmlText,
};
