// One-time migration: three-level product taxonomy -> two levels.
//
//   before: mainCategory  >  category     >  subCategory (usually ~ the product name)
//   after:  category      >  subCategory  >  products
//
// For every product (and product translation) that still has `mainCategory`:
//   category    <- old mainCategory
//   subCategory <- old category
//   mainCategory is removed.
// Products with an empty mainCategory keep their category/subCategory as they are
// and are listed at the end so you can check them in the admin panel.
//
// Safe to run more than once: documents without `mainCategory` are skipped.
//
// Usage (from the backend folder):
//   node migrateProductCategories.js           # dry run: shows what would change
//   node migrateProductCategories.js --apply   # writes the changes

const mongoose = require("mongoose");

const COLLECTIONS = [
  { label: "Products", name: "products" },
  { label: "Translations", name: "producttranslations" },
];

const clean = (v) => (typeof v === "string" ? v.trim() : "");

const planFor = (doc) => {
  const main = clean(doc.mainCategory);
  if (!main) {
    return { $unset: { mainCategory: "" } };
  }
  return {
    $set: { category: main, subCategory: clean(doc.category) },
    $unset: { mainCategory: "" },
  };
};

const migrate = async (db, { apply = false, log = console.log } = {}) => {
  const summary = {};

  for (const { label, name } of COLLECTIONS) {
    const col = db.collection(name);
    const docs = await col
      .find({ mainCategory: { $exists: true } })
      .project({ productName: 1, slug: 1, product: 1, language: 1, mainCategory: 1, category: 1, subCategory: 1 })
      .toArray();

    const ops = [];
    const mapping = new Map();
    const unchanged = [];

    for (const doc of docs) {
      const update = planFor(doc);
      ops.push({ updateOne: { filter: { _id: doc._id }, update } });
      if (update.$set) {
        const key = `${clean(doc.mainCategory)} > ${clean(doc.category)}`;
        mapping.set(key, (mapping.get(key) || 0) + 1);
      } else {
        unchanged.push(doc.productName || doc.slug || String(doc.product || doc._id));
      }
    }

    log(`\n${label}: ${docs.length} to migrate`);
    for (const [key, count] of [...mapping].sort()) {
      const [cat, sub] = key.split(" > ");
      log(`  ${String(count).padStart(3)} x  category "${cat}"  /  sub category "${sub}"`);
    }
    if (unchanged.length) {
      log(`  ${unchanged.length} had no main category; kept as they are (please review):`);
      unchanged.forEach((n) => log(`        - ${n}`));
    }

    if (apply && ops.length) {
      const res = await col.bulkWrite(ops, { ordered: false });
      log(`  updated ${res.modifiedCount}`);
    }
    summary[name] = { found: docs.length, remapped: docs.length - unchanged.length, keptAsIs: unchanged.length };
  }

  if (!apply) log("\nDry run only. Re-run with --apply to write these changes.");
  return summary;
};

module.exports = { migrate };

if (require.main === module) {
  require("dotenv").config();
  const apply = process.argv.includes("--apply");

  (async () => {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(`Connected. Mode: ${apply ? "APPLY" : "dry run"}`);
    await migrate(mongoose.connection.db, { apply });
    await mongoose.disconnect();
  })().catch(async (err) => {
    console.error("Migration failed:", err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
