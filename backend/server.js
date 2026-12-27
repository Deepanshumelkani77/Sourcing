const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");

const connectDB = require("./config/db");
const userAuthRoutes = require("./routes/userAuthRoutes");
const adminAuthRoutes = require("./routes/adminAuthRoutes");
const productRoutes = require("./routes/productRoutes");
const containerRoutes = require("./routes/containerRoutes");
const orderRoutes = require("./routes/orderRoutes");
const userRoutes = require("./routes/userRoutes");
const issueRoutes = require("./routes/issueRoutes");
const jobRoutes = require("./routes/jobRoutes");
const contactRoutes = require("./routes/contactRoutes");
const quotationRoutes = require("./routes/quotationRoutes");
const sampleRequestRoutes = require("./routes/sampleRequestRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const crmRoutes = require("./routes/crmRoutes");
const chatRoutes = require("./routes/chat");
const sourcingRequestRoutes = require("./routes/sourcingRequestRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const employeeTaskRoutes = require("./routes/employeeTaskRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const blogRoutes = require("./routes/blogRoutes");
const agreementRoutes = require("./routes/agreementRoutes");
const announcementRoutes = require("./routes/announcementRoutes");
const supplierRoutes = require("./routes/supplierRoutes");
const supplierPortalRoutes = require("./routes/supplierPortalRoutes");
const passport = require("./config/passport");
const { googleCallback, facebookCallback } = require("./controllers/userAuthController");

dotenv.config();

const app = express();


/*
|--------------------------------------------------------------------------
| Database
|--------------------------------------------------------------------------
*/

connectDB();


/*
|--------------------------------------------------------------------------
| Middleware
|--------------------------------------------------------------------------
*/

app.use(
  cors({
    origin: ["http://localhost:5173", "http://localhost:5174", "http://localhost:3000", "http://127.0.0.1:5173", "http://127.0.0.1:5174", "https://www.indochinabridge.com", "https://indochinabridge.com", "https://sourcingadmin.vercel.app", "https://sourcing-x379.onrender.com"],
    credentials: true,
  })
);

// Keep the raw body: the Razorpay webhook signature is computed over the exact bytes received
app.use(express.json({
  // Bulk product uploads send up to 500 rows in one request
  limit: "5mb",
  verify: (req, res, buf) => {
    if (req.originalUrl.startsWith("/api/supplier-portal/payments/")) req.rawBody = buf.toString("utf8");
  },
}));

app.use(express.urlencoded({
  extended: true,
}));

app.use(cookieParser());

// Serve static files for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use(passport.initialize());


/*
|--------------------------------------------------------------------------
| Health check
|--------------------------------------------------------------------------
*/

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "IndoChinaBridge API is running",
  });
});


/*
|--------------------------------------------------------------------------
| Routes
|--------------------------------------------------------------------------
*/

app.use(
  "/api/user/auth",
  userAuthRoutes
);

console.log("User auth routes mounted at /api/user/auth");

app.use(
  "/api/admin/auth",
  adminAuthRoutes
);

// Legacy Google OAuth routes for backward compatibility
app.get(
  "/api/auth/google",
  passport.authenticate("google", { scope: ["profile", "email"], session: false })
);

app.get(
  "/api/auth/google/callback",
  passport.authenticate("google", { failureRedirect: "/login", session: false }),
  googleCallback
);

// Legacy Facebook OAuth routes for backward compatibility
app.get(
  "/api/auth/facebook",
  passport.authenticate("facebook", { scope: ["email"], session: false })
);

app.get(
  "/api/auth/facebook/callback",
  passport.authenticate("facebook", { failureRedirect: "/login", session: false }),
  facebookCallback
);

app.use(
  "/api/products",
  productRoutes
);

app.use(
  "/api/containers",
  containerRoutes
);

app.use(
  "/api/orders",
  orderRoutes
);

app.use(
  "/api/users",
  userRoutes
);

app.use(
  "/api/issues",
  issueRoutes
);

app.use(
  "/api/jobs",
  jobRoutes
);

app.use(
  "/api/contact",
  contactRoutes
);

app.use(
  "/api/quotations",
  quotationRoutes
);

app.use(
  "/api/sample-requests",
  sampleRequestRoutes
);

app.use(
  "/api/reviews",
  reviewRoutes
);

app.use(
  "/api/crm",
  crmRoutes
);

app.use(
  "/api/sourcing-requests",
  sourcingRequestRoutes
);

app.use(
  "/api/admin/employees",
  employeeRoutes
);

// Tasks assigned to employees (shown on their dashboard)
app.use("/api/admin/tasks", employeeTaskRoutes);

app.use(
  "/api/services",
  serviceRoutes
);

app.use(
  "/api/upload",
  uploadRoutes
);

app.use(
  "/api/blogs",
  blogRoutes
);

app.use(
  "/api/agreements",
  agreementRoutes
);

app.use(
  "/api/announcements",
  announcementRoutes
);

app.use(
  "/api/suppliers",
  supplierRoutes
);

// Website supplier portal (supplier self-registration and profile management)
app.use(
  "/api/supplier-portal",
  supplierPortalRoutes
);

app.use(
  "/api",
  chatRoutes
);


/*
|--------------------------------------------------------------------------
| Error handler
|--------------------------------------------------------------------------
*/

app.use((err, req, res, next) => {
  console.error(err);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});


/*
|--------------------------------------------------------------------------
| Server
|--------------------------------------------------------------------------
*/

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(
    `Server running on http://localhost:${PORT}`
  );
});

// Ends supplier subscription plans whose billing period is over (hourly)
require("./services/supplierSubscriptionService").startSubscriptionScheduler();
