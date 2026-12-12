/**
 * لوحة ألوان واحدة للمدينة كلها (16 لونًا). أي لون جديد في المشهد يجب أن يأتي من هنا
 * حتى تبقى الهوية البصرية متناسقة. درجات دافئة للعمارة، باردة للظل والمسافة.
 */
export const PALETTE = {
  // عمارة
  stoneLight: '#e6dcc4',
  stone: '#d9c9a8',
  stoneWarm: '#cbb68f',
  stoneShade: '#b09a76',
  wood: '#8a6a44',
  woodDark: '#6b4a2e',
  roofClay: '#a8694a',
  roofTeal: '#5f8f7d',
  // أرض
  asphalt: '#5c6670',
  asphaltDark: '#4b555e',
  sidewalk: '#a8a294',
  sidewalkEdge: '#8b857a',
  grass: '#7d9464',
  grassDeep: '#68804f',
  dirt: '#9a8564',
  // طبيعة وماء
  leaf: '#5f8f4f',
  leafLight: '#74a85e',
  leafDark: '#4a7340',
  trunk: '#6d5138',
  water: '#7fb2d6',
  waterDeep: '#5c8fae',
  // سماء وضوء
  skyTop: '#39618a',
  skyHorizon: '#c9d4cf',
  sunWarm: '#ffd9a0',
  fillCool: '#8fa8c8',
  gold: '#e9c46a',
  goldDeep: '#c99b3f',
  // ظل
  shadow: '#2a333c'
};
export const C = (k) => PALETTE[k] || k;
