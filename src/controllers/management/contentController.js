const asyncHandler = require("express-async-handler");
const fs = require("fs");
const path = require("path");
const Notice = require("../../models/Notice");
const Gallery = require("../../models/Gallery");
const ContactMessage = require("../../models/ContactMessage");
const Admission = require("../../models/Admission");
const { getAll, getOne, createOne, updateOne, deleteOne } = require("../../utils/crudFactory");

module.exports = {
  // Notices
  getNotices: getAll(Notice, { searchFields: ["title", "content"], populate: [{ path: "postedBy", select: "name role" }, { path: "targetGrade", select: "name" }] }),
  getNotice: getOne(Notice, { populate: ["postedBy", "targetGrade"] }),
  createNotice: asyncHandler(async (req, res) => {
    const notice = await Notice.create({ ...req.body, postedBy: req.user._id });
    res.status(201).json({ success: true, data: notice });
  }),
  updateNotice: updateOne(Notice),
  deleteNotice: deleteOne(Notice),

  // Gallery
  getGalleryImages: getAll(Gallery, { searchFields: ["title", "description"] }),
  createGalleryImage: asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400);
      throw new Error("An image file is required");
    }
    const imageUrl = `/uploads/gallery/${req.file.filename}`;
    const image = await Gallery.create({
      title: req.body.title,
      description: req.body.description,
      category: req.body.category,
      imageUrl,
      uploadedBy: req.user._id,
    });
    res.status(201).json({ success: true, data: image });
  }),
  updateGalleryImage: updateOne(Gallery),
  deleteGalleryImage: asyncHandler(async (req, res) => {
    const image = await Gallery.findByIdAndDelete(req.params.id);
    if (!image) {
      res.status(404);
      throw new Error("Image not found");
    }
    const filePath = path.join(__dirname, "..", "..", "..", image.imageUrl);
    fs.unlink(filePath, () => {});
    res.json({ success: true, message: "Image deleted" });
  }),

  // Contact messages (from public contact form)
  getContactMessages: getAll(ContactMessage, { searchFields: ["name", "email", "subject"] }),
  updateContactMessageStatus: asyncHandler(async (req, res) => {
    const message = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    );
    if (!message) {
      res.status(404);
      throw new Error("Message not found");
    }
    res.json({ success: true, data: message });
  }),
  deleteContactMessage: deleteOne(ContactMessage),

  // Admissions (applications from the public site)
  getAdmissions: getAll(Admission, { searchFields: ["studentName", "guardianName", "guardianEmail"] }),
  getAdmission: getOne(Admission),
  updateAdmissionStatus: asyncHandler(async (req, res) => {
    const { status, notes } = req.body;
    const admission = await Admission.findByIdAndUpdate(
      req.params.id,
      { status, notes },
      { new: true, runValidators: true }
    );
    if (!admission) {
      res.status(404);
      throw new Error("Admission application not found");
    }
    res.json({ success: true, data: admission });
  }),
  deleteAdmission: deleteOne(Admission),
};
