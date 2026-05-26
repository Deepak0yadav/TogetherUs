function firstPhotoValue(value) {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object') {
    return firstPhotoValue(value.url || value.src || value.photo_url || value.photoUrl);
  }
  return '';
}

export function getProfileAvatarSrc(profile) {
  if (!profile) return '';

  return (
    firstPhotoValue(profile.avatar_url) ||
    firstPhotoValue(profile.avatarUrl) ||
    firstPhotoValue(Array.isArray(profile.photos) ? profile.photos[0] : '') ||
    firstPhotoValue(Array.isArray(profile.additional_photo_urls) ? profile.additional_photo_urls[0] : '') ||
    firstPhotoValue(Array.isArray(profile.additionalPhotoUrls) ? profile.additionalPhotoUrls[0] : '') ||
    ''
  );
}

export function getProfileInitial(profile, fallback = '?') {
  const name = firstPhotoValue(
    profile?.display_name ||
    profile?.displayName ||
    profile?.name ||
    profile?.username ||
    profile?.email,
  );
  return (name[0] || fallback).toUpperCase();
}
