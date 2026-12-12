/** الإعدادات: تطبيقها على الواجهة وعلى جودة الرسم. */
export const QUALITY_PRESETS = {
  low: { pixelRatio: 1, shadows: false, viewDistance: 175, fogNear: 72, particles: 0.5, npcDistance: 50 },
  medium: { pixelRatio: 1.5, shadows: true, viewDistance: 245, fogNear: 105, particles: 0.8, npcDistance: 85 },
  high: { pixelRatio: 2, shadows: true, viewDistance: 330, fogNear: 145, particles: 1, npcDistance: 120 }
};

export function resolveQuality(settings, autoQuality) {
  const q = settings.quality === 'auto' ? autoQuality || 'medium' : settings.quality;
  return QUALITY_PRESETS[q] || QUALITY_PRESETS.medium;
}

export function applySettings(settings) {
  const root = document.documentElement;
  root.style.setProperty('--ui-scale', String(settings.buttonScale || 1));
  document.body.classList.toggle('large-font', !!settings.largeFont);
  document.body.classList.toggle('high-contrast', !!settings.highContrast);
  document.body.classList.toggle('reduce-motion', !!settings.reduceMotion);
}

/** كشف تلقائي لضعف الجهاز: عدد الأنوية والذاكرة التقريبية. */
export function detectDeviceQuality() {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const dpr = window.devicePixelRatio || 1;
  if (cores <= 4 && mem <= 3) return 'low';
  if (cores <= 6 && mem <= 4) return 'medium';
  if (dpr > 2.5 && cores >= 8) return 'high';
  return 'medium';
}
