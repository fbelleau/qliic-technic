import React, { useMemo, useState } from 'react';
import { Rotate3d, Search } from 'lucide-react';
import { COLOR_LIST, TECHNIC_COLORS } from '../data/colors';
import { PART_CATEGORIES, PARTS_CATALOG } from '../data/partsCatalog';
import { getProjectsUsingPart } from '../data/projects';
import { PartThumbnail } from './Thumbnails';
import type { PartCategory, TechnicColorId, TechnicPartDefinition } from '../types/technic';

interface PartsCatalogViewProps {
  onInspectPart: (part: TechnicPartDefinition, color: TechnicColorId) => void;
}

export const PartsCatalogView: React.FC<PartsCatalogViewProps> = ({
  onInspectPart,
}) => {
  const [category, setCategory] = useState<PartCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [previewColor, setPreviewColor] = useState<TechnicColorId | 'default'>('default');

  const filteredParts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PARTS_CATALOG.filter((part) => {
      if (category !== 'all' && part.category !== category) return false;
      if (!q) return true;
      return (
        part.name.toLowerCase().includes(q) ||
        part.code.toLowerCase().includes(q) ||
        part.mechanicalRole.toLowerCase().includes(q) ||
        part.description.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200 pb-6">
        <div>
          <p className="font-mono text-xs text-slate-500">
            Référentiel technique · {PARTS_CATALOG.length} composants 3D
          </p>
          <h1 className="mt-1.5 text-3xl font-semibold text-slate-950">
            Catalogue des pièces LEGO Technic
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl">
            Explorez les poutres, engrenages, axes et connecteurs utilisés dans les projets. Cliquez sur n’importe quelle référence pour l’examiner en 3D à 360° et changer sa teinte ABS.
          </p>
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom ou réf..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {/* Category Filters + Color Finish Preview Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
          role="tablist"
          aria-label="Catégories de pièces"
        >
          {PART_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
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

        {/* Global Color Preview Swatches */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 whitespace-nowrap">Teinte :</span>
          <button
            type="button"
            onClick={() => setPreviewColor('default')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              previewColor === 'default'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            Standard
          </button>
          <div className="flex items-center gap-1.5">
            {COLOR_LIST.slice(0, 7).map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.name}
                aria-label={`Prévisualiser en ${c.name}`}
                onClick={() => setPreviewColor(c.id)}
                className={`w-5 h-5 rounded-sm border transition-transform ${
                  previewColor === c.id
                    ? 'ring-2 ring-offset-1 ring-[#E85D04] scale-110 border-slate-900/40'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Parts Grid */}
      {filteredParts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-medium text-slate-900">
            Aucune pièce ne correspond à « {query} »
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
            className="mt-3 text-sm font-medium text-[#E85D04] hover:underline"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredParts.map((part) => {
            const displayColor =
              previewColor === 'default' ? part.defaultColor : previewColor;
            const colorDef = TECHNIC_COLORS[displayColor];
            const usedIn = getProjectsUsingPart(part.id);

            return (
              <article
                key={part.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onInspectPart(part, displayColor)}
                    className="block w-full relative group"
                  >
                    <PartThumbnail
                      partId={part.id}
                      color={displayColor}
                      alt={part.name}
                      className="w-full h-44"
                    />
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/95 border border-slate-200 text-[11px] font-medium text-slate-700 opacity-90 group-hover:opacity-100 group-hover:border-slate-300 transition-opacity">
                      <Rotate3d className="w-3.5 h-3.5 text-[#E85D04]" />
                      Vue 3D
                    </span>
                  </button>

                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>Réf. {part.code}</span>
                      <span>{part.dimensions}</span>
                    </div>

                    <h2 className="mt-1.5 text-base font-semibold text-slate-950">
                      {part.name}
                    </h2>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {part.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-600 min-w-0">
                    <span
                      className="w-3 h-3 rounded-xs border border-slate-300 shrink-0"
                      style={{ backgroundColor: colorDef.hex }}
                    />
                    <span className="truncate">{part.mechanicalRole}</span>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0 ml-2 tabular-nums">
                    {usedIn.length} projet{usedIn.length > 1 ? 's' : ''}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
