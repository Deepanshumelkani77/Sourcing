const express = require("express");
const { protectAdmin } = require("../middleware/authMiddleware");
const c = require("../controllers/employeeTaskController");

// Tasks the main admin assigns to employees. Every signed-in admin user can see
// and update their own tasks; listing, creating and editing all tasks is for the main admin.
const router = express.Router();
router.use(protectAdmin);

router.get("/my", c.myTasks);
router.get("/workload", c.workload);
router.get("/workload/:id", c.employeeWorkload);
router.get("/", c.listTasks);
router.post("/", c.createTask);
router.put("/:id", c.updateTask);
router.delete("/:id", c.deleteTask);
router.patch("/:id/status", c.setStatus);
router.post("/:id/comments", c.addComment);

module.exports = router;
