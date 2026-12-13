import dns from 'dns/promises';

const DEFAULT_DKIM_SELECTORS = [
  'resend',
  'mail',
  'default',
  'dkim',
  'google',
  's1',
  's2',
  'k1',
  'brevo',
];

/**
 * Extrai um domínio limpo a partir de um endereço de email ou domínio bruto.
 */
export const extractDomainFromEmail = (input) => {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim().toLowerCase();
  const angleMatch = trimmed.match(/<[^<>@]+@([^<>@\s]+)>/);
  if (angleMatch) return angleMatch[1].replace(/\.+$/, '');

  if (trimmed.includes('@')) {
    return trimmed.split('@').pop().replace(/\.+$/, '');
  }

  return trimmed.replace(/^https?:\/\//, '').split('/')[0].replace(/\.+$/, '');
};

/**
 * Avalia registos TXT para encontrar e classificar SPF (`v=spf1`).
 */
export const evaluateSpfRecord = (txtRecords = []) => {
  const flat = txtRecords.map((r) => (Array.isArray(r) ? r.join('') : String(r || ''))).filter(Boolean);
  const spfRecords = flat.filter((r) => /^v=spf1\b/i.test(r.trim()));

  if (spfRecords.length === 0) {
    return {
      status: 'missing',
      record: null,
      message: 'Nenhum registo SPF encontrado. Os emails podem cair em SPAM.',
      recommendation: 'Adicione um registo TXT no DNS: v=spf1 include:_spf.resend.com ~all (ou o include do seu provedor).',
    };
  }

  if (spfRecords.length > 1) {
    return {
      status: 'warning',
      record: spfRecords.join(' | '),
      message: `Encontrados ${spfRecords.length} registos SPF (o RFC 7208 permite apenas 1 registo v=spf1 por domínio).`,
      recommendation: 'Unifique todos os includes num único registo TXT v=spf1.',
    };
  }

  const record = spfRecords[0].trim();
  if (/\+all\b/i.test(record)) {
    return {
      status: 'warning',
      record,
      message: 'SPF configurado com "+all" (muito permissivo).',
      recommendation: 'Altere "+all" para "~all" ou "-all" para proteger o domínio contra spoofing.',
    };
  }

  return {
    status: 'ok',
    record,
    message: 'Registo SPF válido encontrado.',
    recommendation: null,
  };
};

/**
 * Avalia registos TXT de `_dmarc.<domain>`.
 */
export const evaluateDmarcRecord = (txtRecords = []) => {
  const flat = txtRecords.map((r) => (Array.isArray(r) ? r.join('') : String(r || ''))).filter(Boolean);
  const dmarc = flat.find((r) => /^v=DMARC1\b/i.test(r.trim()));

  if (!dmarc) {
    return {
      status: 'missing',
      record: null,
      policy: null,
      message: 'Registo DMARC não encontrado em _dmarc.',
      recommendation: 'Adicione um registo TXT em _dmarc.<dominio>: v=DMARC1; p=quarantine; rua=mailto:dmarc@<dominio>',
    };
  }

  const policyMatch = dmarc.match(/\bp\s*=\s*(none|quarantine|reject)\b/i);
  const policy = policyMatch ? policyMatch[1].toLowerCase() : 'none';

  if (policy === 'none') {
    return {
      status: 'warning',
      record: dmarc.trim(),
      policy,
      message: 'DMARC presente em modo monitorização (p=none).',
      recommendation: 'Após validar SPF e DKIM, evolua para p=quarantine ou p=reject.',
    };
  }

  return {
    status: 'ok',
    record: dmarc.trim(),
    policy,
    message: `DMARC ativo com política p=${policy}.`,
    recommendation: null,
  };
};

/**
 * Calcula o resumo global da saúde DNS do domínio.
 */
export const summarizeDnsDiagnostics = ({ domain, mx, spf, dkim, dmarc }) => {
  const checks = [mx.status, spf.status, dkim.status, dmarc.status];
  const okCount = checks.filter((s) => s === 'ok').length;
  const missingCritical = spf.status === 'missing' || dkim.status === 'missing';

  let overallStatus = 'healthy';
  if (missingCritical) {
    overallStatus = 'critical';
  } else if (okCount < 4) {
    overallStatus = 'warning';
  }

  return {
    domain,
    overallStatus,
    score: Math.round((okCount / 4) * 100),
    checkedAt: new Date().toISOString(),
    checks: { mx, spf, dkim, dmarc },
  };
};

/**
 * Executa diagnóstico DNS completo (MX, SPF, DKIM, DMARC) para um domínio ou endereço de email.
 */
export const checkEmailDnsHealth = async (emailOrDomain, { dkimSelector = '', resolver = dns } = {}) => {
  const domain = extractDomainFromEmail(emailOrDomain);

  if (!domain || !domain.includes('.')) {
    throw new Error('Domínio inválido para verificação DNS');
  }

  // 1. MX
  let mx;
  try {
    const mxRecords = await resolver.resolveMx(domain);
    const sorted = [...mxRecords].sort((a, b) => a.priority - b.priority);
    mx =
      sorted.length > 0
        ? {
            status: 'ok',
            records: sorted.map((r) => `${r.priority} ${r.exchange}`),
            message: `${sorted.length} registo(s) MX encontrado(s).`,
            recommendation: null,
          }
        : {
            status: 'missing',
            records: [],
            message: 'Nenhum registo MX encontrado para o domínio.',
            recommendation: 'Configure registos MX no DNS para receber respostas de email.',
          };
  } catch {
    mx = {
      status: 'missing',
      records: [],
      message: 'Nenhum registo MX encontrado para o domínio.',
      recommendation: 'Configure registos MX se pretende receber emails neste domínio.',
    };
  }

  // 2. SPF
  let spf;
  try {
    const txtRecords = await resolver.resolveTxt(domain);
    spf = evaluateSpfRecord(txtRecords);
  } catch {
    spf = evaluateSpfRecord([]);
  }

  // 3. DMARC
  let dmarc;
  try {
    const dmarcTxt = await resolver.resolveTxt(`_dmarc.${domain}`);
    dmarc = evaluateDmarcRecord(dmarcTxt);
  } catch {
    dmarc = evaluateDmarcRecord([]);
  }

  // 4. DKIM (testa seletor informado + seletores populares em paralelo)
  const selectorsToCheck = dkimSelector
    ? [dkimSelector.trim(), ...DEFAULT_DKIM_SELECTORS.filter((s) => s !== dkimSelector.trim())]
    : DEFAULT_DKIM_SELECTORS;

  const dkimMatches = [];
  await Promise.all(
    selectorsToCheck.map(async (selector) => {
      const host = `${selector}._domainkey.${domain}`;
      try {
        const records = await resolver.resolveTxt(host);
        const joined = records.map((r) => (Array.isArray(r) ? r.join('') : String(r))).join(' ');
        if (/v=DKIM1|p=/i.test(joined)) {
          dkimMatches.push({ selector, host, record: joined.slice(0, 180) });
        }
      } catch {
        // Também aceitar CNAME (comum em Brevo / Resend / SendGrid)
        try {
          const cnames = await resolver.resolveCname(host);
          if (Array.isArray(cnames) && cnames.length > 0) {
            dkimMatches.push({ selector, host, record: `CNAME -> ${cnames[0]}` });
          }
        } catch {
          // Seletor não encontrado
        }
      }
    })
  );

  const dkim =
    dkimMatches.length > 0
      ? {
          status: 'ok',
          selectorsFound: dkimMatches,
          message: `DKIM encontrado (${dkimMatches.map((m) => m.selector).join(', ')}).`,
          recommendation: null,
        }
      : {
          status: 'missing',
          selectorsFound: [],
          message: 'Nenhum registo DKIM detetado nos seletores comuns.',
          recommendation:
            'Verifique o domínio no painel do seu provedor (Resend/Brevo/Titan) e publique os registos TXT/CNAME de DKIM.',
        };

  return summarizeDnsDiagnostics({ domain, mx, spf, dkim, dmarc });
};

export default {
  extractDomainFromEmail,
  evaluateSpfRecord,
  evaluateDmarcRecord,
  summarizeDnsDiagnostics,
  checkEmailDnsHealth,
};
