// Supplier subscription plans: the single source of truth for prices, limits
// and features. The website portal, the admin panel and every server-side
// check read from here, so changing a plan only needs an edit in this file.

// Plans are priced and charged in Chinese yuan (Razorpay needs international payments with CNY enabled)
const CURRENCY = "CNY";
const BILLING_PERIOD_MONTHS = 1;
// Suppliers can renew a paid plan this many days before it ends
const RENEWAL_WINDOW_DAYS = 15;
// Pending invoices are due this many days after they are raised
const INVOICE_DUE_DAYS = 7;

const PLAN_KEYS = ["free", "basic", "professional", "enterprise"];
const PAID_PLAN_KEYS = PLAN_KEYS.filter((k) => k !== "free");

const SUPPORT_LEVELS = {
  standard: "Standard help centre support",
  email: "Email support",
  priority: "Priority support",
  dedicated: "Dedicated account manager with priority support",
};

const ANALYTICS_LEVELS = ["none", "basic", "advanced", "performance"];

const PLANS = {
  free: {
    key: "free",
    name: "Free Plan",
    shortName: "Free",
    rank: 0,
    price: 0,
    audience: "For suppliers who want a basic presence",
    benefits: [
      "Create a company profile",
      "Add unlimited products, 1 published on the website",
      "Basic company information",
      "Standard product display",
      "Limited supplier dashboard access",
      "No featured placement",
    ],
    limits: { products: 1, imagesPerProduct: 0, featuredProducts: 0, brochures: 0, highlights: 0 },
    features: {
      companyLogo: false,
      productImages: false,
      productSpecifications: true,
      verificationBadge: false,
      analytics: "none",
      brandPresentation: false,
      featuredPlacement: false,
      promotionalMedia: false,
      categoryInsights: false,
      customStorefront: false,
      bulkUpload: false,
      accountManager: false,
      priorityOnboarding: false,
      performanceReview: false,
      placementPriority: 0,
      support: "standard",
    },
  },
  basic: {
    key: "basic",
    name: "Basic Plan",
    shortName: "Basic",
    rank: 1,
    price: 425,
    audience: "For small and growing suppliers",
    benefits: [
      "Up to 5 products published on the website",
      "Company profile with logo and contact details",
      "Product images and key specifications",
      "Standard catalogue presentation",
      "Basic profile and product analytics",
      "Supplier verification badge after successful review",
      "Email support",
    ],
    limits: { products: 5, imagesPerProduct: 3, featuredProducts: 0, brochures: 0, highlights: 0 },
    features: {
      companyLogo: true,
      productImages: true,
      productSpecifications: true,
      verificationBadge: true,
      analytics: "basic",
      brandPresentation: false,
      featuredPlacement: false,
      promotionalMedia: false,
      categoryInsights: false,
      customStorefront: false,
      bulkUpload: false,
      accountManager: false,
      priorityOnboarding: false,
      performanceReview: false,
      placementPriority: 1,
      support: "email",
    },
  },
  professional: {
    key: "professional",
    name: "Professional Plan",
    shortName: "Professional",
    rank: 2,
    price: 850,
    audience: "Recommended for established suppliers",
    recommended: true,
    benefits: [
      "Up to 15 products published on the website",
      "Enhanced company profile and brand presentation",
      "Featured product placement opportunities",
      "Priority placement in relevant categories/search results",
      "Advanced product and profile analytics",
      "Product brochures and promotional media",
      "Category visibility insights, where available",
      "Priority support",
    ],
    limits: { products: 15, imagesPerProduct: 6, featuredProducts: 3, brochures: 5, highlights: 0 },
    features: {
      companyLogo: true,
      productImages: true,
      productSpecifications: true,
      verificationBadge: true,
      analytics: "advanced",
      brandPresentation: true,
      featuredPlacement: true,
      promotionalMedia: true,
      categoryInsights: true,
      customStorefront: false,
      bulkUpload: false,
      accountManager: false,
      priorityOnboarding: false,
      performanceReview: false,
      placementPriority: 2,
      support: "priority",
    },
  },
  enterprise: {
    key: "enterprise",
    name: "Enterprise Plan",
    shortName: "Enterprise",
    rank: 3,
    price: 1700,
    audience: "For large manufacturers and established businesses",
    benefits: [
      "Up to 50 products published on the website",
      "Premium customized company storefront",
      "Higher-priority placement in relevant platform sections",
      "Enhanced brand and product promotion opportunities",
      "Advanced catalogue and performance analytics",
      "Bulk product upload assistance",
      "Dedicated account manager",
      "Priority onboarding and support",
      "Periodic account performance review",
    ],
    limits: { products: 50, imagesPerProduct: 10, featuredProducts: 10, brochures: 20, highlights: 6 },
    features: {
      companyLogo: true,
      productImages: true,
      productSpecifications: true,
      verificationBadge: true,
      analytics: "performance",
      brandPresentation: true,
      featuredPlacement: true,
      promotionalMedia: true,
      categoryInsights: true,
      customStorefront: true,
      bulkUpload: true,
      accountManager: true,
      priorityOnboarding: true,
      performanceReview: true,
      placementPriority: 3,
      support: "dedicated",
    },
  },
};

// The plan a feature first appears in, for "Upgrade to ..." prompts
const lowestPlanWith = (test) => PLAN_KEYS.map((k) => PLANS[k]).find(test) || PLANS.enterprise;
const requiredPlanFor = (feature) => lowestPlanWith((p) => !!p.features[feature]);

const getPlan = (key) => PLANS[key] || PLANS.free;
const isPaidPlan = (key) => PAID_PLAN_KEYS.includes(key);
const analyticsAtLeast = (plan, level) =>
  ANALYTICS_LEVELS.indexOf(plan.features.analytics) >= ANALYTICS_LEVELS.indexOf(level);

const DAY = 24 * 60 * 60 * 1000;

const addMonths = (date, months) => {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // 31 Jan + 1 month lands on 3 Mar; pull it back to the last day of February
  if (d.getDate() < day) d.setDate(0);
  return d;
};

// The plan a supplier is entitled to right now. A paid plan whose period has
// ended counts as Free even before the hourly expiry job records it.
const resolveSubscription = (supplier, now = new Date()) => {
  const s = supplier?.subscription || {};
  const storedPlan = PLANS[s.plan] ? s.plan : "free";
  const lapsed = isPaidPlan(storedPlan) && (!s.currentPeriodEnd || new Date(s.currentPeriodEnd) <= now);
  const planKey = lapsed ? "free" : storedPlan;
  const plan = getPlan(planKey);
  const end = isPaidPlan(planKey) ? new Date(s.currentPeriodEnd) : null;
  const daysLeft = end ? Math.max(Math.ceil((end - now) / DAY), 0) : null;

  // "expired" / "cancelled" describe a paid plan that has ended; the supplier is then on Free
  let status = "active";
  if (lapsed) status = s.cancelAtPeriodEnd ? "cancelled" : "expired";
  else if (planKey === "free" && ["expired", "cancelled"].includes(s.status)) status = s.status;

  return {
    plan: planKey,
    planName: plan.name,
    rank: plan.rank,
    price: plan.price,
    currency: CURRENCY,
    status,
    startedAt: s.startedAt || null,
    currentPeriodStart: isPaidPlan(planKey) ? s.currentPeriodStart || null : null,
    currentPeriodEnd: end,
    // Free time from the first-purchase offer, while it is still ahead or running
    bonusStart: isPaidPlan(planKey) && s.bonusEnd && new Date(s.bonusEnd) > now ? s.bonusStart : null,
    bonusEnd: isPaidPlan(planKey) && s.bonusEnd && new Date(s.bonusEnd) > now ? s.bonusEnd : null,
    daysLeft,
    cancelAtPeriodEnd: isPaidPlan(planKey) ? !!s.cancelAtPeriodEnd : false,
    scheduledPlan: isPaidPlan(planKey) && s.scheduledPlan ? s.scheduledPlan : null,
    canRenew: isPaidPlan(planKey) && daysLeft !== null && daysLeft <= RENEWAL_WINDOW_DAYS,
    lastPaidPlan: lapsed ? storedPlan : s.lastPaidPlan || null,
    endedAt: lapsed ? s.currentPeriodEnd || null : s.endedAt || null,
    lastPaymentAt: s.lastPaymentAt || null,
    limits: plan.limits,
    features: plan.features,
  };
};

// What the website and admin panel need to render the plan table
const publicPlans = () =>
  PLAN_KEYS.map((k) => {
    const p = PLANS[k];
    return {
      key: p.key,
      name: p.name,
      shortName: p.shortName,
      rank: p.rank,
      price: p.price,
      currency: CURRENCY,
      billingPeriodMonths: BILLING_PERIOD_MONTHS,
      audience: p.audience,
      recommended: !!p.recommended,
      benefits: p.benefits,
      limits: p.limits,
      features: p.features,
    };
  });

module.exports = {
  CURRENCY,
  BILLING_PERIOD_MONTHS,
  RENEWAL_WINDOW_DAYS,
  INVOICE_DUE_DAYS,
  PLAN_KEYS,
  PAID_PLAN_KEYS,
  PLANS,
  SUPPORT_LEVELS,
  getPlan,
  isPaidPlan,
  requiredPlanFor,
  analyticsAtLeast,
  addMonths,
  resolveSubscription,
  publicPlans,
  DAY,
};
