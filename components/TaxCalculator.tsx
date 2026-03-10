"use client";

import { useState, useMemo } from "react";

// ─── Tax Data ────────────────────────────────────────────────────────────────

type FilingStatus = "single" | "married" | "mfs" | "hoh";
type EmployeeType = "w2" | "1099";

const TAX_DATA: Record<number, {
  brackets: Record<FilingStatus, { rate: number; min: number; max: number }[]>;
  standardDeduction: Record<FilingStatus, number>;
  ssWageBase: number;
}> = {
  2024: {
    brackets: {
      single: [
        { rate: 0.10, min: 0,       max: 11600 },
        { rate: 0.12, min: 11600,   max: 47150 },
        { rate: 0.22, min: 47150,   max: 100525 },
        { rate: 0.24, min: 100525,  max: 191950 },
        { rate: 0.32, min: 191950,  max: 243725 },
        { rate: 0.35, min: 243725,  max: 609350 },
        { rate: 0.37, min: 609350,  max: Infinity },
      ],
      married: [
        { rate: 0.10, min: 0,       max: 23200 },
        { rate: 0.12, min: 23200,   max: 94300 },
        { rate: 0.22, min: 94300,   max: 201050 },
        { rate: 0.24, min: 201050,  max: 383900 },
        { rate: 0.32, min: 383900,  max: 487450 },
        { rate: 0.35, min: 487450,  max: 731200 },
        { rate: 0.37, min: 731200,  max: Infinity },
      ],
      mfs: [
        { rate: 0.10, min: 0,       max: 11600 },
        { rate: 0.12, min: 11600,   max: 47150 },
        { rate: 0.22, min: 47150,   max: 100525 },
        { rate: 0.24, min: 100525,  max: 191950 },
        { rate: 0.32, min: 191950,  max: 243725 },
        { rate: 0.35, min: 243725,  max: 365600 },
        { rate: 0.37, min: 365600,  max: Infinity },
      ],
      hoh: [
        { rate: 0.10, min: 0,       max: 16550 },
        { rate: 0.12, min: 16550,   max: 63100 },
        { rate: 0.22, min: 63100,   max: 100500 },
        { rate: 0.24, min: 100500,  max: 191950 },
        { rate: 0.32, min: 191950,  max: 243700 },
        { rate: 0.35, min: 243700,  max: 609350 },
        { rate: 0.37, min: 609350,  max: Infinity },
      ],
    },
    standardDeduction: { single: 14600, married: 29200, mfs: 14600, hoh: 21900 },
    ssWageBase: 168600,
  },
  2025: {
    brackets: {
      single: [
        { rate: 0.10, min: 0,       max: 11925 },
        { rate: 0.12, min: 11925,   max: 48475 },
        { rate: 0.22, min: 48475,   max: 103350 },
        { rate: 0.24, min: 103350,  max: 197300 },
        { rate: 0.32, min: 197300,  max: 250525 },
        { rate: 0.35, min: 250525,  max: 626350 },
        { rate: 0.37, min: 626350,  max: Infinity },
      ],
      married: [
        { rate: 0.10, min: 0,       max: 23850 },
        { rate: 0.12, min: 23850,   max: 96950 },
        { rate: 0.22, min: 96950,   max: 206700 },
        { rate: 0.24, min: 206700,  max: 394600 },
        { rate: 0.32, min: 394600,  max: 501050 },
        { rate: 0.35, min: 501050,  max: 751600 },
        { rate: 0.37, min: 751600,  max: Infinity },
      ],
      mfs: [
        { rate: 0.10, min: 0,       max: 11925 },
        { rate: 0.12, min: 11925,   max: 48475 },
        { rate: 0.22, min: 48475,   max: 103350 },
        { rate: 0.24, min: 103350,  max: 197300 },
        { rate: 0.32, min: 197300,  max: 250525 },
        { rate: 0.35, min: 250525,  max: 375800 },
        { rate: 0.37, min: 375800,  max: Infinity },
      ],
      hoh: [
        { rate: 0.10, min: 0,       max: 17000 },
        { rate: 0.12, min: 17000,   max: 64850 },
        { rate: 0.22, min: 64850,   max: 103350 },
        { rate: 0.24, min: 103350,  max: 197300 },
        { rate: 0.32, min: 197300,  max: 250500 },
        { rate: 0.35, min: 250500,  max: 626350 },
        { rate: 0.37, min: 626350,  max: Infinity },
      ],
    },
    standardDeduction: { single: 15750, married: 31500, mfs: 15750, hoh: 23625 },
    ssWageBase: 176100,
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function calcFederalTax(
  taxableIncome: number,
  brackets: { rate: number; min: number; max: number }[]
) {
  let tax = 0;
  let remaining = taxableIncome;
  const breakdown: { rate: number; taxed: number; amount: number }[] = [];
  for (const b of brackets) {
    if (remaining <= 0) break;
    const taxed = Math.min(remaining, b.max - b.min);
    const amount = taxed * b.rate;
    breakdown.push({ rate: b.rate, taxed, amount });
    tax += amount;
    remaining -= taxed;
  }
  return { tax, breakdown: breakdown.filter((b) => b.taxed > 0) };
}

function calcFICA(
  grossIncome: number,
  filing: FilingStatus,
  employeeType: EmployeeType,
  ssWageBase: number
) {
  // 1099: pay both halves (15.3%), but deduct half from income first
  // W-2: employee pays half (7.65%)
  const is1099 = employeeType === "1099";

  // For 1099, net earnings subject to SE tax = 92.35% of gross
  const seIncome = is1099 ? grossIncome * 0.9235 : grossIncome;

  const ssTaxable = Math.min(seIncome, ssWageBase);
  const ssRate = is1099 ? 0.124 : 0.062;
  const medicareRate = is1099 ? 0.029 : 0.0145;

  const ss = ssTaxable * ssRate;
  const medicare = seIncome * medicareRate;

  // Additional Medicare tax: 0.9% over threshold
  const addlMedicareThreshold = filing === "married" ? 250000 : 200000;
  const addlMedicare = Math.max(0, grossIncome - addlMedicareThreshold) * 0.009;

  const totalFica = ss + medicare + addlMedicare;

  // 1099: deduct half of SE tax from gross income (above-the-line deduction)
  const seDeduction = is1099 ? totalFica / 2 : 0;

  return { ss, medicare, addlMedicare, total: totalFica, seDeduction };
}

const fmt = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (n: number) => (n * 100).toFixed(2) + "%";

// ─── Component ───────────────────────────────────────────────────────────────

const FILING_LABELS: Record<FilingStatus, string> = {
  single: "Single",
  married: "Married Jointly",
  mfs: "Married Separately",
  hoh: "Head of Household",
};

export default function TaxCalculator() {
  const [salary, setSalary] = useState("");
  const [filing, setFiling] = useState<FilingStatus>("single");
  const [employeeType, setEmployeeType] = useState<EmployeeType>("w2");
  const [taxYear, setTaxYear] = useState<2024 | 2025>(2025);

  const result = useMemo(() => {
    const gross = parseFloat(salary.replace(/,/g, ""));
    if (!gross || gross <= 0) return null;

    const data = TAX_DATA[taxYear];
    const fica = calcFICA(gross, filing, employeeType, data.ssWageBase);
    const stdDeduction = data.standardDeduction[filing];

    // Taxable income: gross - standard deduction - SE deduction (1099 only)
    const taxableIncome = Math.max(0, gross - stdDeduction - fica.seDeduction);
    const { tax: federalTax, breakdown } = calcFederalTax(taxableIncome, data.brackets[filing]);

    const totalTax = federalTax + fica.total;
    const afterTax = gross - totalTax;
    const effectiveTotal = totalTax / gross;
    const effectiveFederal = federalTax / gross;
    const marginalRate = breakdown.at(-1)?.rate ?? 0;

    return {
      gross,
      stdDeduction,
      seDeduction: fica.seDeduction,
      taxableIncome,
      federalTax,
      breakdown,
      marginalRate,
      fica,
      totalTax,
      afterTax,
      effectiveTotal,
      effectiveFederal,
    };
  }, [salary, filing, employeeType, taxYear]);

  const handleSalary = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9]/g, "");
    setSalary(raw ? Number(raw).toLocaleString("en-US") : "");
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white px-4 py-12">
      {/* Background glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[450px] bg-emerald-500/8 rounded-full blur-[130px]" />
      </div>

      <div className="relative z-10 max-w-2xl mx-auto">

        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 text-xs text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded-full px-4 py-2 mb-6">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
            IRS Federal Brackets · FICA Included
          </div>
          <h1 className="text-5xl font-black tracking-tighter mb-3">
            Federal Tax{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-400">
              Calculator
            </span>
          </h1>
          <p className="text-white/40 text-sm">
            Includes federal income tax + Social Security + Medicare. No state tax.
          </p>
        </div>

        {/* Input card */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6 mb-5 space-y-5">

          {/* Salary */}
          <div>
            <label className="block text-xs text-white/40 uppercase tracking-widest mb-2">
              Pre-Tax Annual Income
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 text-lg">$</span>
              <input
                type="text"
                inputMode="numeric"
                value={salary}
                onChange={handleSalary}
                placeholder="100,000"
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-3.5 text-xl font-semibold focus:outline-none focus:border-emerald-500/60 placeholder-white/15 transition-colors"
              />
            </div>
          </div>

          {/* Tax year */}
          <div>
            <label className="block text-xs text-white/40 uppercase tracking-widest mb-2">
              Tax Year
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([2025, 2024] as const).map((y) => (
                <button
                  key={y}
                  onClick={() => setTaxYear(y)}
                  className={`py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                    taxYear === y
                      ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                      : "bg-white/3 border-white/8 text-white/40 hover:text-white/60"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          {/* Filing status */}
          <div>
            <label className="block text-xs text-white/40 uppercase tracking-widest mb-2">
              Filing Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["single", "married", "mfs", "hoh"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFiling(f)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                    filing === f
                      ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                      : "bg-white/3 border-white/8 text-white/40 hover:text-white/60"
                  }`}
                >
                  {FILING_LABELS[f]}
                </button>
              ))}
            </div>
          </div>

          {/* Employee type */}
          <div>
            <label className="block text-xs text-white/40 uppercase tracking-widest mb-2">
              Employment Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([["w2", "W-2 Employee"], ["1099", "1099 / Self-Employed"]] as const).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setEmployeeType(val)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                    employeeType === val
                      ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                      : "bg-white/3 border-white/8 text-white/40 hover:text-white/60"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {employeeType === "1099" && (
              <p className="text-xs text-yellow-400/70 mt-2">
                ⚠️ As a 1099 worker you pay both halves of FICA (15.3%). Half is deductible above-the-line.
              </p>
            )}
          </div>
        </div>

        {/* Results */}
        {result && (
          <>
            {/* Top summary */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { label: "Total Tax", value: fmt(result.totalTax), color: "text-red-400" },
                { label: "Effective Rate", value: pct(result.effectiveTotal), color: "text-yellow-400" },
                { label: "Take-Home Pay", value: fmt(result.afterTax), color: "text-emerald-400" },
              ].map((s) => (
                <div key={s.label} className="bg-white/3 border border-white/8 rounded-xl p-4 text-center">
                  <p className="text-xs text-white/30 mb-1">{s.label}</p>
                  <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
                </div>
              ))}
            </div>

            {/* Income breakdown */}
            <div className="bg-white/3 border border-white/8 rounded-2xl p-5 mb-4 space-y-2.5">
              <p className="text-xs text-white/30 uppercase tracking-widest mb-3">Income Breakdown</p>

              {[
                { label: "Gross Income", value: fmt(result.gross), dimmed: false },
                { label: `Standard Deduction (${FILING_LABELS[filing]})`, value: `− ${fmt(result.stdDeduction)}`, dimmed: true },
                ...(result.seDeduction > 0
                  ? [{ label: "SE Tax Deduction (½ FICA)", value: `− ${fmt(result.seDeduction)}`, dimmed: true }]
                  : []),
                { label: "Taxable Income", value: fmt(result.taxableIncome), dimmed: false },
              ].map((row) => (
                <div key={row.label} className="flex justify-between text-sm">
                  <span className="text-white/40">{row.label}</span>
                  <span className={row.dimmed ? "text-white/40" : "text-white/80 font-semibold"}>{row.value}</span>
                </div>
              ))}
            </div>

            {/* Tax breakdown */}
            <div className="bg-white/3 border border-white/8 rounded-2xl p-5 mb-4 space-y-2.5">
              <p className="text-xs text-white/30 uppercase tracking-widest mb-3">Tax Breakdown</p>

              {[
                { label: "Federal Income Tax", value: fmt(result.federalTax), sub: `Effective ${pct(result.effectiveFederal)} · Marginal ${pct(result.marginalRate)}` },
                { label: "Social Security", value: fmt(result.fica.ss), sub: employeeType === "1099" ? "12.4% of 92.35% net earnings" : "6.2% of wages" },
                { label: "Medicare", value: fmt(result.fica.medicare), sub: employeeType === "1099" ? "2.9% of 92.35% net earnings" : "1.45% of wages" },
                ...(result.fica.addlMedicare > 0
                  ? [{ label: "Additional Medicare", value: fmt(result.fica.addlMedicare), sub: "0.9% over threshold" }]
                  : []),
              ].map((row) => (
                <div key={row.label} className="flex justify-between items-start">
                  <div>
                    <p className="text-sm text-white/70">{row.label}</p>
                    <p className="text-xs text-white/25">{row.sub}</p>
                  </div>
                  <p className="text-sm font-semibold text-red-400">{row.value}</p>
                </div>
              ))}

              <div className="border-t border-white/8 pt-2.5 flex justify-between">
                <span className="text-sm font-semibold text-white/70">Total Tax</span>
                <span className="text-sm font-bold text-red-400">{fmt(result.totalTax)}</span>
              </div>
            </div>

            {/* Bracket breakdown */}
            <div className="bg-white/3 border border-white/8 rounded-2xl p-5 mb-4">
              <p className="text-xs text-white/30 uppercase tracking-widest mb-4">Federal Bracket Breakdown</p>
              <div className="space-y-4">
                {result.breakdown.map((b) => {
                  const widthPct = Math.min(100, (b.amount / result.federalTax) * 100);
                  return (
                    <div key={b.rate}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-white/50">{(b.rate * 100).toFixed(0)}% bracket</span>
                        <span className="text-white/60">
                          {fmt(b.taxed)} taxed →{" "}
                          <span className="text-red-400 font-semibold">{fmt(b.amount)}</span>
                        </span>
                      </div>
                      <div className="w-full bg-white/5 rounded-full h-1.5">
                        <div
                          className="h-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Paycheck breakdown */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { label: "Monthly", value: fmt(result.afterTax / 12) },
                { label: "Bi-Weekly", value: fmt(result.afterTax / 26) },
                { label: "Weekly", value: fmt(result.afterTax / 52) },
              ].map((s) => (
                <div key={s.label} className="bg-white/2 border border-white/6 rounded-xl p-3 text-center">
                  <p className="text-xs text-white/25 mb-1">{s.label}</p>
                  <p className="text-sm font-semibold text-white/70">{s.value}</p>
                </div>
              ))}
            </div>
          </>
        )}

        <p className="text-center text-xs text-white/15 mt-6">
          Estimates only · Federal taxes only · No state, local, or investment income ·{" "}
          {taxYear} IRS data
        </p>
      </div>
    </div>
  );
}
