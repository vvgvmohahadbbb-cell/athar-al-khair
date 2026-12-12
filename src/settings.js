/** الإعدادات: تطبيقها على الواجهة وعلى جودة الرسم. */
export const QUALITY_PRESETS = {
  low: { pixelRatio: 0.75, shadows: false, viewDistance: 110, fogNear: 40, particles: 0.45, npcDistance: 45 },
  medium: { pixelRatio: 1, shadows: false, viewDistance: 160, fogNear: 60, particles: 0.75, npcDistance: 70 },
  high: { pixelRatio: 1.75, shadows: true, viewDistance: 230, fogNear: 90, particles: 1, npcDistance: 110 }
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
