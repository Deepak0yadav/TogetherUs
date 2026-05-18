const AVATAR_PANEL_CLASSES = [
  'bg-sky-100',
  'bg-emerald-100',
  'bg-violet-100',
  'bg-yellow-100',
  'bg-rose-100',
  'bg-orange-100',
  'bg-cyan-100',
  'bg-lime-100',
];

const LEGACY_AVATAR_SELECTION_MAP = {
  'arcade-boy': 'pixel-01',
  'sunset-girl': 'pixel-17',
  'mint-boy': 'pixel-10',
  'gold-girl': 'pixel-21',
  'violet-boy': 'pixel-03',
  'sky-girl': 'pixel-27',
  'mono-boy': 'pixel-07',
  'lime-girl': 'pixel-32',
};

function getAvatarGender(number) {
  if (number >= 33) return 'male';
  if (number >= 17) return 'female';
  return 'male';
}

export const DEFAULT_AVATAR_ID = 'pixel-01';
export const DEFAULT_FEMALE_AVATAR_ID = 'pixel-17';
export const DEFAULT_AVATAR_SRC = '/avatars/pixel/avatar-01.png';

function twoDigit(number) {
  return String(number).padStart(2, '0');
}

export const PUBLIC_PROFILE_AVATAR_OPTIONS = Array.from({ length: 40 }, (_, index) => {
  const number = index + 1;
  const serial = twoDigit(number);
  const gender = getAvatarGender(number);
  return {
    id: `pixel-${serial}`,
    label: `Avatar ${serial}`,
    src: `/avatars/pixel/avatar-${serial}.png`,
    panel: AVATAR_PANEL_CLASSES[index % AVATAR_PANEL_CLASSES.length],
    gender,
  };
});

export const PUBLIC_PROFILE_AVATAR_LOOKUP = Object.fromEntries(
  PUBLIC_PROFILE_AVATAR_OPTIONS.map((avatar) => [avatar.id, avatar.src]),
);

export function normalizePublicProfileAvatarSelection(selection, fallbackGender = 'male') {
  const rawSelection = typeof selection === 'string' ? selection.trim() : '';
  if (PUBLIC_PROFILE_AVATAR_LOOKUP[rawSelection]) return rawSelection;

  const legacyMapped = LEGACY_AVATAR_SELECTION_MAP[rawSelection];
  if (legacyMapped && PUBLIC_PROFILE_AVATAR_LOOKUP[legacyMapped]) return legacyMapped;

  return fallbackGender === 'female' ? DEFAULT_FEMALE_AVATAR_ID : DEFAULT_AVATAR_ID;
}

export function resolvePublicProfileAvatarSrc({
  customAvatarUrl,
  avatarSelection,
  gender,
} = {}) {
  if (typeof customAvatarUrl === 'string' && customAvatarUrl.trim()) {
    return customAvatarUrl.trim();
  }

  const normalizedSelection = normalizePublicProfileAvatarSelection(avatarSelection, gender);
  return PUBLIC_PROFILE_AVATAR_LOOKUP[normalizedSelection] || DEFAULT_AVATAR_SRC;
}
