const ExcelJS = require("exceljs");

const COLUMNS = [
  { header: "Name", key: "name", width: 22 },
  { header: "Email", key: "email", width: 26 },
  { header: "Phone", key: "phone", width: 16 },
  { header: "GR Number", key: "grNumber", width: 16 },
  { header: "Roll Number", key: "rollNumber", width: 14 },
  { header: "Grade", key: "grade", width: 12 },
  { header: "Section", key: "section", width: 10 },
  { header: "Date of Birth (YYYY-MM-DD)", key: "dateOfBirth", width: 22 },
  { header: "Gender (male/female/other)", key: "gender", width: 22 },
  { header: "Blood Group", key: "bloodGroup", width: 12 },
  { header: "Address", key: "address", width: 30 },
  { header: "Guardian Name", key: "guardianName", width: 22 },
  { header: "Guardian Phone", key: "guardianPhone", width: 16 },
  { header: "Guardian Email", key: "guardianEmail", width: 26 },
  { header: "Guardian Occupation", key: "guardianOccupation", width: 20 },
];

async function buildStudentImportTemplate() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Students");
  sheet.columns = COLUMNS;
  sheet.getRow(1).font = { bold: true };

  sheet.addRow({
    name: "Ayesha Khan",
    email: "ayesha.khan@example.com",
    phone: "03001234567",
    grNumber: "GR-1001",
    rollNumber: "5A-01",
    grade: "5th",
    section: "A",
    dateOfBirth: "2015-03-14",
    gender: "female",
    bloodGroup: "O+",
    address: "House 12, Street 5, Karachi",
    guardianName: "Imran Khan",
    guardianPhone: "03007654321",
    guardianEmail: "imran.khan@example.com",
    guardianOccupation: "Engineer",
  });

  return workbook.xlsx.writeBuffer();
}

// Parses an uploaded workbook into row objects. Does not touch the database —
// callers validate/create records and report per-row errors.
async function parseStudentImportFile(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headerRow = sheet.getRow(1);
  const keyByColumn = {};
  headerRow.eachCell((cell, colNumber) => {
    const match = COLUMNS.find((c) => c.header === String(cell.value).trim());
    if (match) keyByColumn[colNumber] = match.key;
  });

  const rows = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // header
    const isEmpty = row.values.slice(1).every((v) => v === null || v === undefined || v === "");
    if (isEmpty) return;

    const data = {};
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = keyByColumn[colNumber];
      if (!key) return;
      let value = cell.value;
      if (value && typeof value === "object" && value instanceof Date) {
        value = value.toISOString().slice(0, 10);
      }
      data[key] = value !== null && value !== undefined ? String(value).trim() : "";
    });

    rows.push({ rowNumber, data });
  });

  return rows;
}

module.exports = { buildStudentImportTemplate, parseStudentImportFile, COLUMNS };
