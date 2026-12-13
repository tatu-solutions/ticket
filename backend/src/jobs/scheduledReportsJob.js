import cron from 'node-cron';
import { Op } from 'sequelize';
import ScheduledReport from '../modules/itsm/scheduledReportModel.js';
import { Organization, Ticket, Project } from '../modules/models/index.js';
import {
  ensureItsmEnterpriseSchema,
  computeNextScheduledRun,
  renderScheduledReportHtml
} from '../modules/itsm/itsmEnterpriseService.js';
import { sendTenantEmail } from '../services/tenantEmailService.js';
import logger from '../config/logger.js';

let scheduledReportsCronJob = null;

/**
 * Compila métricas reais da organização conforme o tipo de relatório agendado.
 */
export const compileScheduledReportStats = async (organizationId, reportType) => {
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  if (reportType === 'projects_status') {
    const projects = await Project.findAll({
      where: { organizationId, archivedAt: null },
      attributes: ['status', 'progress']
    });
    const avgProgress = projects.length > 0
      ? Math.round(projects.reduce((s, p) => s + (Number(p.progress) || 0), 0) / projects.length)
      : 0;
    return {
      'Total de Projetos Ativos': projects.filter((p) => !['completed', 'cancelled'].includes(p.status)).length,
      'Projetos em Progresso': projects.filter((p) => p.status === 'in_progress').length,
      'Projetos Concluídos': projects.filter((p) => p.status === 'completed').length,
      'Progresso Médio do Portfólio': `${avgProgress}%`
    };
  }

  const tickets = await Ticket.findAll({
    where: { organizationId, createdAt: { [Op.gte]: since30d } },
    attributes: ['status', 'priority', 'slaResponseStatus', 'slaResolutionStatus', 'assigneeId']
  });

  if (reportType === 'sla_compliance') {
    const total = tickets.length;
    const respViol = tickets.filter((t) => t.slaResponseStatus === 'violated').length;
    const resViol = tickets.filter((t) => t.slaResolutionStatus === 'violated').length;
    const compliancePct = total > 0 ? Math.round(((total - resViol) / total) * 100) : 100;
    return {
      'Tickets Avaliados (30d)': total,
      'Violações 1ª Resposta': respViol,
      'Violações de Resolução': resViol,
      'Taxa de Cumprimento SLA': `${compliancePct}%`
    };
  }

  if (reportType === 'agent_performance') {
    const resolved = tickets.filter((t) => ['resolvido', 'fechado'].includes(t.status)).length;
    const assigned = tickets.filter((t) => Boolean(t.assigneeId)).length;
    const unassigned = tickets.length - assigned;
    return {
      'Tickets Criados (30d)': tickets.length,
      'Tickets Atribuídos': assigned,
      'Tickets por Atribuir': unassigned,
      'Tickets Resolvidos / Fechados': resolved
    };
  }

  // Default: tickets_summary
  return {
    'Novos Tickets (30d)': tickets.length,
    'Em Progresso': tickets.filter((t) => t.status === 'em_progresso').length,
    'Aguardando Cliente': tickets.filter((t) => t.status === 'aguardando_cliente').length,
    'Resolvidos / Fechados': tickets.filter((t) => ['resolvido', 'fechado'].includes(t.status)).length,
    'Prioridade Urgente / Crítica': tickets.filter((t) => ['urgente', 'critica', 'critical'].includes(String(t.priority || '').toLowerCase())).length
  };
};

/**
 * Executa e envia um relatório agendado específico por email.
 */
export const dispatchScheduledReport = async (report) => {
  const organization = await Organization.findByPk(report.organizationId, {
    attributes: ['id', 'name']
  });

  const recipients = Array.isArray(report.recipients)
    ? report.recipients.map((e) => String(e || '').trim()).filter((e) => e.includes('@'))
    : [];

  if (recipients.length === 0) {
    throw new Error('Nenhum destinatário válido configurado neste relatório agendado');
  }

  const stats = await compileScheduledReportStats(report.organizationId, report.reportType);
  const html = renderScheduledReportHtml({
    organizationName: organization?.name || 'T-Desk',
    reportName: report.name,
    reportType: report.reportType,
    stats
  });

  let sentCount = 0;
  for (const to of recipients) {
    await sendTenantEmail({
      organizationId: report.organizationId,
      to,
      subject: `[T-Desk] Relatório Agendado: ${report.name}`,
      html,
      eventType: 'scheduled_report'
    });
    sentCount += 1;
  }

  const now = new Date();
  await report.update({
    lastRunAt: now,
    nextRunAt: computeNextScheduledRun(report, now),
    lastError: null
  });

  return { sentCount, stats };
};

export const runDueScheduledReports = async () => {
  try {
    await ensureItsmEnterpriseSchema();
    const now = new Date();
    const dueReports = await ScheduledReport.findAll({
      where: {
        isActive: true,
        nextRunAt: { [Op.lte]: now }
      }
    });

    for (const report of dueReports) {
      try {
        await dispatchScheduledReport(report);
        logger.info(`📧 Relatório agendado "${report.name}" enviado com sucesso`);
      } catch (err) {
        logger.error(`❌ Falha ao enviar relatório agendado ${report.id}:`, err.message);
        await report.update({
          lastError: err.message,
          nextRunAt: computeNextScheduledRun(report, now)
        });
      }
    }
  } catch (err) {
    logger.warn('⚠️ Verificação de relatórios agendados falhou:', err.message);
  }
};

export const startScheduledReportsJob = () => {
  if (scheduledReportsCronJob) return scheduledReportsCronJob;
  scheduledReportsCronJob = cron.schedule('0 * * * *', async () => {
    await runDueScheduledReports();
  });
  logger.info('✅ Job de relatórios agendados iniciado (verificação horária)');
  return scheduledReportsCronJob;
};

export default {
  compileScheduledReportStats,
  dispatchScheduledReport,
  runDueScheduledReports,
  startScheduledReportsJob
};
