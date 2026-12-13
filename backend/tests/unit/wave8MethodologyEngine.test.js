import { expect } from 'chai';
import {
  getMethodologyBlueprint,
  calculateCriticalPath,
  calculateSprintBurndown,
  calculateVelocityHistory,
  calculateKanbanMetrics
} from '../../src/modules/projects/projectMethodologyService.js';

describe('Wave 8 (PMO Methodology Engine: Waterfall CPM, Scrum, Kanban, Hybrid)', () => {
  describe('getMethodologyBlueprint', () => {
    it('enables CPM/Baseline/Milestones for waterfall and Sprints/Backlog for scrum', () => {
      const wf = getMethodologyBlueprint('waterfall');
      expect(wf.features.ganttCpm).to.equal(true);
      expect(wf.features.baseline).to.equal(true);
      expect(wf.features.sprints).to.equal(false);

      const scrum = getMethodologyBlueprint('scrum');
      expect(scrum.features.sprints).to.equal(true);
      expect(scrum.features.storyPoints).to.equal(true);
      expect(scrum.features.ganttCpm).to.equal(false);

      const hybrid = getMethodologyBlueprint('hybrid');
      expect(hybrid.features.sprints).to.equal(true);
      expect(hybrid.features.ganttCpm).to.equal(true);
      expect(hybrid.features.wipLimits).to.equal(true);
    });
  });

  describe('calculateCriticalPath (CPM)', () => {
    it('identifies exact critical path and slack on a diamond dependency graph', () => {
      // A (3d) -> B (5d) -> D (2d)  = 10d (Critical!)
      // A (3d) -> C (2d) -> D (2d)  =  7d (Slack = 3d)
      const tasks = [
        { id: 'A', estimatedHours: 24 }, // 3d
        { id: 'B', estimatedHours: 40 }, // 5d
        { id: 'C', estimatedHours: 16 }, // 2d
        { id: 'D', estimatedHours: 16 }  // 2d
      ];
      const deps = [
        { taskId: 'B', dependsOnTaskId: 'A' },
        { taskId: 'C', dependsOnTaskId: 'A' },
        { taskId: 'D', dependsOnTaskId: 'B' },
        { taskId: 'D', dependsOnTaskId: 'C' }
      ];

      const result = calculateCriticalPath(tasks, deps);
      expect(result.projectDurationDays).to.equal(10);
      expect(result.criticalTaskIds).to.have.members(['A', 'B', 'D']);
      expect(result.nodes.C.isCritical).to.equal(false);
      expect(result.nodes.C.slack).to.equal(3);
    });
  });

  describe('Scrum Burndown & Velocity', () => {
    it('computes ideal and actual remaining points across sprint days', () => {
      const sprint = {
        id: 'sp-1',
        name: 'Sprint 1',
        status: 'completed',
        startDate: '2026-12-01',
        endDate: '2026-12-05'
      };
      const tasks = [
        { id: 't1', sprintId: 'sp-1', storyPoints: 5, status: 'done', completedAt: '2026-12-02T12:00:00Z' },
        { id: 't2', sprintId: 'sp-1', storyPoints: 5, status: 'todo', completedAt: null }
      ];

      const burndown = calculateSprintBurndown(sprint, tasks);
      expect(burndown).to.have.lengthOf(5);
      expect(burndown[0].ideal).to.equal(10);
      expect(burndown[burndown.length - 1].ideal).to.equal(0);
      expect(burndown[burndown.length - 1].actual).to.equal(5);

      const velocity = calculateVelocityHistory([sprint], tasks);
      expect(velocity[0].committedPoints).to.equal(10);
      expect(velocity[0].completedPoints).to.equal(5);
    });
  });

  describe('Kanban Flow Metrics & WIP Violations', () => {
    it('calculates Lead Time, Cycle Time, Throughput, Blocked count and WIP alerts', () => {
      const now = new Date('2026-12-13T12:00:00Z');
      const tasks = [
        {
          id: '1',
          status: 'done',
          createdAt: '2026-12-10T12:00:00Z',
          startedAt: '2026-12-11T12:00:00Z',
          completedAt: '2026-12-12T12:00:00Z' // Lead 48h, Cycle 24h
        },
        { id: '2', status: 'in_progress', isBlocked: true },
        { id: '3', status: 'in_progress', isBlocked: false },
        { id: '4', status: 'in_progress', isBlocked: false }
      ];

      const metrics = calculateKanbanMetrics(tasks, { in_progress: 2 }, now);
      expect(metrics.avgLeadTimeHours).to.equal(48);
      expect(metrics.avgCycleTimeHours).to.equal(24);
      expect(metrics.throughput7d).to.equal(1);
      expect(metrics.blockedCount).to.equal(1);
      expect(metrics.wipViolations).to.have.lengthOf(1);
      expect(metrics.wipViolations[0]).to.deep.equal({ column: 'in_progress', current: 3, limit: 2 });
    });
  });
});
