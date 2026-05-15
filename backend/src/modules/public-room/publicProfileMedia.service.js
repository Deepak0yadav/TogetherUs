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

export async function uploadPublicProfileMedia({ file, userId, type = 'image' }) {
  if (!file?.buffer) throw new Error('Missing file buffer');
  if (!canUploadToCloudinary()) {
    throw new Error('Cloudinary is not configured. Add CLOUDINARY_* env vars.');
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

  return {
    url: uploadResult.secure_url,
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
