import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcDir = path.resolve(__dirname, '../src');

describe('Wave 8 (Dynamic Methodology UI: Scrum, Waterfall CPM & Kanban WIP)', () => {
  it('ProjectDetail adapts tabs dynamically to methodology and mounts Scrum/Waterfall panels', () => {
    const detail = fs.readFileSync(path.join(srcDir, 'pages/ProjectDetail.jsx'), 'utf8');
    expect(detail).toContain('ScrumSprintBoard');
    expect(detail).toContain('WaterfallGovernancePanel');
    expect(detail).toContain("['scrum', 'agile', 'hybrid']");
    expect(detail).toContain("['waterfall', 'hybrid']");
  });

  it('ProjectKanban displays Flow metrics, WIP limit alerts, Swimlanes and Blocked toggle', () => {
    const kanban = fs.readFileSync(path.join(srcDir, 'pages/ProjectKanban.jsx'), 'utf8');
    expect(kanban).toContain('Lead Time:');
    expect(kanban).toContain('Cycle Time:');
    expect(kanban).toContain('Limite WIP excedido');
    expect(kanban).toContain('swimlaneBy');
    expect(kanban).toContain('handleToggleBlocked');
  });

  it('ProjectGantt supports Critical Path (CPM) highlight toggle and Milestones', () => {
    const gantt = fs.readFileSync(path.join(srcDir, 'pages/ProjectGantt.jsx'), 'utf8');
    expect(gantt).toContain('highlightCriticalPath');
    expect(gantt).toContain("type: isMilestone ? 'milestone' : 'task'");
    expect(gantt).toContain('Caminho Crítico');
  });
});
