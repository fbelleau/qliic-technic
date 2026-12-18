import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Rotate3d,
  RotateCcw,
  Search,
} from 'lucide-react';
import { TECHNIC_COLORS } from '../data/colors';
import { PART_CATEGORIES } from '../data/partsCatalog';
import {
  computeProjectBom,
  getProjectTotalParts,
  TECHNIC_PROJECTS,
} from '../data/projects';
import { PartThumbnail } from './Thumbnails';
import type {
  PartCategory,
  TechnicColorId,
  TechnicPartDefinition,
  TechnicProject,
} from '../types/technic';

interface PartsListViewProps {
  project: TechnicProject;
  checkedBomKeys: string[];
  onSelectProject: (projectId: string) => void;
  onToggleBomKey: (projectId: string, bomKey: string) => void;
  onResetBom: (projectId: string) => void;
  onCheckAllBom: (projectId: string, allKeys: string[]) => void;
  onInspectPart: (part: TechnicPartDefinition, color: TechnicColorId) => void;
  onStartBuild: (projectId: string, step?: number) => void;
}

export const PartsListView: React.FC<PartsListViewProps> = ({
  project,
  checkedBomKeys,
  onSelectProject,
  onToggleBomKey,
  onResetBom,
  onCheckAllBom,
  onInspectPart,
  onStartBuild,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<PartCategory | 'all'>('all');
  const [search, setSearch] = useState('');

  const bomItems = useMemo(() => computeProjectBom(project), [project]);
  const totalPartsCount = useMemo(() => getProjectTotalParts(project), [project]);

  const totalWeightGrams = useMemo(() => {
    return bomItems.reduce(
      (sum, item) => sum + item.part.weightGrams * item.quantity,
      0
    );
  }, [bomItems]);

  const checkedPiecesCount = useMemo(() => {
    return bomItems.reduce(
      (sum, item) => sum + (checkedBomKeys.includes(item.key) ? item.quantity : 0),
      0
    );
  }, [bomItems, checkedBomKeys]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bomItems.filter((item) => {
      if (categoryFilter !== 'all' && item.part.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.part.name.toLowerCase().includes(q) ||
        item.part.code.toLowerCase().includes(q) ||
        TECHNIC_COLORS[item.color].name.toLowerCase().includes(q)
      );
    });
  }, [bomItems, categoryFilter, search]);

  const readinessPct =
    totalPartsCount > 0 ? Math.round((checkedPiecesCount / totalPartsCount) * 100) : 0;

  const handleExportCsv = () => {
    const header = [
      'Référence',
      'Désignation',
      'Couleur',
      'Quantité',
      'Dimensions',
      'Étapes',
      'Préparée',
    ];
    const rows = bomItems.map((item) => [
      item.part.code,
      `"${item.part.name}"`,
      `"${TECHNIC_COLORS[item.color].name}"`,
      String(item.quantity),
      `"${item.part.dimensions}"`,
      `"${item.stepNumbers.join(', ')}"`,
      checkedBomKeys.includes(item.key) ? 'Oui' : 'Non',
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `liste-pieces-${project.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
      {/* Header + Project Switcher */}
      <div className="space-y-5 border-b border-slate-200 pb-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-slate-500">
              Nomenclature exacte · {project.code}
            </p>
            <h1 className="mt-1.5 text-3xl font-semibold text-slate-950">
              Liste de pièces — {project.title}
            </h1>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Cochez chaque référence au fur et à mesure que vous préparez vos pièces sur l’établi. L’inventaire est calculé directement depuis le modèle 3D.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-slate-500" />
              Exporter CSV
            </button>
            <button
              type="button"
              onClick={() => onStartBuild(project.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E85D04] text-white text-sm font-medium hover:bg-[#cf5103] transition-colors whitespace-nowrap"
            >
              Ouvrir le guide 3D
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Project selector tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {TECHNIC_PROJECTS.map((p) => {
            const active = p.id === project.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProject(p.id)}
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

      {/* Summary Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total des pièces</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {totalPartsCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {bomItems.length} références distinctes
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Pièces préparées</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {checkedPiecesCount} / {totalPartsCount}
          </p>
          <div className="mt-2 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#E85D04] transition-all duration-300"
              style={{ width: `${readinessPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Masse estimée</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
            {totalWeightGrams.toFixed(0)} g
          </p>
          <p className="mt-0.5 text-xs text-slate-500">ABS + caoutchouc + acier</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <p className="text-xs text-slate-500">Actions de pointage</p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onCheckAllBom(
                  project.id,
                  bomItems.map((i) => i.key)
                )
              }
              className="px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap"
            >
              Tout cocher
            </button>
            <button
              type="button"
              onClick={() => onResetBom(project.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Effacer
            </button>
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {PART_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer cette liste..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {/* Structured BOM Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 w-12">Prêt</th>
                <th className="py-3 px-4 w-24">Vue 3D</th>
                <th className="py-3 px-4">Pièce & référence</th>
                <th className="py-3 px-4">Couleur</th>
                <th className="py-3 px-4">Étapes</th>
                <th className="py-3 px-4 text-right">Qté</th>
                <th className="py-3 px-4 text-right w-28">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredItems.map((item) => {
                const isChecked = checkedBomKeys.includes(item.key);
                const colorDef = TECHNIC_COLORS[item.color];
                return (
                  <tr
                    key={item.key}
                    className={`transition-colors ${
                      isChecked ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/50'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        aria-label={`Marquer ${item.part.name} comme préparée`}
                        onClick={() => onToggleBomKey(project.id, item.key)}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          isChecked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5" />}
                      </button>
                    </td>

                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => onInspectPart(item.part, item.color)}
                        className="block rounded-md overflow-hidden border border-slate-200 hover:border-slate-400 transition-colors"
                        title="Examiner en 3D"
                      >
                        <PartThumbnail
                          partId={item.part.id}
                          color={item.color}
                          alt={item.part.name}
                          className="w-16 h-12"
                        />
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <p
                        className={`font-medium ${
                          isChecked ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {item.part.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        Réf. {item.part.code} · {item.part.dimensions}
                      </p>
                    </td>

                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-2 text-xs text-slate-700 whitespace-nowrap">
                        <span
                          className="w-3.5 h-3.5 rounded-xs border border-slate-300 shrink-0"
                          style={{ backgroundColor: colorDef.hex }}
                        />
                        {colorDef.name}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
                        {item.stepNumbers.map((sn) => (
                          <button
                            key={sn}
                            type="button"
                            onClick={() => onStartBuild(project.id, sn)}
                            className="text-slate-600 hover:text-[#E85D04] hover:underline"
                            title={`Aller à l'étape ${sn}`}
                          >
                            É{sn}
                          </button>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      ×{item.quantity}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectPart(item.part, item.color)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors whitespace-nowrap"
                      >
                        <Rotate3d className="w-3.5 h-3.5 text-[#E85D04]" />
                        3D
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Aucune pièce trouvée avec ces filtres.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
