const multer = require("multer");
const path = require("path");
const fs = require("fs");

const UPLOAD_ROOT = path.join(__dirname, "..", "..", "uploads");

const DESTINATIONS = {
  profilePicture: "profile-pictures",
  gallery: "gallery",
  assignment: "assignments",
  document: "documents",
};

function makeStorage(kind) {
  const folder = DESTINATIONS[kind] || "documents";
  const dir = path.join(UPLOAD_ROOT, folder);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, dir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      const base = path
        .basename(file.originalname, ext)
        .replace(/[^a-z0-9]/gi, "-")
        .toLowerCase()
        .slice(0, 40);
      cb(null, `${base}-${Date.now()}${ext}`);
    },
  });
}

const IMAGE_TYPES = /jpeg|jpg|png|webp|gif/;
const DOCUMENT_TYPES = /pdf|doc|docx|jpeg|jpg|png/;

function imageFileFilter(req, file, cb) {
  const extValid = IMAGE_TYPES.test(path.extname(file.originalname).toLowerCase());
  const mimeValid = IMAGE_TYPES.test(file.mimetype);
  if (extValid && mimeValid) return cb(null, true);
  cb(new Error("Only image files (jpg, jpeg, png, webp, gif) are allowed"));
}

function documentFileFilter(req, file, cb) {
  const extValid = DOCUMENT_TYPES.test(path.extname(file.originalname).toLowerCase());
  const mimeValid = DOCUMENT_TYPES.test(file.mimetype);
  if (extValid && mimeValid) return cb(null, true);
  cb(new Error("Only PDF, DOC, DOCX, or image files are allowed"));
}

const uploadProfilePicture = multer({
  storage: makeStorage("profilePicture"),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

const uploadGalleryImage = multer({
  storage: makeStorage("gallery"),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

const uploadAssignmentFile = multer({
  storage: makeStorage("assignment"),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: documentFileFilter,
});

const uploadDocument = multer({
  storage: makeStorage("document"),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: documentFileFilter,
});

const EXCEL_TYPES = /xlsx|xls/;
function excelFileFilter(req, file, cb) {
  const extValid = EXCEL_TYPES.test(path.extname(file.originalname).toLowerCase());
  if (extValid) return cb(null, true);
  cb(new Error("Only .xlsx or .xls files are allowed"));
}

// Excel imports are parsed in-memory (never written to disk) and are small, so memoryStorage is fine.
const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: excelFileFilter,
});

module.exports = {
  uploadProfilePicture,
  uploadGalleryImage,
  uploadAssignmentFile,
  uploadDocument,
  uploadExcel,
};
