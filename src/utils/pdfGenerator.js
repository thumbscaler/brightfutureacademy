const PDFDocument = require("pdfkit");

const NAVY = "#0a1f44";
const BLUE = "#1d4ed8";

function pipeHeader(doc, title) {
  doc.rect(0, 0, doc.page.width, 90).fill(NAVY);
  doc.fillColor("#ffffff").fontSize(20).text("Bright Future Academy", 40, 30);
  doc.fontSize(12).fillColor("#c7d2fe").text(title, 40, 58);
  doc.fillColor("#000000");
  doc.moveDown(4);
}

function streamAdmitCard(res, { student, exam }) {
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="admit-card-${student.admissionNumber}.pdf"`);
  doc.pipe(res);

  pipeHeader(doc, "Admit Card");

  doc.fontSize(11);
  const rows = [
    ["Student Name", student.user?.name || "-"],
    ["Admission Number", student.admissionNumber],
    ["Grade / Section", student.grade ? `${student.grade.name} - ${student.section?.name || "-"}` : "-"],
    ["Exam", exam.name],
    ["Exam Date", new Date(exam.examDate).toLocaleDateString()],
    ["Academic Year", exam.academicYear],
  ];

  let y = doc.y + 10;
  rows.forEach(([label, value]) => {
    doc.font("Helvetica-Bold").text(`${label}:`, 40, y, { continued: false, width: 160 });
    doc.font("Helvetica").text(String(value), 210, y);
    y += 26;
  });

  doc.moveTo(40, y + 10).lineTo(555, y + 10).strokeColor(BLUE).stroke();
  doc.fontSize(9).fillColor("#666").text(
    "This admit card must be presented at the examination hall. No entry without a valid admit card.",
    40,
    y + 20,
    { width: 515 }
  );

  doc.end();
}

function streamReportCard(res, { student, results, exam }) {
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="report-card-${student.admissionNumber}.pdf"`);
  doc.pipe(res);

  pipeHeader(doc, "Report Card");

  doc.fontSize(11);
  doc.font("Helvetica-Bold").text("Student:", 40, doc.y + 5, { continued: true }).font("Helvetica").text(` ${student.user?.name || "-"}`);
  doc.font("Helvetica-Bold").text("Admission No:", 40, doc.y + 4, { continued: true }).font("Helvetica").text(` ${student.admissionNumber}`);
  doc.font("Helvetica-Bold").text("Grade / Section:", 40, doc.y + 4, { continued: true }).font("Helvetica").text(
    ` ${student.grade ? `${student.grade.name} - ${student.section?.name || "-"}` : "-"}`
  );
  if (exam) {
    doc.font("Helvetica-Bold").text("Exam:", 40, doc.y + 4, { continued: true }).font("Helvetica").text(` ${exam.name}`);
  }

  doc.moveDown(1.5);

  const tableTop = doc.y;
  const colX = { subject: 40, marks: 260, total: 350, grade: 440 };

  doc.font("Helvetica-Bold");
  doc.text("Subject", colX.subject, tableTop);
  doc.text("Marks Obtained", colX.marks, tableTop);
  doc.text("Total Marks", colX.total, tableTop);
  doc.text("Grade", colX.grade, tableTop);
  doc.moveTo(40, tableTop + 16).lineTo(555, tableTop + 16).stroke();

  let rowY = tableTop + 24;
  doc.font("Helvetica");
  let totalObtained = 0;
  let totalMax = 0;

  results.forEach((r) => {
    doc.text(r.subject?.name || "-", colX.subject, rowY);
    doc.text(String(r.marksObtained), colX.marks, rowY);
    doc.text(String(r.exam?.totalMarks ?? "-"), colX.total, rowY);
    doc.text(r.grade || "-", colX.grade, rowY);
    totalObtained += r.marksObtained;
    totalMax += r.exam?.totalMarks || 0;
    rowY += 22;
  });

  doc.moveTo(40, rowY + 4).lineTo(555, rowY + 4).stroke();
  rowY += 16;
  doc.font("Helvetica-Bold").text(`Total: ${totalObtained} / ${totalMax}`, 40, rowY);
  if (totalMax) {
    doc.text(`Percentage: ${((totalObtained / totalMax) * 100).toFixed(1)}%`, 250, rowY);
  }

  doc.end();
}

module.exports = { streamAdmitCard, streamReportCard };
