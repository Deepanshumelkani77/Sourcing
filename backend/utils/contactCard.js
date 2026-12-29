// Contact person visiting cards (business cards). Uploaded on their own first,
// then saved on the contact with the rest of the supplier profile.
const crypto = require("crypto");
const multer = require("multer");
const { cloudinary } = require("../config/cloudinary");

const CARD_FOLDER = "supplier-cards";
const CARD_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MAX_CARD_BYTES = 5 * 1024 * 1024;

const cardMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CARD_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (CARD_TYPES[file.mimetype]) return cb(null, true);
    const err = new Error("The file must be a JPG, PNG, WEBP image or a PDF");
    err.status = 400;
    cb(err);
  },
});

// Express middleware: one file in the "file" field, clean 400s for bad uploads
const cardUpload = (req, res, next) =>
  cardMulter.single("file")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "The file is too large (maximum 5 MB)" : err.message;
    return res.status(400).json({ success: false, message });
  });

const safeKey = (s) => String(s || "new").replace(/[^A-Za-z0-9_-]/g, "") || "new";

const uploadCardFile = (file, ownerKey) =>
  new Promise((resolve, reject) => {
    const ext = CARD_TYPES[file.mimetype];
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${CARD_FOLDER}/${safeKey(ownerKey)}`,
        resource_type: "image", // PDFs are image resources on Cloudinary too
        public_id: `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
        ...(ext === "pdf" ? {} : { transformation: [{ width: 2000, height: 2000, crop: "limit" }, { quality: "auto" }] }),
      },
      (error, result) =>
        error
          ? reject(error)
          : resolve({
              url: result.secure_url,
              publicId: result.public_id,
              format: result.format || ext,
              name: String(file.originalname || "").slice(0, 120),
            })
    );
    stream.end(file.buffer);
  });

// Request handler factory: upload and return the card details (not saved yet)
const uploadCardHandler = (ownerKeyOf) => async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: "Please choose a file to upload" });
  try {
    const card = await uploadCardFile(req.file, ownerKeyOf(req));
    res.status(201).json({ success: true, data: card });
  } catch (error) {
    console.error("Visiting card upload failed:", error.message);
    res.status(502).json({ success: false, message: "File storage is unavailable. Please try again." });
  }
};

// Only keep card references that point at files we stored
const cleanCard = (card) => {
  if (!card || typeof card !== "object") return null;
  const url = String(card.url || "");
  const publicId = String(card.publicId || "");
  if (!url.startsWith("https://res.cloudinary.com/") || !publicId.startsWith(`${CARD_FOLDER}/`)) return null;
  return {
    url,
    publicId,
    format: String(card.format || "").slice(0, 10),
    name: String(card.name || "").slice(0, 120),
  };
};

// Visiting cards and authorization letters share the same storage
const cardIds = (contacts = []) =>
  new Set(contacts.flatMap((c) => [c?.visitingCard?.publicId, c?.authorizationLetter?.publicId]).filter(Boolean));

// After a save, delete card files no longer used by any contact
const removeUnusedCards = (beforeContacts, afterContacts) => {
  const keep = cardIds(afterContacts);
  cardIds(beforeContacts).forEach((id) => {
    if (!keep.has(id)) cloudinary.uploader.destroy(id, { resource_type: "image" }).catch(() => {});
  });
};

module.exports = { cardUpload, uploadCardHandler, cleanCard, removeUnusedCards, CARD_FOLDER };
