import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  ListChecks,
} from 'lucide-react';
import { TECHNIC_COLORS } from '../data/colors';
import { PARTS_BY_ID } from '../data/partsCatalog';
import {
  getProjectTotalParts,
  getStepPartsSummary,
  TECHNIC_PROJECTS,
} from '../data/projects';
import {
  TechnicAssemblyViewer,
  type SelectedPartInfo,
} from './TechnicAssemblyViewer';
import { PartThumbnail, StepThumbnail } from './Thumbnails';
import type { TechnicColorId, TechnicPartDefinition, TechnicProject } from '../types/technic';

interface BuilderWorkspaceProps {
  project: TechnicProject;
  currentStep: number;
  completedSteps: number[];
  onSelectProject: (projectId: string) => void;
  onStepChange: (step: number) => void;
  onToggleStepComplete: (projectId: string, stepNumber: number) => void;
  onInspectPart: (part: TechnicPartDefinition, color: TechnicColorId) => void;
  onOpenPartsList: (projectId: string) => void;
}

export const BuilderWorkspace: React.FC<BuilderWorkspaceProps> = ({
  project,
  currentStep,
  completedSteps,
  onSelectProject,
  onStepChange,
  onToggleStepComplete,
  onInspectPart,
  onOpenPartsList,
}) => {
  const [selectedPart, setSelectedPart] = useState<SelectedPartInfo | null>(null);
  const [highlightNewParts, setHighlightNewParts] = useState(true);

  const stepData =
    project.steps.find((s) => s.stepNumber === currentStep) ?? project.steps[0];
  const stepPartsSummary = useMemo(
    () => getStepPartsSummary(stepData.parts),
    [stepData]
  );

  const totalSteps = project.steps.length;
  const isStepDone = completedSteps.includes(stepData.stepNumber);
  const cumulativePartsCount = useMemo(() => {
    return project.steps
      .filter((s) => s.stepNumber <= currentStep)
      .reduce((acc, s) => acc + s.parts.length, 0);
  }, [project, currentStep]);
  const totalProjectParts = getProjectTotalParts(project);

  const inspectedDef = selectedPart ? PARTS_BY_ID[selectedPart.partId] : null;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-8">
      {/* Workspace Project Selector Toolbar (below top bar) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {TECHNIC_PROJECTS.map((p) => {
              const active = p.id === project.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPart(null);
                    onSelectProject(p.id);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {p.title}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-mono text-slate-500 tabular-nums">
            {project.code} · {cumulativePartsCount} / {totalProjectParts} pièces montées
          </span>
          <button
            type="button"
            onClick={() => setHighlightNewParts((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              highlightNewParts
                ? 'border-[#E85D04]/40 bg-[#E85D04]/10 text-[#C2410C]'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
          >
            Surligner les nouvelles pièces
          </button>
          <button
            type="button"
            onClick={() => onOpenPartsList(project.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ListChecks className="w-3.5 h-3.5 text-slate-500" />
            Inventaire complet
          </button>
        </div>
      </div>

      {/* Main Split: Interactive 3D Viewport + Side Instruction Guide */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Expansive Unobstructed 3D Interactive Viewport */}
        <div className="lg:col-span-8 rounded-xl overflow-hidden border border-slate-200 bg-[#EAECEF] h-[520px] lg:h-[620px]">
          <TechnicAssemblyViewer
            project={project}
            currentStep={currentStep}
            onStepChange={(step) => {
              setSelectedPart(null);
              onStepChange(step);
            }}
            selectedPartUid={selectedPart?.uid ?? null}
            onSelectPart={setSelectedPart}
            highlightNewParts={highlightNewParts}
          />
        </div>

        {/* Right: Structured Step-by-Step Assembly Panel (outside canvas) */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col justify-between overflow-hidden lg:h-[620px]">
          <div className="p-6 overflow-y-auto flex-1 space-y-5">
            {/* Step Heading */}
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-[#E85D04] tabular-nums">
                  Étape {stepData.stepNumber} sur {totalSteps}
                </span>
                <span className="font-mono tabular-nums">
                  +{stepData.parts.length} pièce{stepData.parts.length > 1 ? 's' : ''}
                </span>
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-slate-950">
                {stepData.title}
              </h1>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                {stepData.instruction}
              </p>

              {stepData.tip && (
                <div className="mt-3.5 p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                  <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>{stepData.tip}</span>
                </div>
              )}
            </div>

            {/* Clicked 3D Part Inspector Callout (when user clicks a mesh in 3D) */}
            {selectedPart && inspectedDef && (
              <div className="p-3.5 rounded-lg bg-[#FFF7ED] border border-[#FDBA74]/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-[#C2410C]">
                    Pièce sélectionnée en 3D · Étape {selectedPart.stepNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPart(null)}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Effacer
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {inspectedDef.name}
                    </p>
                    <p className="font-mono text-xs text-slate-600">
                      Réf. {inspectedDef.code} · {TECHNIC_COLORS[selectedPart.color]?.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectPart(inspectedDef, selectedPart.color)}
                    className="px-2.5 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    Inspecter 3D
                  </button>
                </div>
              </div>
            )}

            {/* Required Parts for Current Step */}
            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Pièces requises pour cette étape
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {stepPartsSummary.length} réf.
                </span>
              </div>

              <ul className="space-y-2">
                {stepPartsSummary.map((item) => {
                  const colorDef = TECHNIC_COLORS[item.color];
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => onInspectPart(item.part, item.color)}
                        className="w-full flex items-center gap-3 p-2 rounded-lg border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/70 transition-colors text-left"
                      >
                        <PartThumbnail
                          partId={item.part.id}
                          color={item.color}
                          alt={item.part.name}
                          className="w-14 h-11 rounded-md border border-slate-200/70 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {item.part.name}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span
                              className="w-2.5 h-2.5 rounded-xs border border-slate-300 shrink-0"
                              style={{ backgroundColor: colorDef.hex }}
                            />
                            <span className="truncate">{colorDef.name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{item.part.code}</span>
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold text-slate-900 px-2 tabular-nums shrink-0">
                          ×{item.quantity}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Sticky Bottom Navigation Actions inside Side Panel */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-2.5">
            <button
              type="button"
              onClick={() => onToggleStepComplete(project.id, stepData.stepNumber)}
              className={`w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-medium border transition-colors ${
                isStepDone
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isStepDone ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Étape validée
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 text-slate-500" />
                  Marquer l’étape comme terminée
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onStepChange(Math.max(1, currentStep - 1))}
                disabled={currentStep <= 1}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Précédente
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isStepDone) {
                    onToggleStepComplete(project.id, stepData.stepNumber);
                  }
                  if (currentStep < totalSteps) {
                    onStepChange(currentStep + 1);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-[#E85D04] text-white text-sm font-medium hover:bg-[#cf5103] transition-colors whitespace-nowrap"
              >
                {currentStep < totalSteps ? (
                  <>
                    Suivante
                    <ChevronRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Terminer
                    <Check className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </aside>
      </section>

      {/* Complete Step-by-Step 3D Illustrated Guide Strip */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-950">
              Guide illustré 3D étape par étape — {project.title}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Chaque vignette est rendue directement depuis le modèle 3D. Cliquez sur une étape pour l’examiner sous tous les angles.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {completedSteps.length} / {totalSteps} étapes terminées
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {project.steps.map((step) => {
            const active = step.stepNumber === currentStep;
            const done = completedSteps.includes(step.stepNumber);
            return (
              <button
                key={step.stepNumber}
                type="button"
                onClick={() => {
                  setSelectedPart(null);
                  onStepChange(step.stepNumber);
                }}
                className={`text-left rounded-xl overflow-hidden border transition-colors bg-white flex flex-col ${
                  active
                    ? 'border-[#E85D04] ring-1 ring-[#E85D04]'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="relative">
                  <StepThumbnail
                    project={project}
                    stepNumber={step.stepNumber}
                    className="w-full aspect-[4/3]"
                  />
                  {done && (
                    <span
                      className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs"
                      aria-label="Étape terminée"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono text-slate-500 tabular-nums">
                      <span className={active ? 'text-[#E85D04] font-semibold' : ''}>
                        Étape {String(step.stepNumber).padStart(2, '0')}
                      </span>
                      <span>+{step.parts.length} pièces</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {step.instruction}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
