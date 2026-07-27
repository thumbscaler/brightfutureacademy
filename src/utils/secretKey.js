const crypto = require("crypto");
const Student = require("../models/Student");

// A 5-digit shared secret parents enter (with the student's GR #) to link their
// account. 100,000 possible values is enough headroom for a school roster while
// staying short enough for a parent to type/remember; brute-forcing it is bounded by
// the existing auth rate limiter on /auth/register.
async function generateUniqueSecretKey() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = String(crypto.randomInt(0, 100000)).padStart(5, "0");
    // eslint-disable-next-line no-await-in-loop
    const exists = await Student.exists({ secretKey: candidate });
    if (!exists) return candidate;
  }
  throw new Error("Could not generate a unique secret key — please try again");
}

module.exports = { generateUniqueSecretKey };
