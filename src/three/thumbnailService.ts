import {
  renderFallbackPartThumbnail,
  renderFallbackStepThumbnail,
} from './canvas3dFallback';
import type { TechnicColorId, TechnicProject } from '../types/technic';

/**
 * Generates crisp 320x240 3D studio thumbnails via our fast CPU 3D renderer so
 * 100% of the browser's WebGL context quota is reserved exclusively for the
 * live interactive Three.js WebGL2 viewers (TechnicAssemblyViewer & Part3DInspector).
 */

const partThumbCache = new Map<string, string>();
const stepThumbCache = new Map<string, string>();

export function renderPartThumbnail(
  partId: string,
  colorId: TechnicColorId
): string | null {
  const key = `${partId}::${colorId}`;
  const cached = partThumbCache.get(key);
  if (cached) return cached;

  const url = renderFallbackPartThumbnail(partId, colorId);
  if (url) partThumbCache.set(key, url);
  return url;
}

export function renderStepThumbnail(
  project: TechnicProject,
  stepNumber: number,
  highlightCurrent = true
): string | null {
  const key = `${project.id}::step-${stepNumber}::${highlightCurrent ? 'hi' : 'full'}`;
  const cached = stepThumbCache.get(key);
  if (cached) return cached;

  const url = renderFallbackStepThumbnail(project, stepNumber, highlightCurrent);
  if (url) stepThumbCache.set(key, url);
  return url;
}
