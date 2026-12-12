import * as THREE from 'three';
import type { CharacterFaceRig } from '../../core/characters';
import {
  DEFAULT_CHARACTER_FACE_RIG,
  EXPRESSION_ATLAS_COLS,
  EXPRESSION_ATLAS_ROWS,
  EXPRESSION_COL_INDEX,
  buildCharacterExpressionCanvas,
} from './face-expression-canvas';

export { DEFAULT_CHARACTER_FACE_RIG, EXPRESSION_COL_INDEX };

/**
 * Envuelve el atlas 2D `3×2` de expresiones faciales en un `THREE.CanvasTexture`
 * con filtrado nítido Soft Pixel Art para el Billboard HD-2D del mundo.
 */
export function buildCharacterExpressionTexture(
  sourceImage: HTMLImageElement,
  faceRig: CharacterFaceRig = DEFAULT_CHARACTER_FACE_RIG
): THREE.CanvasTexture | null {
  const atlasCanvas = buildCharacterExpressionCanvas(sourceImage, faceRig);
  if (!atlasCanvas) return null;

  const texture = new THREE.CanvasTexture(atlasCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(1 / EXPRESSION_ATLAS_COLS, 1 / EXPRESSION_ATLAS_ROWS);
  texture.offset.set(0, 1 / EXPRESSION_ATLAS_ROWS);
  texture.needsUpdate = true;

  return texture;
}
