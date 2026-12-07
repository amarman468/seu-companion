export const LANDING_FAQ_ITEMS = [
  {
    q: "Is SEU Companion really 100% free — including PDF downloads?",
    a: "Yes. Unlike paid campus portals, every PDF export (Cover Page Generator, ATS Resume Builder, Exam Routine PNG/PDF), unlimited Marks Tracker courses, Bus Route Map, and AI assistant are 100% free with zero paywalls or watermarks.",
  },
  {
    q: "What grading scale does Southeast University (SEU) use?",
    a: "SEU follows the official Bangladesh UGC 4.00 grading scale: A+ (80-100%, 4.00), A (75-79%, 3.75), A- (70-74%, 3.50), B+ (65-69%, 3.25), B (60-64%, 3.00), B- (55-59%, 2.75), C+ (50-54%, 2.50), C (45-49%, 2.25), D (40-44%, 2.00), and F (<40%, 0.00). Minimum good standing CGPA is 2.00.",
  },
  {
    q: "How does SEU's 75% attendance requirement work?",
    a: "Students need at least 75% attendance in each course to sit for final examinations. Our Attendance Calculator computes both how many classes you can safely skip and how many consecutive classes you need to attend to recover 75%.",
  },
  {
    q: "How are SEU tuition waivers and 40/30/30 installments calculated?",
    a: "Waivers apply to base credit tuition only (not lab or bus fees) and generally require at least 12 registered credits. SEU computes the 40% and 30% installment ceilings on the gross bill first, meaning waivers reduce your 3rd installment first.",
  },
  {
    q: "How are blood donor phone numbers kept safe from scrapers?",
    a: "Donor phone numbers are masked server-side before the page loads and are never exposed in public HTML. Revealing a number requires passing a rate-limited, server-signed human verification check.",
  },
] as const;
