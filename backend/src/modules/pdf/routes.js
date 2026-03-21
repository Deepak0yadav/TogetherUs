import { Router } from 'express';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import pkg from 'jsonwebtoken';

const { verify } = pkg;

const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'togetheros-secret';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file?.mimetype === 'application/pdf';
    const hasPdfName = typeof file?.originalname === 'string' && file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !hasPdfName) {
      return cb(new Error('Only PDF files are allowed'));
    }
    cb(null, true);
  },
});

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

function requireAuth(req, res, next) {
  if (req.user) return next();

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verify(token, JWT_SECRET);
    req.user = { id: decoded.userId };
    next();
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

router.post('/upload-pdf', requireAuth, upload.single('file'), async (req, res) => {
  try {
    console.log('[pdf-debug][upload] request received', {
      userId: req.user?.id,
      hasFile: Boolean(req.file),
      fileName: req.file?.originalname,
      mimeType: req.file?.mimetype,
      size: req.file?.size,
    });

    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      console.warn('[pdf-debug][upload] cloudinary config missing');
      return res.status(500).json({ error: 'Cloudinary is not configured on server' });
    }

    if (!req.file) {
      console.warn('[pdf-debug][upload] missing file in request body');
      return res.status(400).json({ error: 'PDF file is required' });
    }

    const base64Pdf = req.file.buffer.toString('base64');
    const dataUri = `data:application/pdf;base64,${base64Pdf}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      resource_type: 'raw',
      folder: 'togetherus/pdfs',
      public_id: `user-${req.user.id}-${Date.now()}`,
      use_filename: true,
      unique_filename: true,
      overwrite: false,
    });

    console.log('[pdf-debug][upload] cloudinary upload success', {
      userId: req.user?.id,
      secureUrl: result.secure_url,
      publicId: result.public_id,
      bytes: req.file.size,
    });

    return res.json({
      url: result.secure_url,
      originalName: req.file.originalname,
      size: req.file.size,
    });
  } catch (error) {
    console.error('[pdf-debug][upload] failed', {
      message: error.message,
      stack: error.stack,
    });
    return res.status(500).json({ error: error.message || 'Upload failed' });
  }
});

export default router;