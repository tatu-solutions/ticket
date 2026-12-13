import os from 'os';
import fs from 'fs';
import path from 'path';
import { Op } from 'sequelize';
import mongoose from 'mongoose';
import { sequelize } from '../../config/database.js';
import {
  Organization,
  OrganizationUser,
  Client,
  ClientUser,
  Ticket,
  Subscription,
  Plan
} from '../models/index.js';
import logger from '../../config/logger.js';

const resolvePeriodStartDate = (period = '30days') => {
  const now = new Date();
  const map = {
    '7days': 7,
    '30days': 30,
    '90days': 90,
    '365days': 365
  };
  const days = map[period] || 30;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
};

// GET /api/provider/reports/financial
export const getFinancialReports = async (req, res, next) => {
  try {
    const { period = '30days' } = req.query;
    const startDate = resolvePeriodStartDate(period);

    const subscriptions = await Subscription.findAll({
      include: [
        { model: Plan, as: 'plan', attributes: ['id', 'name', 'displayName', 'monthlyPrice', 'currency'] },
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'slug'] }
      ]
    });

    const activeSubs = subscriptions.filter(s => s.status === 'active');
    const trialSubs = subscriptions.filter(s => s.status === 'trial');
    const pastDueSubs = subscriptions.filter(s => s.status === 'past_due');
    const cancelledSubs = subscriptions.filter(s => s.status === 'cancelled');

    const mrr = activeSubs.reduce((sum, s) => sum + (Number(s.plan?.monthlyPrice) || 0), 0);
    const arr = mrr * 12;

    const byPlanMap = new Map();
    for (const sub of subscriptions) {
      const planName = sub.plan?.displayName || sub.plan?.name || 'Sem Plano';
      const entry = byPlanMap.get(planName) || { plan: planName, count: 0, active: 0, revenue: 0 };
      entry.count += 1;
      if (sub.status === 'active') {
        entry.active += 1;
        entry.revenue += Number(sub.plan?.monthlyPrice) || 0;
      }
      byPlanMap.set(planName, entry);
    }

    const recentSubs = subscriptions.filter(s => new Date(s.createdAt) >= startDate).length;

    res.json({
      success: true,
      period,
      summary: {
        mrr,
        arr,
        totalSubscriptions: subscriptions.length,
        activeSubscriptions: activeSubs.length,
        trialSubscriptions: trialSubs.length,
        pastDueSubscriptions: pastDueSubs.length,
        cancelledSubscriptions: cancelledSubs.length,
        newSubscriptionsInPeriod: recentSubs,
        churnRate: subscriptions.length > 0 ? Number(((cancelledSubs.length / subscriptions.length) * 100).toFixed(2)) : 0
      },
      byPlan: Array.from(byPlanMap.values()),
      generatedAt: new Date().toISOString()
    });
  } catch (err) {
    logger.error('Erro em getFinancialReports:', err);
    next(err);
  }
};

// GET /api/provider/reports/usage
export const getUsageReports = async (req, res, next) => {
  try {
    const { period = '30days' } = req.query;
    const startDate = resolvePeriodStartDate(period);

    const [
      totalTenants,
      activeTenants,
      totalOrgUsers,
      totalClients,
      totalClientUsers,
      totalTickets,
      ticketsInPeriod
    ] = await Promise.all([
      Organization.count({ where: { type: 'tenant' } }),
      Organization.count({ where: { type: 'tenant', isActive: true } }),
      OrganizationUser.count({ where: { isActive: true } }),
      Client.count(),
      ClientUser.count({ where: { isActive: true } }),
      Ticket.count(),
      Ticket.count({ where: { createdAt: { [Op.gte]: startDate } } })
    ]);

    res.json({
      success: true,
      period,
      summary: {
        totalTenants,
        activeTenants,
        totalOrgUsers,
        totalClients,
        totalClientUsers,
        totalUsers: totalOrgUsers + totalClientUsers,
        totalTickets,
        ticketsInPeriod
      },
      generatedAt: new Date().toISOString()
    });
  } catch (err) {
    logger.error('Erro em getUsageReports:', err);
    next(err);
  }
};

// GET /api/provider/reports/support
export const getSupportReports = async (req, res, next) => {
  try {
    const { period = '30days' } = req.query;
    const startDate = resolvePeriodStartDate(period);

    const [total, open, resolved, closed, inPeriod] = await Promise.all([
      Ticket.count(),
      Ticket.count({ where: { status: { [Op.in]: ['novo', 'em_progresso', 'aguardando_cliente'] } } }),
      Ticket.count({ where: { status: 'resolvido' } }),
      Ticket.count({ where: { status: 'fechado' } }),
      Ticket.count({ where: { createdAt: { [Op.gte]: startDate } } })
    ]);

    const resolutionRate = total > 0 ? Number((((resolved + closed) / total) * 100).toFixed(2)) : 0;

    res.json({
      success: true,
      period,
      summary: {
        totalTickets: total,
        openTickets: open,
        resolvedTickets: resolved,
        closedTickets: closed,
        ticketsInPeriod: inPeriod,
        resolutionRate
      },
      generatedAt: new Date().toISOString()
    });
  } catch (err) {
    logger.error('Erro em getSupportReports:', err);
    next(err);
  }
};

// GET /api/provider/monitoring/status
export const getSystemStatus = async (req, res, next) => {
  try {
    let postgresOk = false;
    let postgresLatencyMs = null;
    try {
      const start = Date.now();
      await sequelize.authenticate();
      postgresLatencyMs = Date.now() - start;
      postgresOk = true;
    } catch {
      postgresOk = false;
    }

    const mongoOk = mongoose.connection.readyState === 1;
    const services = [
      {
        name: 'PostgreSQL',
        status: postgresOk ? 'operational' : 'down',
        latencyMs: postgresLatencyMs
      },
      {
        name: 'MongoDB (Audit Logs)',
        status: mongoOk ? 'operational' : 'degraded'
      },
      {
        name: 'API Backend (Node.js)',
        status: 'operational',
        uptimeSeconds: Math.floor(process.uptime())
      }
    ];

    res.json({
      success: true,
      overallStatus: postgresOk ? (mongoOk ? 'operational' : 'degraded') : 'down',
      services,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    logger.error('Erro em getSystemStatus:', err);
    next(err);
  }
};

// GET /api/provider/monitoring/performance
export const getPerformanceMetrics = async (req, res, next) => {
  try {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();

    res.json({
      success: true,
      metrics: {
        processUptimeSeconds: Math.floor(process.uptime()),
        systemUptimeSeconds: Math.floor(os.uptime()),
        cpuCount: os.cpus().length,
        loadAverage: os.loadavg(),
        memory: {
          rssMB: Math.round(mem.rss / 1024 / 1024),
          heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
          heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
          systemTotalMB: Math.round(totalMem / 1024 / 1024),
          systemFreeMB: Math.round(freeMem / 1024 / 1024),
          systemUsedPercent: Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1))
        },
        nodeVersion: process.version
      },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    logger.error('Erro em getPerformanceMetrics:', err);
    next(err);
  }
};

// GET /api/provider/monitoring/logs
export const getSystemLogs = async (req, res, next) => {
  try {
    const { level = 'all', limit = 100 } = req.query;
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const logFile = level === 'error'
      ? path.resolve(process.cwd(), 'logs/error.log')
      : path.resolve(process.cwd(), 'logs/combined.log');

    let logs = [];
    if (fs.existsSync(logFile)) {
      const raw = fs.readFileSync(logFile, 'utf8');
      const lines = raw.trim().split(/\r?\n/).filter(Boolean);
      const slice = lines.slice(-safeLimit).reverse();
      logs = slice.map((line, idx) => {
        try {
          const parsed = JSON.parse(line);
          return {
            id: idx + 1,
            timestamp: parsed.timestamp || new Date().toISOString(),
            level: parsed.level || 'info',
            message: parsed.message || line,
            service: parsed.service || 't-desk-backend'
          };
        } catch {
          return {
            id: idx + 1,
            timestamp: new Date().toISOString(),
            level: 'info',
            message: line,
            service: 't-desk-backend'
          };
        }
      });

      if (level !== 'all') {
        logs = logs.filter(l => l.level === level);
      }
    }

    res.json({
      success: true,
      logs,
      total: logs.length
    });
  } catch (err) {
    logger.error('Erro em getSystemLogs:', err);
    next(err);
  }
};
