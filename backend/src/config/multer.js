import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Diretório para uploads
const uploadDir = path.join(__dirname, '../../uploads');

// Criar diretório se não existir
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

export const ALLOWED_UPLOAD_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed'
];

export const ALLOWED_UPLOAD_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.txt',
  '.csv',
  '.zip'
];

export const isAllowedUploadFile = (originalname, mimetype) => {
  if (!originalname || !mimetype) return false;
  const ext = path.extname(String(originalname)).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) return false;
  if (!ALLOWED_UPLOAD_MIMES.includes(String(mimetype).toLowerCase())) return false;
  return true;
};

// Configuração do storage com nomes UUID seguros (previne sobrescrita e path traversal)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_UPLOAD_EXTENSIONS.includes(ext) ? ext : '';
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  }
});

// Filtro de tipos de arquivo permitidos (MIME + extensão obrigatórios)
const fileFilter = (req, file, cb) => {
  if (isAllowedUploadFile(file.originalname, file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Tipo ou extensão de arquivo não permitido: ${file.originalname} (${file.mimetype})`), false);
  }
};

// Configuração do multer
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB por arquivo
    fieldSize: 50 * 1024 * 1024, // 50MB por campo de texto (para campos grandes como HTML rico)
    fields: 100, // Número máximo de campos não-arquivo
    parts: 200 // Número máximo de partes (campos + arquivos)
  }
});

export default upload;
