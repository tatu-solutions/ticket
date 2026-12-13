import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { computeNextProjectCode } from '../../src/modules/projects/projectModel.js';
import { calculateTasksProgress } from '../../src/modules/projects/projectTaskModel.js';
import {
  mapTicketPriorityToTaskPriority,
  computeProgressForKanbanStatus
} from '../../src/modules/projects/projectController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Wave 7 (Projects Core Fixes & Ticket <-> Project Integration)', () => {
  describe('computeNextProjectCode (numerical ordering past PRJ-999)', () => {
    it('starts at PRJ-001 when organization has no projects', () => {
      expect(computeNextProjectCode([])).to.equal('PRJ-001');
    });

    it('generates PRJ-1000 after PRJ-999 and PRJ-1001 after PRJ-1000 without collision', () => {
      expect(computeNextProjectCode(['PRJ-001', 'PRJ-099', 'PRJ-999'])).to.equal('PRJ-1000');
      expect(computeNextProjectCode(['PRJ-999', 'PRJ-1000'])).to.equal('PRJ-1001');
    });
  });

  describe('calculateTasksProgress (weighted progress respecting partial task progress)', () => {
    it('returns 0 for empty list', () => {
      expect(calculateTasksProgress([])).to.equal(0);
    });

    it('weights progress across all tasks instead of unweighted phase average', () => {
      const tasks = [
        { status: 'done', progress: 0 },
        { status: 'in_progress', progress: 50 },
        { status: 'todo', progress: 0 },
        { status: 'todo', progress: 0 }
      ];
      // (100 + 50 + 0 + 0) / 4 = 37.5 -> 38
      expect(calculateTasksProgress(tasks)).to.equal(38);
    });
  });

  describe('Kanban moveTask status -> progress synchronization', () => {
    it('syncs progress cleanly across todo, in_progress, in_review, done', () => {
      expect(computeProgressForKanbanStatus(60, 'todo')).to.equal(0);
      expect(computeProgressForKanbanStatus(0, 'in_progress')).to.equal(25);
      expect(computeProgressForKanbanStatus(50, 'in_progress')).to.equal(50);
      expect(computeProgressForKanbanStatus(25, 'in_review')).to.equal(75);
      expect(computeProgressForKanbanStatus(10, 'done')).to.equal(100);
    });
  });

  describe('Ticket -> Task priority mapping & convert-to-task route', () => {
    it('maps Portuguese and English ticket priorities accurately', () => {
      expect(mapTicketPriorityToTaskPriority('baixa')).to.equal('low');
      expect(mapTicketPriorityToTaskPriority('media')).to.equal('medium');
      expect(mapTicketPriorityToTaskPriority('alta')).to.equal('high');
      expect(mapTicketPriorityToTaskPriority('urgente')).to.equal('critical');
    });

    it('registers POST /:id/tickets/:ticketId/convert-to-task in projectRoutes.js', () => {
      const routes = fs.readFileSync(
        path.resolve(__dirname, '../../src/modules/projects/projectRoutes.js'),
        'utf8'
      );
      expect(routes).to.include("'/:id/tickets/:ticketId/convert-to-task'");
    });
  });
});
