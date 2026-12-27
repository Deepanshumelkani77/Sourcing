const mongoose = require("mongoose");

const { Schema } = mongoose;

const TASK_STATUSES = ["todo", "in_progress", "done", "cancelled"];
const TASK_PRIORITIES = ["low", "medium", "high", "urgent"];
const RELATED_TYPES = ["none", "lead", "customer", "supplier", "order", "container", "other"];

// One entry per change, so admin and employee can see the task's history
const historySchema = new Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: "Admin" },
    action: { type: String, trim: true }, // created | updated | status | comment | reassigned
    status: { type: String, enum: [...TASK_STATUSES, ""], default: "" },
    note: { type: String, trim: true, default: "" },
  },
  { _id: true }
);

// A piece of work the main admin assigns to an employee from the Employees page.
const employeeTaskSchema = new Schema(
  {
    title: { type: String, required: [true, "Task title is required"], trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: "", maxlength: 4000 },
    priority: { type: String, enum: TASK_PRIORITIES, default: "medium", index: true },
    status: { type: String, enum: TASK_STATUSES, default: "todo", index: true },
    dueDate: { type: Date, default: null, index: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "Admin", required: [true, "Choose who should do this task"], index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    related: {
      type: { type: String, enum: RELATED_TYPES, default: "none" },
      label: { type: String, trim: true, default: "", maxlength: 200 },
      link: { type: String, trim: true, default: "", maxlength: 300 }, // admin panel path, e.g. /suppliers/<id>
    },
    startedAt: Date,
    completedAt: Date,
    completionNote: { type: String, trim: true, default: "", maxlength: 2000 },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

employeeTaskSchema.index({ assignedTo: 1, status: 1, dueDate: 1 });

const EmployeeTask = mongoose.model("EmployeeTask", employeeTaskSchema);

module.exports = EmployeeTask;
module.exports.TASK_STATUSES = TASK_STATUSES;
module.exports.TASK_PRIORITIES = TASK_PRIORITIES;
module.exports.RELATED_TYPES = RELATED_TYPES;
