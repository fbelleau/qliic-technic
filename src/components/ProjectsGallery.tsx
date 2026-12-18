import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, ListChecks } from 'lucide-react';
import { PARTS_CATALOG } from '../data/partsCatalog';
import { getProjectTotalParts, TECHNIC_PROJECTS } from '../data/projects';
import { StepThumbnail } from './Thumbnails';
import type { DifficultyLevel, TechnicProject } from '../types/technic';

interface ProjectsGalleryProps {
  activeProjectId: string;
  completedSteps: Record<string, number[]>;
  onStartBuild: (projectId: string, step?: number) => void;
  onViewPartsList: (projectId: string) => void;
  onOpenCatalog: () => void;
}

type GalleryFilter = 'all' | 'under30' | DifficultyLevel;

const DIFFICULTY_FILTERS: { id: GalleryFilter; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'under30', label: '< 30 pièces' },
  { id: 'Débutant', label: 'Débutant' },
  { id: 'Intermédiaire', label: 'Intermédiaire' },
  { id: 'Avancé', label: 'Avancé' },
];

export const ProjectsGallery: React.FC<ProjectsGalleryProps> = ({
  activeProjectId,
  completedSteps,
  onStartBuild,
  onViewPartsList,
  onOpenCatalog,
}) => {
  const [difficultyFilter, setDifficultyFilter] = useState<GalleryFilter>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const featuredProject: TechnicProject =
    TECHNIC_PROJECTS.find((p) => p.id === activeProjectId) ?? TECHNIC_PROJECTS[0];

  const filteredProjects = useMemo(() => {
    if (difficultyFilter === 'all') return TECHNIC_PROJECTS;
    if (difficultyFilter === 'under30') {
      return TECHNIC_PROJECTS.filter((p) => getProjectTotalParts(p) < 30);
    }
    return TECHNIC_PROJECTS.filter((p) => p.difficulty === difficultyFilter);
  }, [difficultyFilter]);

  const totalStepsAcrossAll = useMemo(
    () => TECHNIC_PROJECTS.reduce((acc, p) => acc + p.steps.length, 0),
    []
  );

  const totalCompletedCount = useMemo(() => {
    return Object.values(completedSteps).reduce((acc, arr) => acc + arr.length, 0);
  }, [completedSteps]);

  const featuredPartsCount = getProjectTotalParts(featuredProject);
  const featuredDoneSteps = completedSteps[featuredProject.id]?.length ?? 0;

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-12">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8">
          <div>
            <p className="font-mono text-xs text-slate-500">
              Modèle vedette · {featuredProject.code} · {featuredProject.category}
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950 leading-[1.12]">
              Concevez et assemblez vos modèles Technic en 3D
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-[54ch]">
              Chaque projet inclut son inventaire complet de pièces, un visualiseur 3D interactif avec vue éclatée et un guide d’assemblage illustré étape par étape.
            </p>

            {/* Featured mechanical highlights */}
            <div className="mt-6 pt-6 border-t border-slate-100">
              <p className="text-sm font-semibold text-slate-900">
                {featuredProject.title}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>{featuredProject.difficulty}</span>
                <span aria-hidden="true">·</span>
                <span>{featuredPartsCount} pièces</span>
                <span aria-hidden="true">·</span>
                <span>{featuredProject.steps.length} étapes 3D</span>
                <span aria-hidden="true">·</span>
                <span>~{featuredProject.estimatedMinutes} min</span>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
                {featuredProject.mechanisms.map((mech) => (
                  <li key={mech} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#E85D04] shrink-0 mt-0.5" />
                    <span>{mech}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartBuild(featuredProject.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E85D04] text-white text-sm font-medium hover:bg-[#cf5103] transition-colors whitespace-nowrap shrink-0"
            >
              {featuredDoneSteps > 0 ? 'Reprendre le guide 3D' : 'Démarrer le guide 3D'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewPartsList(featuredProject.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ListChecks className="w-4 h-4 text-slate-500" />
              Liste de pièces
            </button>
          </div>
        </div>

        {/* Hero Visual Frame */}
        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 bg-[#E6E9EF] min-h-[320px]">
          {featuredProject.heroImage && !failedImages[featuredProject.id] ? (
            <img
              src={featuredProject.heroImage}
              alt={featuredProject.title}
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [featuredProject.id]: true }))
              }
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <StepThumbnail
              project={featuredProject}
              stepNumber={featuredProject.steps.length}
              highlightCurrent={false}
              className="w-full h-full min-h-[320px]"
            />
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent p-6 pt-16">
            <p className="font-mono text-xs text-white/80 tabular-nums">
              {featuredProject.code} · {featuredProject.steps.length} vues 3D interactives
            </p>
            <p className="mt-0.5 text-lg font-semibold text-white">
              {featuredProject.title}
            </p>
          </div>
        </div>
      </section>

      {/* Full-width 4-column workshop overview strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Projets complets</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {TECHNIC_PROJECTS.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Dont 5 modèles débutant</p>
        </div>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs text-slate-500">Catalogue de pièces 3D</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {PARTS_CATALOG.length}
          </p>
          <p className="mt-1 text-xs text-[#E85D04] font-medium">
            Explorer les références →
          </p>
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Étapes illustrées 3D</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {totalStepsAcrossAll}
          </p>
          <p className="mt-1 text-xs text-slate-500">Caméra libre & vue éclatée</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Votre progression</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {totalCompletedCount} / {totalStepsAcrossAll}
          </p>
          <p className="mt-1 text-xs text-slate-500">Étapes validées localement</p>
        </div>
      </section>

      {/* All Projects Grid */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-2xl font-semibold text-slate-950">
              Tous les projets de construction
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Sélectionnez un modèle pour ouvrir son guide 3D étape par étape ou préparer son inventaire de pièces.
            </p>
          </div>

          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto"
            role="tablist"
            aria-label="Filtrer les projets"
          >
            {DIFFICULTY_FILTERS.map((f) => {
              const active = difficultyFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDifficultyFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredProjects.map((project) => {
            const totalParts = getProjectTotalParts(project);
            const doneCount = completedSteps[project.id]?.length ?? 0;
            const pct = Math.round((doneCount / project.steps.length) * 100);

            return (
              <article
                key={project.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onStartBuild(project.id)}
                    className="block w-full aspect-[4/3] bg-[#EAECEF] overflow-hidden text-left group"
                  >
                    {project.heroImage && !failedImages[project.id] ? (
                      <img
                        src={project.heroImage}
                        alt={project.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [project.id]: true }))
                        }
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                      />
                    ) : (
                      <StepThumbnail
                        project={project}
                        stepNumber={project.steps.length}
                        highlightCurrent={false}
                        className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                      />
                    )}
                  </button>

                  <div className="p-6">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono">
                        {project.code} · {project.category}
                      </span>
                      <span className="tabular-nums">{project.difficulty}</span>
                    </div>

                    <h3 className="mt-2 text-xl font-semibold text-slate-950">
                      {project.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      {project.summary}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>{totalParts} pièces</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.steps.length} étapes 3D</span>
                      <span aria-hidden="true">·</span>
                      <span>~{project.estimatedMinutes} min</span>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-4 pt-4 border-t border-slate-100">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-slate-500">Avancement</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {doneCount} / {project.steps.length} étapes ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#E85D04] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-1 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onStartBuild(project.id)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {doneCount > 0 ? 'Continuer le montage' : 'Ouvrir le guide 3D'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewPartsList(project.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <ListChecks className="w-4 h-4 text-slate-500" />
                    Pièces
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
