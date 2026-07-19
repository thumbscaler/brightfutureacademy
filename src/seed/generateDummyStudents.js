// Generates a realistic 100-row "legacy records" Excel sheet in the exact format the
// Management > Students > Import from Excel feature expects — useful as sample data to
// demo/test the bulk import, standing in for a school's old spreadsheet of student records.
const path = require("path");
const ExcelJS = require("exceljs");
const { COLUMNS } = require("../utils/studentExcel");
const { DEFAULT_GRADES } = require("../utils/constants");

const MALE_FIRST_NAMES = [
  "Ahmed", "Ali", "Bilal", "Hamza", "Usman", "Hassan", "Hussain", "Faisal", "Imran", "Kamran",
  "Omar", "Saad", "Tariq", "Zain", "Asad", "Waqas", "Adeel", "Danish", "Farhan", "Junaid",
  "Kashif", "Naveed", "Rashid", "Salman", "Shahzad", "Yasir", "Zeeshan", "Haris", "Rayyan", "Ibrahim",
];

const FEMALE_FIRST_NAMES = [
  "Ayesha", "Fatima", "Zainab", "Maryam", "Sana", "Hina", "Amna", "Sara", "Nadia", "Rabia",
  "Sadia", "Uzma", "Bushra", "Farah", "Iqra", "Kiran", "Laiba", "Mehwish", "Noor", "Rida",
  "Sidra", "Tania", "Warda", "Yusra", "Zoya", "Anaya", "Areeba", "Hania", "Mahnoor", "Wania",
];

const LAST_NAMES = [
  "Khan", "Ahmed", "Malik", "Siddiqui", "Qureshi", "Sheikh", "Butt", "Chaudhry", "Raza", "Iqbal",
  "Hussain", "Baig", "Awan", "Abbasi", "Farooq", "Javed", "Mahmood", "Rehman", "Saleem", "Shah",
  "Yousaf", "Zaidi", "Bhatti", "Mirza", "Chishti",
];

const CITIES = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar",
  "Quetta", "Hyderabad", "Sialkot", "Gujranwala", "Sukkur",
];

const OCCUPATIONS_NEUTRAL = [
  "Engineer", "Doctor", "Teacher", "Accountant", "Lawyer", "Government Officer", "Shopkeeper",
  "Bank Manager", "Software Developer", "Architect", "Pharmacist", "Journalist", "Professor",
];
const OCCUPATIONS_MALE_ONLY = ["Businessman", "Police Officer", "Army Officer", "Electrician", "Contractor"];
const OCCUPATIONS_FEMALE_ONLY = ["Businesswoman", "Homemaker"];

function randomOccupation(isMaleGuardian) {
  const pool = [...OCCUPATIONS_NEUTRAL, ...(isMaleGuardian ? OCCUPATIONS_MALE_ONLY : OCCUPATIONS_FEMALE_ONLY)];
  return pick(pool);
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const SECTIONS = ["A", "B", "C"];

const GRADE_AGE = {
  Nursery: 3, "KG-I": 4, "KG-II": 5, "1st": 6, "2nd": 7, "3rd": 8, "4th": 9,
  "5th": 10, "6th": 11, "7th": 12, "8th": 13, "9th": 14, "10th": 15,
};

const GRADE_ROLL_CODE = {
  Nursery: "NUR", "KG-I": "KG1", "KG-II": "KG2", "1st": "1", "2nd": "2", "3rd": "3", "4th": "4",
  "5th": "5", "6th": "6", "7th": "7", "8th": "8", "9th": "9", "10th": "10",
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomDigits(n) {
  let out = "";
  for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 10);
  return out;
}

function randomPhone() {
  return `03${randomDigits(9)}`;
}

function randomDobForAge(age) {
  const year = 2026 - age;
  const month = 1 + Math.floor(Math.random() * 12);
  const day = 1 + Math.floor(Math.random() * 28);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function generate() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Students");
  sheet.columns = COLUMNS;
  sheet.getRow(1).font = { bold: true };

  const rollCounters = {};

  for (let i = 1; i <= 100; i++) {
    const isFemale = Math.random() < 0.5;
    const firstName = isFemale ? pick(FEMALE_FIRST_NAMES) : pick(MALE_FIRST_NAMES);
    const lastName = pick(LAST_NAMES);
    const fullName = `${firstName} ${lastName}`;

    const grade = pick(DEFAULT_GRADES);
    const section = pick(SECTIONS);
    const age = GRADE_AGE[grade];

    const rollKey = `${grade}-${section}`;
    rollCounters[rollKey] = (rollCounters[rollKey] || 0) + 1;
    const rollNumber = `${GRADE_ROLL_CODE[grade]}${section}-${String(rollCounters[rollKey]).padStart(2, "0")}`;

    const guardianIsFather = Math.random() < 0.6;
    const guardianFirstName = guardianIsFather ? pick(MALE_FIRST_NAMES) : pick(FEMALE_FIRST_NAMES);
    const guardianName = `${guardianFirstName} ${lastName}`;

    const emailSlug = `${firstName}.${lastName}${i}`.toLowerCase();
    const guardianEmailSlug = `${guardianFirstName}.${lastName}${i}`.toLowerCase();
    const city = pick(CITIES);

    sheet.addRow({
      name: fullName,
      email: `${emailSlug}@example.com`,
      phone: randomPhone(),
      grNumber: `GR-${3000 + i}`,
      rollNumber,
      grade,
      section,
      dateOfBirth: randomDobForAge(age),
      gender: isFemale ? "female" : "male",
      bloodGroup: pick(BLOOD_GROUPS),
      address: `House ${1 + Math.floor(Math.random() * 200)}, Street ${1 + Math.floor(Math.random() * 40)}, ${city}`,
      guardianName,
      guardianPhone: randomPhone(),
      guardianEmail: `${guardianEmailSlug}@example.com`,
      guardianOccupation: randomOccupation(guardianIsFather),
    });
  }

  const outPath = path.join(__dirname, "..", "..", "..", "docs", "sample-data", "dummy-students-100.xlsx");
  await workbook.xlsx.writeFile(outPath);
  console.log(`Wrote 100 dummy students to ${outPath}`);
}

generate().catch((err) => {
  console.error("Failed to generate dummy students file:", err);
  process.exit(1);
});
