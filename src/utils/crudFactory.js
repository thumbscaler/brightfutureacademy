const asyncHandler = require("express-async-handler");
const ApiFeatures = require("./apiFeatures");

// Generic CRUD handlers for straightforward resources (Class, Subject, Notice, Gallery, Timetable, ...).
// Resources with cross-collection side effects (Student, Teacher, Fee, Attendance, Result, ...)
// get bespoke controllers instead of using this factory.

function getAll(Model, { searchFields = [], populate = [] } = {}) {
  return asyncHandler(async (req, res) => {
    let query = Model.find();
    populate.forEach((p) => {
      query = query.populate(p);
    });

    const features = new ApiFeatures(query, req.query).search(searchFields).filter().sort().paginate();
    const [data, total] = await Promise.all([features.query, Model.countDocuments()]);

    res.json({
      success: true,
      count: data.length,
      total,
      page: features.pagination.page,
      pages: Math.ceil(total / features.pagination.limit),
      data,
    });
  });
}

function getOne(Model, { populate = [] } = {}) {
  return asyncHandler(async (req, res) => {
    let query = Model.findById(req.params.id);
    populate.forEach((p) => {
      query = query.populate(p);
    });
    const doc = await query;
    if (!doc) {
      res.status(404);
      throw new Error("Resource not found");
    }
    res.json({ success: true, data: doc });
  });
}

function createOne(Model) {
  return asyncHandler(async (req, res) => {
    const doc = await Model.create(req.body);
    res.status(201).json({ success: true, data: doc });
  });
}

function updateOne(Model) {
  return asyncHandler(async (req, res) => {
    const doc = await Model.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!doc) {
      res.status(404);
      throw new Error("Resource not found");
    }
    res.json({ success: true, data: doc });
  });
}

function deleteOne(Model) {
  return asyncHandler(async (req, res) => {
    const doc = await Model.findByIdAndDelete(req.params.id);
    if (!doc) {
      res.status(404);
      throw new Error("Resource not found");
    }
    res.json({ success: true, message: "Deleted successfully" });
  });
}

module.exports = { getAll, getOne, createOne, updateOne, deleteOne };
