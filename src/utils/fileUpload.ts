import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Create uploads directories if they don't exist
const resumesDir = path.join(__dirname, '../../uploads/resumes');
const jobDescriptionsDir = path.join(__dirname, '../../uploads/job-descriptions');

[resumesDir, jobDescriptionsDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const fileFilter = (req: Express.Request, file: Express.Multer.File, callback: multer.FileFilterCallback) => {
  const allowedTypes = /pdf|txt/;
  const extName = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimeType = allowedTypes.test(file.mimetype);

  if (extName && mimeType) {
    return callback(null, true);
  } else {
    callback(new Error('Only PDF and TXT files are allowed'));
  }
};

// Storage for resumes
const resumeStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, resumesDir);
  },
  filename: (req, file, cb) => {
    // Save with original name + timestamp to avoid conflicts
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

// Storage for job descriptions
const jobDescriptionStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, jobDescriptionsDir);
  },
  filename: (req, file, cb) => {
    // Save with original name + timestamp to avoid conflicts
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

// Upload middleware for resumes
export const uploadResume = multer({ storage: resumeStorage, fileFilter });

// Upload middleware for job descriptions
export const uploadJobDescription = multer({ storage: jobDescriptionStorage, fileFilter });

// Default export (for backward compatibility)
const upload = multer({ storage: resumeStorage, fileFilter });
export default upload;

