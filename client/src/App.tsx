import { useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  Clapperboard,
  LayoutDashboard,
  PlaySquare,
  Scissors,
  Settings,
  Upload,
} from 'lucide-react';
import type { PageKey } from './types';
import { DashboardPage } from './pages/DashboardPage';
import { AgentsPage } from './pages/AgentsPage';
import { PlannerPage } from './pages/PlannerPage';
import { StudioPage } from './pages/StudioPage';
import { EditorPage } from './pages/EditorPage';
import { PublishPage } from './pages/PublishPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

const NAV_ITEMS: { key: PageKey; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { key: 'agents', label: 'Agent Center', shortLabel: 'Agents', icon: Bot },
  { key: 'planner', label: 'Content Planner', shortLabel: 'Planner', icon: CalendarDays },
  { key: 'studio', label: 'Video Studio', shortLabel: 'Studio', icon: Clapperboard },
  { key: 'editor', label: 'Video Editor', shortLabel: 'Editor', icon: Scissors },
  { key: 'publish', label: 'YouTube Publish', shortLabel: 'Publish', icon: Upload },
  { key: 'analytics', label: 'Analytics & AI', shortLabel: 'Stats', icon: BarChart3 },
  { key: 'settings', label: 'Settings', shortLabel: 'Setup', icon: Settings },
];

export function App() {
  const [page, setPage] = useState<PageKey>('dashboard');
  const [editorProjectId, setEditorProjectId] = useState<string | null>(null);

  const activeNav = NAV_ITEMS.find((n) => n.key === page) ?? NAV_ITEMS[0];

  const handleOpenEditor = (projectId: string) => {
    setEditorProjectId(projectId);
    setPage('editor');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark">
            <PlaySquare size={18} />
          </div>
          <div className="brand-text">
            <h1>YouTubePilot AI</h1>
            <span>Creator Studio · Android</span>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              id={`nav-${key}`}
              className={`nav-item ${page === key ? 'active' : ''}`}
              onClick={() => setPage(key)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div>Capacitor Android Ready</div>
          <div className="mono" style={{ fontSize: 10.5 }}>Approval Gate: Enforced</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <h2>{activeNav.label}</h2>
          </div>
          <div className="topbar-actions">
            <span className="badge badge-neutral">Official APIs Only</span>
          </div>
        </header>

        <main className="page-content">
          {page === 'dashboard' && <DashboardPage onNavigate={setPage} />}
          {page === 'agents' && <AgentsPage />}
          {page === 'planner' && <PlannerPage />}
          {page === 'studio' && <StudioPage onOpenEditor={handleOpenEditor} onNavigate={setPage} />}
          {page === 'editor' && <EditorPage initialProjectId={editorProjectId} />}
          {page === 'publish' && <PublishPage />}
          {page === 'analytics' && <AnalyticsPage />}
          {page === 'settings' && <SettingsPage />}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.slice(0, 5).map(({ key, shortLabel, icon: Icon }) => (
          <button
            key={key}
            className={`bottom-nav-btn ${page === key ? 'active' : ''}`}
            onClick={() => setPage(key)}
          >
            <Icon size={18} />
            <span>{shortLabel}</span>
          </button>
        ))}
        <button
          className={`bottom-nav-btn ${page === 'publish' || page === 'analytics' || page === 'settings' ? 'active' : ''}`}
          onClick={() => setPage(page === 'publish' ? 'analytics' : page === 'analytics' ? 'settings' : 'publish')}
        >
          <Settings size={18} />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
