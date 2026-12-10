// The free hats. Every file below is a real asset from GrillaAssetsSorted (562x360 canvas, same
// alignment as the rest of the rig). Hats with a dedicated back image use it on the back of the
// head; single-image hats reuse their art mirrored on the back so they read correctly from behind.

const DIR = 'Texture2D/MonkeyRig/Cosmetics/Hats/';

export const HATS = Object.freeze([
  { id: 'catears', bbox: { x0: 215, x1: 346, y0: 11, y1: 82 }, name: 'CAT EARS', front: `${DIR}CatEars/CatEarsFront.png`, back: `${DIR}CatEars/CatEarsBack.png` },
  { id: 'claude', bbox: { x0: 227, x1: 326, y0: 1, y1: 99 }, name: 'CLAUDE', front: `${DIR}ClaudeHat/ClaudeHat.png`, back: null },
  { id: 'kenny', bbox: { x0: 221, x1: 340, y0: 33, y1: 149 }, name: 'HOOD', front: `${DIR}KennyHood/KennyHoodFront.png`, back: `${DIR}KennyHood/KennyHoodBack.png` },
  { id: 'party', bbox: { x0: 222, x1: 339, y0: 1, y1: 81 }, name: 'PARTY', front: `${DIR}PartyHat/PartyHat.png`, back: null },
  { id: 'russian', bbox: { x0: 209, x1: 352, y0: 25, y1: 129 }, name: 'USHANKA', front: `${DIR}RussianHat/RussianHat.png`, back: null },
  { id: 'stan', bbox: { x0: 220, x1: 341, y0: 25, y1: 92 }, name: 'BEANIE', front: `${DIR}StanHat/StanHat.png`, back: null },
  { id: 'top', bbox: { x0: 210, x1: 351, y0: 3, y1: 68 }, name: 'TOP HAT', front: `${DIR}TopHat/TopHat.png`, back: null },
]);

export const HAT_IDS = HATS.map((h) => h.id);
export const hatById = (id) => HATS.find((h) => h.id === id) || null;
export const hatTexturePaths = () => HATS.flatMap((h) => (h.back ? [h.front, h.back] : [h.front]));
