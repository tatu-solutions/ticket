/**
 * Motor de Regras Automáticas de Triagem para Emails Recebidos.
 * Permite encaminhar por palavras-chave no assunto/corpo ou domínio do remetente,
 * ajustando prioridade, unidade organizacional e tags.
 */

const VALID_PRIORITIES = new Set(['baixa', 'media', 'alta', 'urgente']);

const splitTerms = (input) => {
  if (Array.isArray(input)) {
    return input.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
  }
  if (typeof input === 'string') {
    return input
      .split(/[,;\n]/)
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
};

/**
 * Sanitiza lista de regras antes de gravar em Organization.settings.emailTriageRules.
 */
export const sanitizeTriageRules = (rules = []) => {
  if (!Array.isArray(rules)) return [];

  return rules
    .filter((r) => r && typeof r === 'object' && String(r.name || '').trim())
    .slice(0, 50)
    .map((r, index) => ({
      id: String(r.id || `rule-${Date.now()}-${index}`),
      name: String(r.name).trim().slice(0, 120),
      isActive: r.isActive !== false,
      matchMode: r.matchMode === 'all' ? 'all' : 'any', // 'any' (OU) | 'all' (E)
      conditions: {
        subjectContains: splitTerms(r.conditions?.subjectContains ?? r.subjectContains),
        bodyContains: splitTerms(r.conditions?.bodyContains ?? r.bodyContains),
        senderDomain: splitTerms(r.conditions?.senderDomain ?? r.senderDomain),
      },
      actions: {
        priority: VALID_PRIORITIES.has(r.actions?.priority ?? r.priority)
          ? (r.actions?.priority ?? r.priority)
          : null,
        directionId: (r.actions?.directionId ?? r.directionId) || null,
        departmentId: (r.actions?.departmentId ?? r.departmentId) || null,
        sectionId: (r.actions?.sectionId ?? r.sectionId) || null,
        tags: splitTerms(r.actions?.tags ?? r.tags).slice(0, 10),
      },
    }));
};

/**
 * Avalia regras de triagem contra um email recebido e retorna as ações da primeira regra correspondente.
 */
export const evaluateTriageRules = (rules = [], email = {}) => {
  if (!Array.isArray(rules) || rules.length === 0) return null;

  const subject = String(email.subject || '').toLowerCase();
  const body = String(email.body || email.text || '').toLowerCase();
  const fromEmail = String(email.from || '').toLowerCase();
  const senderDomain = fromEmail.includes('@') ? fromEmail.split('@')[1] : '';

  for (const rule of rules) {
    if (!rule || rule.isActive === false) continue;

    const cond = rule.conditions || {};
    const subjectTerms = splitTerms(cond.subjectContains);
    const bodyTerms = splitTerms(cond.bodyContains);
    const domainTerms = splitTerms(cond.senderDomain);

    const checks = [];
    if (subjectTerms.length > 0) {
      checks.push(subjectTerms.some((term) => subject.includes(term)));
    }
    if (bodyTerms.length > 0) {
      checks.push(bodyTerms.some((term) => body.includes(term)));
    }
    if (domainTerms.length > 0) {
      checks.push(Boolean(senderDomain) && domainTerms.some((d) => senderDomain === d || senderDomain.endsWith(`.${d}`)));
    }

    if (checks.length === 0) continue;

    const matched = rule.matchMode === 'all' ? checks.every(Boolean) : checks.some(Boolean);
    if (matched) {
      return {
        matchedRuleId: rule.id,
        matchedRuleName: rule.name,
        actions: rule.actions || {},
      };
    }
  }

  return null;
};

export default {
  sanitizeTriageRules,
  evaluateTriageRules,
};
