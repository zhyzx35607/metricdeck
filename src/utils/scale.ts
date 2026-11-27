import type { ScaleMode, ScaleTransformResult } from '../types/dashboard'

/**
 * Compute responsive 1920x1080 stage scale & translation metrics across fit / fill / scroll modes.
 */
export function computeStageTransform(
  viewportWidth: number,
  viewportHeight: number,
  mode: ScaleMode = 'fit',
  designWidth = 1920,
  designHeight = 1080
): ScaleTransformResult {
  const safeVw = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : designWidth)
  const safeVh = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : designHeight)
  const safeDw = Math.max(1, designWidth)
  const safeDh = Math.max(1, designHeight)

  const ratioX = safeVw / safeDw
  const ratioY = safeVh / safeDh

  if (mode === 'fill') {
    return {
      scaleX: Number(ratioX.toFixed(6)),
      scaleY: Number(ratioY.toFixed(6)),
      offsetX: 0,
      offsetY: 0,
      width: safeDw,
      height: safeDh,
      mode
    }
  }

  if (mode === 'scroll') {
    const scale = Number(ratioX.toFixed(6))
    return {
      scaleX: scale,
      scaleY: scale,
      offsetX: 0,
      offsetY: 0,
      width: safeDw,
      height: safeDh,
      mode
    }
  }

  // Default: 'fit' (aspect-ratio locked letterbox / pillarbox centering)
  const uniformScale = Math.min(ratioX, ratioY)
  const renderedWidth = safeDw * uniformScale
  const renderedHeight = safeDh * uniformScale
  const offsetX = Math.max(0, (safeVw - renderedWidth) / 2)
  const offsetY = Math.max(0, (safeVh - renderedHeight) / 2)

  return {
    scaleX: Number(uniformScale.toFixed(6)),
    scaleY: Number(uniformScale.toFixed(6)),
    offsetX: Number(offsetX.toFixed(2)),
    offsetY: Number(offsetY.toFixed(2)),
    width: safeDw,
    height: safeDh,
    mode: 'fit'
  }
}
