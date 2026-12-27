const mongoose = require("mongoose");
const EmployeeTask = require("../models/EmployeeTask");
const { TASK_STATUSES, TASK_PRIORITIES, RELATED_TYPES } = require("../models/EmployeeTask");
const Admin = require("../models/Admin");
const Lead = require("../models/Lead");
const FollowUp = require("../models/FollowUp");
const SupplierActivity = require("../models/SupplierActivity");

const isMainAdmin = (req) => req.admin?.role === "main_admin";
const OPEN = ["todo", "in_progress"];
const CLOSED_LEAD = ["Won", "Lost", "Junk", "Duplicate"];
const PEOPLE = "firstName lastName email department";

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error.name === "ValidationError") return fail(res, 400, Object.values(error.errors)[0]?.message || "Invalid task");
    console.error("Employee task error:", error);
    fail(res, 500, "Something went wrong. Please try again.");
  }
};

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const dateOrNull = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Only the fields an admin may set on a task
const taskInput = (body = {}) => {
  const out = {};
  if ("title" in body) out.title = text(body.title, 200);
  if ("description" in body) out.description = text(body.description, 4000);
  if ("priority" in body) out.priority = TASK_PRIORITIES.includes(body.priority) ? body.priority : "medium";
  if ("dueDate" in body) out.dueDate = dateOrNull(body.dueDate);
  if (body.related && typeof body.related === "object") {
    const type = RELATED_TYPES.includes(body.related.type) ? body.related.type : "none";
    const link = text(body.related.link, 300);
    out.related = {
      type,
      label: type === "none" ? "" : text(body.related.label, 200),
      // Only paths inside the admin panel, never outside links
      link: type === "none" || !/^\/[\w\-/?=&.]*$/.test(link) ? "" : link,
    };
  }
  return out;
};

const populateTask = (q) => q.populate("assignedTo", PEOPLE).populate("assignedBy", PEOPLE).populate("history.by", "firstName lastName");

const activeAssignee = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  return Admin.findOne({ _id: id, isActive: true }).select(PEOPLE + " role");
};

const loadTask = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    fail(res, 404, "Task not found");
    return null;
  }
  const task = await EmployeeTask.findById(req.params.id);
  if (!task) {
    fail(res, 404, "Task not found");
    return null;
  }
  return task;
};

/* ---------------- Main admin ---------------- */

// GET /api/admin/tasks?assignedTo=&status=open|todo|in_progress|done|cancelled|overdue&search=
exports.listTasks = wrap(async (req, res) => {
  if (!isMainAdmin(req)) return fail(res, 403, "Only the main admin can see all tasks");
  const { assignedTo, status, search, priority } = req.query;
  const q = {};
  if (assignedTo && mongoose.isValidObjectId(assignedTo)) q.assignedTo = assignedTo;
  if (priority && TASK_PRIORITIES.includes(priority)) q.priority = priority;
  if (status === "open") q.status = { $in: OPEN };
  else if (status === "overdue") Object.assign(q, { status: { $in: OPEN }, dueDate: { $lt: new Date() } });
  else if (TASK_STATUSES.includes(status)) q.status = status;
  if (search) q.title = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  const tasks = await populateTask(EmployeeTask.find(q).sort({ status: 1, dueDate: 1, createdAt: -1 }).limit(500));
  res.json({ success: true, data: tasks });
});

exports.createTask = wrap(async (req, res) => {
  if (!isMainAdmin(req)) return fail(res, 403, "Only the main admin can assign tasks");
  const data = taskInput(req.body);
  if (!data.title) return fail(res, 400, "Task title is required");
  const assignee = await activeAssignee(req.body.assignedTo);
  if (!assignee) return fail(res, 400, "Choose an active employee for this task");
  const task = await EmployeeTask.create({
    ...data,
    assignedTo: assignee._id,
    assignedBy: req.admin._id,
    history: [{ by: req.admin._id, action: "created", status: "todo", note: "" }],
  });
  res.status(201).json({ success: true, message: `Task assigned to ${assignee.firstName}`, data: await populateTask(EmployeeTask.findById(task._id)) });
});

exports.updateTask = wrap(async (req, res) => {
  if (!isMainAdmin(req)) return fail(res, 403, "Only the main admin can edit tasks");
  const task = await loadTask(req, res);
  if (!task) return;
  const data = taskInput(req.body);
  if ("title" in data && !data.title) return fail(res, 400, "Task title is required");
  Object.assign(task, data);
  if (req.body.assignedTo && String(req.body.assignedTo) !== String(task.assignedTo)) {
    const assignee = await activeAssignee(req.body.assignedTo);
    if (!assignee) return fail(res, 400, "Choose an active employee for this task");
    task.assignedTo = assignee._id;
    task.history.push({ by: req.admin._id, action: "reassigned", note: `Reassigned to ${assignee.firstName} ${assignee.lastName}` });
  }
  if (req.body.status && TASK_STATUSES.includes(req.body.status) && req.body.status !== task.status) applyStatus(task, req.body.status, req.admin._id, "");
  else task.history.push({ by: req.admin._id, action: "updated" });
  await task.save();
  res.json({ success: true, message: "Task updated", data: await populateTask(EmployeeTask.findById(task._id)) });
});

exports.deleteTask = wrap(async (req, res) => {
  if (!isMainAdmin(req)) return fail(res, 403, "Only the main admin can delete tasks");
  const task = await loadTask(req, res);
  if (!task) return;
  await task.deleteOne();
  res.json({ success: true, message: "Task deleted" });
});

/* ---------------- Assignee (and main admin) ---------------- */

const applyStatus = (task, status, by, note) => {
  task.status = status;
  if (status === "in_progress" && !task.startedAt) task.startedAt = new Date();
  if (status === "done") {
    task.completedAt = new Date();
    task.completionNote = note || task.completionNote;
  } else {
    task.completedAt = undefined;
  }
  task.history.push({ by, action: "status", status, note });
};

// GET /api/admin/tasks/my?status=open|done|all
exports.myTasks = wrap(async (req, res) => {
  const q = { assignedTo: req.admin._id };
  const { status } = req.query;
  if (!status || status === "open") q.status = { $in: OPEN };
  else if (status === "done") q.status = "done";
  else if (status !== "all") q.status = { $in: OPEN };
  const tasks = await populateTask(EmployeeTask.find(q).sort({ dueDate: 1, createdAt: -1 }).limit(300));
  res.json({ success: true, data: tasks });
});

// PATCH /api/admin/tasks/:id/status { status, note }
exports.setStatus = wrap(async (req, res) => {
  const task = await loadTask(req, res);
  if (!task) return;
  const mine = String(task.assignedTo) === String(req.admin._id);
  if (!mine && !isMainAdmin(req)) return fail(res, 403, "This task is assigned to someone else");
  const status = String(req.body.status || "");
  // Employees move their own work forward; cancelling is for the admin
  const allowed = isMainAdmin(req) ? TASK_STATUSES : ["todo", "in_progress", "done"];
  if (!allowed.includes(status)) return fail(res, 400, "Choose a valid status");
  const note = text(req.body.note, 2000);
  if (status === task.status && !note) return res.json({ success: true, data: await populateTask(EmployeeTask.findById(task._id)) });
  applyStatus(task, status, req.admin._id, note);
  await task.save();
  const msg = { todo: "Task moved back to To do", in_progress: "Task started", done: "Task completed", cancelled: "Task cancelled" }[status];
  res.json({ success: true, message: msg, data: await populateTask(EmployeeTask.findById(task._id)) });
});

// POST /api/admin/tasks/:id/comments { note }
exports.addComment = wrap(async (req, res) => {
  const task = await loadTask(req, res);
  if (!task) return;
  const mine = String(task.assignedTo) === String(req.admin._id);
  if (!mine && !isMainAdmin(req)) return fail(res, 403, "This task is assigned to someone else");
  const note = text(req.body.note, 2000);
  if (!note) return fail(res, 400, "Write a comment first");
  task.history.push({ by: req.admin._id, action: "comment", note });
  await task.save();
  res.json({ success: true, message: "Comment added", data: await populateTask(EmployeeTask.findById(task._id)) });
});

/* ---------------- Workload ---------------- */

// Open work per person: leads, lead follow-ups, supplier follow-ups and tasks
const workloadFor = async (ids) => {
  const now = new Date();
  const match = (field) => ({ [field]: { $in: ids } });
  const group = async (Model, field, extra) => {
    const rows = await Model.aggregate([{ $match: { ...match(field), ...extra } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
  };
  const [leads, followUps, followUpsOverdue, supplier, supplierOverdue, tasks, tasksOverdue, tasksDone30] = await Promise.all([
    group(Lead, "assignedTo", { status: { $nin: CLOSED_LEAD }, qualificationStatus: { $nin: CLOSED_LEAD } }),
    group(FollowUp, "assignedTo", { status: "Scheduled" }),
    group(FollowUp, "assignedTo", { status: "Scheduled", scheduledDate: { $lt: now } }),
    group(SupplierActivity, "handledBy", { followUpStatus: "pending" }),
    group(SupplierActivity, "handledBy", { followUpStatus: "pending", followUpDate: { $lt: now } }),
    group(EmployeeTask, "assignedTo", { status: { $in: OPEN } }),
    group(EmployeeTask, "assignedTo", { status: { $in: OPEN }, dueDate: { $lt: now } }),
    group(EmployeeTask, "assignedTo", { status: "done", completedAt: { $gte: new Date(now - 30 * 864e5) } }),
  ]);
  const out = {};
  ids.forEach((id) => {
    const k = String(id);
    out[k] = {
      activeLeads: leads[k] || 0,
      followUps: followUps[k] || 0,
      followUpsOverdue: followUpsOverdue[k] || 0,
      supplierFollowUps: supplier[k] || 0,
      supplierOverdue: supplierOverdue[k] || 0,
      openTasks: tasks[k] || 0,
      overdueTasks: tasksOverdue[k] || 0,
      tasksDone30: tasksDone30[k] || 0,
    };
    out[k].overdue = out[k].followUpsOverdue + out[k].supplierOverdue + out[k].overdueTasks;
  });
  return out;
};

// GET /api/admin/tasks/workload → { [employeeId]: counts }
exports.workload = wrap(async (req, res) => {
  if (!isMainAdmin(req)) return fail(res, 403, "Only the main admin can see team workload");
  const people = await Admin.find({ role: "employee" }).select("_id");
  res.json({ success: true, data: await workloadFor(people.map((p) => p._id)) });
});

// GET /api/admin/tasks/workload/:id → counts plus this person's open leads and follow-ups
exports.employeeWorkload = wrap(async (req, res) => {
  if (!isMainAdmin(req)) return fail(res, 403, "Only the main admin can see team workload");
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, "Employee not found");
  const id = new mongoose.Types.ObjectId(req.params.id);
  const [counts, leads, followUps, supplier] = await Promise.all([
    workloadFor([id]),
    Lead.find({ assignedTo: id, status: { $nin: CLOSED_LEAD }, qualificationStatus: { $nin: CLOSED_LEAD } })
      .select("leadNumber customerName firstName lastName companyName status qualificationStatus followUpDate createdAt")
      .sort({ updatedAt: -1 })
      .limit(8)
      .lean(),
    FollowUp.find({ assignedTo: id, status: "Scheduled" }).populate("leadId", "customerName firstName lastName companyName").sort({ scheduledDate: 1 }).limit(8).lean(),
    SupplierActivity.find({ handledBy: id, followUpStatus: "pending" }).populate("supplier", "companyName supplierCode").sort({ followUpDate: 1 }).limit(8).lean(),
  ]);
  res.json({ success: true, data: { counts: counts[String(id)], leads, followUps, supplierFollowUps: supplier } });
});
