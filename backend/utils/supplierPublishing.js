// Plan limits apply to products published on the website, not to products a
// supplier saves in the portal. A product is published when it is verified and
// its website catalogue listing is active.
const Product = require("../models/Product");
const SupplierProduct = require("../models/SupplierProduct");

// Safety cap on how many products one supplier can save in the portal
const MAX_SAVED_PRODUCTS = 200;

const publishedProductIds = async (supplierId) => {
  const linked = await SupplierProduct.find({
    supplier: supplierId,
    source: "supplier_portal",
    "verification.status": "verified",
    product: { $ne: null },
  }).distinct("product");
  if (!linked.length) return [];
  return Product.find({ _id: { $in: linked }, status: "active" }).distinct("_id");
};

const countPublished = async (supplierId) => (await publishedProductIds(supplierId)).length;

module.exports = { MAX_SAVED_PRODUCTS, publishedProductIds, countPublished };
