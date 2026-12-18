import { useCallback, useEffect, useState } from 'react';
import { BuilderWorkspace } from './components/BuilderWorkspace';
import { Part3DInspector } from './components/Part3DInspector';
import { PartsCatalogView } from './components/PartsCatalogView';
import { PartsListView } from './components/PartsListView';
import { ProjectsGallery } from './components/ProjectsGallery';
import { TECHNIC_PROJECTS } from './data/projects';
import type { AppView, TechnicColorId, TechnicPartDefinition } from './types/technic';

const STORAGE_STEPS_KEY = 'atelier_technic_completed_steps_v1';
const STORAGE_BOM_KEY = 'atelier_technic_checked_bom_v1';

function loadStoredRecord<T>(key: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('projects');
  const [activeProjectId, setActiveProjectId] = useState<string>(TECHNIC_PROJECTS[0].id);
  const [stepByProject, setStepByProject] = useState<Record<string, number>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<string, number[]>>(() =>
    loadStoredRecord<number[]>(STORAGE_STEPS_KEY)
  );
  const [checkedBom, setCheckedBom] = useState<Record<string, string[]>>(() =>
    loadStoredRecord<string[]>(STORAGE_BOM_KEY)
  );
  const [inspectedPart, setInspectedPart] = useState<{
    part: TechnicPartDefinition;
    color: TechnicColorId;
  } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_STEPS_KEY, JSON.stringify(completedSteps));
    } catch {
      // Ignore quota errors
    }
  }, [completedSteps]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_BOM_KEY, JSON.stringify(checkedBom));
    } catch {
      // Ignore quota errors
    }
  }, [checkedBom]);

  const activeProject =
    TECHNIC_PROJECTS.find((p) => p.id === activeProjectId) ?? TECHNIC_PROJECTS[0];
  const currentStep = stepByProject[activeProject.id] ?? 1;

  const handleStartBuild = useCallback((projectId: string, step?: number) => {
    setActiveProjectId(projectId);
    if (typeof step === 'number') {
      setStepByProject((prev) => ({ ...prev, [projectId]: step }));
    }
    setActiveView('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleViewPartsList = useCallback((projectId: string) => {
    setActiveProjectId(projectId);
    setActiveView('parts-list');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStepChange = useCallback(
    (step: number) => {
      setStepByProject((prev) => ({ ...prev, [activeProject.id]: step }));
    },
    [activeProject.id]
  );

  const handleToggleStepComplete = useCallback((projectId: string, stepNumber: number) => {
    setCompletedSteps((prev) => {
      const current = prev[projectId] ?? [];
      const next = current.includes(stepNumber)
        ? current.filter((n) => n !== stepNumber)
        : [...current, stepNumber].sort((a, b) => a - b);
      return { ...prev, [projectId]: next };
    });
  }, []);

  const handleToggleBomKey = useCallback((projectId: string, bomKey: string) => {
    setCheckedBom((prev) => {
      const current = prev[projectId] ?? [];
      const next = current.includes(bomKey)
        ? current.filter((k) => k !== bomKey)
        : [...current, bomKey];
      return { ...prev, [projectId]: next };
    });
  }, []);

  const handleResetBom = useCallback((projectId: string) => {
    setCheckedBom((prev) => ({ ...prev, [projectId]: [] }));
  }, []);

  const handleCheckAllBom = useCallback((projectId: string, allKeys: string[]) => {
    setCheckedBom((prev) => ({ ...prev, [projectId]: allKeys }));
  }, []);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'projects', label: 'Projets' },
    { id: 'builder', label: 'Guide 3D' },
    { id: 'catalog', label: 'Catalogue' },
    { id: 'parts-list', label: 'Liste de pièces' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6F8] text-[#111827]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('projects')}
            className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 hover:text-[#E85D04] transition-colors"
          >
            Atelier Technic
          </button>

          {/* Zone 2: 4 Clean Single-Line Text Nav Links */}
          <nav
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
            aria-label="Navigation principale"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-slate-950 border-[#E85D04]'
                      : 'text-slate-600 border-transparent hover:text-slate-950 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('builder')}
              className="px-4 py-2 rounded-lg bg-[#E85D04] text-white text-xs font-medium hover:bg-[#cf5103] transition-colors whitespace-nowrap shrink-0"
            >
              Ouvrir l’atelier
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeView === 'projects' && (
          <ProjectsGallery
            activeProjectId={activeProject.id}
            completedSteps={completedSteps}
            onStartBuild={handleStartBuild}
            onViewPartsList={handleViewPartsList}
            onOpenCatalog={() => setActiveView('catalog')}
          />
        )}

        {activeView === 'builder' && (
          <BuilderWorkspace
            project={activeProject}
            currentStep={currentStep}
            completedSteps={completedSteps[activeProject.id] ?? []}
            onSelectProject={(projectId) => setActiveProjectId(projectId)}
            onStepChange={handleStepChange}
            onToggleStepComplete={handleToggleStepComplete}
            onInspectPart={(part, color) => setInspectedPart({ part, color })}
            onOpenPartsList={handleViewPartsList}
          />
        )}

        {activeView === 'catalog' && (
          <PartsCatalogView
            onInspectPart={(part, color) => setInspectedPart({ part, color })}
          />
        )}

        {activeView === 'parts-list' && (
          <PartsListView
            project={activeProject}
            checkedBomKeys={checkedBom[activeProject.id] ?? []}
            onSelectProject={(projectId) => setActiveProjectId(projectId)}
            onToggleBomKey={handleToggleBomKey}
            onResetBom={handleResetBom}
            onCheckAllBom={handleCheckAllBom}
            onInspectPart={(part, color) => setInspectedPart({ part, color })}
            onStartBuild={handleStartBuild}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-[1400px] mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>Atelier Technic · Plans mécaniques et visualiseur 3D interactif</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('projects')}
              className="hover:text-slate-900 transition-colors"
            >
              Projets
            </button>
            <button
              type="button"
              onClick={() => setActiveView('catalog')}
              className="hover:text-slate-900 transition-colors"
            >
              Catalogue
            </button>
            <button
              type="button"
              onClick={() => setActiveView('parts-list')}
              className="hover:text-slate-900 transition-colors"
            >
              Listes de pièces
            </button>
          </div>
        </div>
      </footer>

      {/* Global Interactive 3D Single-Part Inspector Modal */}
      {inspectedPart && (
        <Part3DInspector
          part={inspectedPart.part}
          initialColor={inspectedPart.color}
          onClose={() => setInspectedPart(null)}
          onOpenProject={(projectId) => handleStartBuild(projectId)}
        />
      )}
    </div>
  );
}
