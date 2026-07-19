const mongoose = require("mongoose");

const feeSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    academicYear: { type: String, required: true },
    month: { type: String, required: true }, // "YYYY-MM", e.g. "2026-08"
    invoiceNumber: { type: String, required: true, unique: true },

    baseAmount: { type: Number, required: true }, // the grade's monthlyFee at generation time
    additionalFees: [
      {
        label: { type: String, trim: true },
        amount: { type: Number },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        addedAt: { type: Date, default: Date.now },
      },
    ],
    lateFee: { type: Number, default: 0 },
    // 0 = no late fee yet, 1 = +100 applied (past the 15th), 2 = +300 total applied (past month end)
    lateFeeStage: { type: Number, default: 0, min: 0, max: 2 },

    amountDue: { type: Number, required: true }, // baseAmount + lateFee + sum(additionalFees.amount)
    amountPaid: { type: Number, default: 0 },

    dueDate: { type: Date, required: true }, // the 15th of `month`
    paidDate: { type: Date },
    paymentMethod: { type: String, trim: true },
    status: {
      type: String,
      enum: ["paid", "pending", "overdue", "partial"],
      default: "pending",
    },
  },
  { timestamps: true }
);

feeSchema.index({ student: 1, month: 1 }, { unique: true });

feeSchema.methods.recomputeAmountDue = function recomputeAmountDue() {
  const additionalTotal = this.additionalFees.reduce((sum, f) => sum + f.amount, 0);
  this.amountDue = this.baseAmount + this.lateFee + additionalTotal;
};

// Re-derives status from amountPaid vs amountDue. Call this any time either changes —
// e.g. a new charge (late fee, additional fee) is added to an invoice that was already
// marked paid, it must fall back to partial/pending rather than keep showing "paid".
feeSchema.methods.recomputeStatus = function recomputeStatus() {
  if (this.amountPaid >= this.amountDue && this.amountDue > 0) {
    this.status = "paid";
  } else if (this.amountPaid > 0) {
    this.status = "partial";
  } else {
    this.status = this.lateFeeStage > 0 ? "overdue" : "pending";
  }
};

// Breaks the invoice into its individual charges (base monthly fee, late fee, each
// additional fee) and allocates amountPaid across them in order, so it's clear exactly
// which charges are still unpaid rather than just a single lump total.
feeSchema.methods.getBreakdown = function getBreakdown() {
  const items = [{ label: "Monthly Fee", amount: this.baseAmount }];
  if (this.lateFee > 0) items.push({ label: "Late Fee", amount: this.lateFee });
  this.additionalFees.forEach((f) => items.push({ label: f.label, amount: f.amount }));

  let remaining = this.amountPaid;
  return items.map((item) => {
    const paidAmount = Math.max(0, Math.min(item.amount, remaining));
    remaining -= paidAmount;
    return {
      label: item.label,
      amount: item.amount,
      paidAmount,
      unpaidAmount: item.amount - paidAmount,
      isPaid: paidAmount >= item.amount,
    };
  });
};

module.exports = mongoose.model("Fee", feeSchema);
