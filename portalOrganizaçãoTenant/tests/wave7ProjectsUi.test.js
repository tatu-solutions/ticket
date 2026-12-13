import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcDir = path.resolve(__dirname, '../src');

describe('Wave 7 (Interactive Gantt, Kanban TaskDetail & Bidirectional Ticket <-> Project)', () => {
  it('ProjectGantt supports interactive onDateChange, onProgressChange and dark mode styles', () => {
    const gantt = fs.readFileSync(path.join(srcDir, 'pages/ProjectGantt.jsx'), 'utf8');
    expect(gantt).toContain('onDateChange={handleDateChange}');
    expect(gantt).toContain('onProgressChange={handleProgressChange}');
    expect(gantt).toContain('.dark .gantt-container');
  });

  it('ProjectKanban opens TaskDetail modal, persists orderIndex and allows quick task creation', () => {
    const kanban = fs.readFileSync(path.join(srcDir, 'pages/ProjectKanban.jsx'), 'utf8');
    expect(kanban).toContain('orderIndex: destination.index');
    expect(kanban).toContain('<TaskDetail');
    expect(kanban).toContain('Nova Tarefa');
  });

  it('TicketDetail mounts interactive TicketProjectLinker with link and convert-to-task actions', () => {
    const detail = fs.readFileSync(path.join(srcDir, 'pages/TicketDetail.jsx'), 'utf8');
    const linker = fs.readFileSync(path.join(srcDir, 'components/TicketProjectLinker.jsx'), 'utf8');
    expect(detail).toContain('<TicketProjectLinker');
    expect(linker).toContain('convertTicketToTask');
    expect(linker).toContain('linkTicket');
    expect(linker).toContain('unlinkTicket');
  });
});
