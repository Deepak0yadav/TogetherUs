import { v2 as cloudinary } from 'cloudinary';

let cloudinaryConfigured = false;

function ensureCloudinaryConfigured() {
  if (cloudinaryConfigured) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  cloudinaryConfigured = true;
}

export function canUploadToCloudinary() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

/** Called once at server startup to surface missing credentials early. */
export function validateCloudinaryConfig() {
  const missing = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
    .filter((key) => !process.env[key]);
  if (missing.length) {
    console.error(
      '[publicProfileMedia] Cloudinary credentials missing — profile photo uploads will fail.',
      { missing },
    );
    return false;
  }
  console.info('[publicProfileMedia] Cloudinary credentials present — uploads enabled.', {
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  });
  return true;
}

/** Returns true if the URL can be safely stored in the DB as a profile photo. */
export function isStorablePhotoUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  // data: and blob: URLs are session-scoped and must never reach the database
  if (/^data:/i.test(trimmed) || /^blob:/i.test(trimmed)) return false;
  // Must be a real https URL
  return /^https:\/\/.{4,}/i.test(trimmed);
}

export async function uploadPublicProfileMedia({ file, userId, type = 'image' }) {
  if (!file?.buffer) throw new Error('Missing file buffer');
  if (!canUploadToCloudinary()) {
    throw new Error(
      'Cloudinary is not configured on this server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET environment variables.',
    );
  }

  ensureCloudinaryConfigured();

  const mimeType = String(file.mimetype || '').toLowerCase();
  const dataUrl = `data:${mimeType || 'application/octet-stream'};base64,${file.buffer.toString('base64')}`;
  const resourceType = type === 'audio' ? 'video' : 'image';
  const timestamp = Date.now();

  const uploadResult = await cloudinary.uploader.upload(dataUrl, {
    folder: 'togetherus/public-profiles',
    resource_type: resourceType,
    public_id: `public-profile-${type}-${timestamp}-${String(userId || 'anon')}`,
    overwrite: true,
  });

  const resultUrl = uploadResult.secure_url;
  console.info('[publicProfileMedia] Uploaded to Cloudinary', {
    userId,
    type,
    url: resultUrl,
    publicId: uploadResult.public_id,
  });

  return {
    url: resultUrl,
    publicId: uploadResult.public_id,
    resourceType,
  };
}

export async function cleanupPublicProfileMedia(uploads = []) {
  if (!Array.isArray(uploads) || uploads.length === 0) return;
  if (!canUploadToCloudinary()) return;
  ensureCloudinaryConfigured();

  await Promise.allSettled(
    uploads.map(async (asset) => {
      const publicId = typeof asset?.publicId === 'string' ? asset.publicId.trim() : '';
      if (!publicId) return;
      await cloudinary.uploader.destroy(publicId, {
        resource_type: asset?.resourceType || 'image',
        invalidate: true,
      });
    }),
  );
}
