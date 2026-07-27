const ROLES = Object.freeze({
  MANAGEMENT: "management",
  TEACHER: "teacher",
  STUDENT: "student",
  PARENT: "parent",
});

const ROLE_VALUES = Object.values(ROLES);

// Roles that can self-register (and therefore need Management approval before they can log in).
const SELF_REGISTERABLE_ROLES = [ROLES.STUDENT, ROLES.TEACHER, ROLES.PARENT];

const APPROVAL_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
});

// Default grade list, in display order. Management can add sections under these,
// and can extend the subject list per grade, but the grade ladder itself is fixed.
const DEFAULT_GRADES = [
  "Nursery",
  "KG-I",
  "KG-II",
  "1st",
  "2nd",
  "3rd",
  "4th",
  "5th",
  "6th",
  "7th",
  "8th",
  "9th",
  "10th",
];

// Monthly fee (PKR) by grade band.
function monthlyFeeForGrade(gradeName) {
  if (["Nursery", "KG-I", "KG-II"].includes(gradeName)) return 5000;
  if (["1st", "2nd", "3rd", "4th", "5th"].includes(gradeName)) return 4000;
  return 5000; // 6th - 10th
}

const LATE_FEE_AFTER_15TH = 100;
const LATE_FEE_AFTER_MONTH_END = 200;

// Fixed subject master list — Management picks a subset of these per grade.
const SUBJECT_MASTER_LIST = [
  "English",
  "Urdu",
  "Maths",
  "Science",
  "Social Studies",
  "Islamiat",
  "Computer",
  "Sindhi",
  "Physics",
  "Biology",
  "Chemistry",
  "Pakistan Studies",
];

// The school's standard subject set per grade. Used to seed fresh databases and to
// keep an existing database's grade/subject assignments in sync with the curriculum.
const DEFAULT_GRADE_SUBJECTS = {
  Nursery: ["English", "Urdu", "Maths", "Islamiat"],
  "KG-I": ["English", "Urdu", "Maths", "Islamiat", "Computer"],
  "KG-II": ["English", "Urdu", "Maths", "Islamiat", "Computer"],
  "1st": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Islamiat"],
  "2nd": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Islamiat"],
  "3rd": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Sindhi", "Islamiat"],
  "4th": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Sindhi", "Islamiat"],
  "5th": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Sindhi", "Islamiat"],
  "6th": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Sindhi", "Islamiat"],
  "7th": ["English", "Urdu", "Maths", "Science", "Social Studies", "Computer", "Sindhi", "Islamiat"],
  "8th": ["English", "Urdu", "Maths", "Chemistry", "Physics", "Pakistan Studies", "Islamiat", "Computer", "Sindhi"],
  "9th": ["English", "Urdu", "Maths", "Chemistry", "Physics", "Islamiat", "Computer"],
  "10th": ["English", "Maths", "Chemistry", "Physics", "Pakistan Studies", "Computer", "Sindhi"],
};

module.exports = {
  ROLES,
  ROLE_VALUES,
  SELF_REGISTERABLE_ROLES,
  APPROVAL_STATUS,
  DEFAULT_GRADES,
  monthlyFeeForGrade,
  LATE_FEE_AFTER_15TH,
  LATE_FEE_AFTER_MONTH_END,
  SUBJECT_MASTER_LIST,
  DEFAULT_GRADE_SUBJECTS,
};
