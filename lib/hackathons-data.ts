export type HackathonMode = "In-Person" | "Online" | "Hybrid";
export type HackathonCategory = "Hackathon" | "ICPC / CP" | "AI / ML" | "Datathon" | "CTF / Cyber";

export interface HackathonEvent {
  id: string;
  title: string;
  organizer: string;
  dateStart: string; // YYYY-MM-DD
  dateEnd?: string; // YYYY-MM-DD
  venue: string;
  mode: HackathonMode;
  category: HackathonCategory;
  prizePool?: string;
  registrationUrl: string;
  summary: string;
  tags: string[];
}

/**
 * Curated Bangladesh & student tech competitions tracker (hackathons, ICPC/NCPC,
 * AI/ML datathons, and cyber CTFs open to SEU & Bangladeshi university students).
 */
export const BANGLADESH_HACKATHONS: HackathonEvent[] = [
  {
    id: "ai-builders-world-congress-2026",
    title: "AI Builders World Congress & Hackathon",
    organizer: "CloudCamp Bangladesh",
    dateStart: "2026-12-26",
    venue: "DIU Campus, Dhaka",
    mode: "In-Person",
    category: "AI / ML",
    prizePool: "BDT 2,00,000+ & Cloud Credits",
    registrationUrl: "https://seu.edu.bd/",
    summary:
      "Full-day hands-on AI agent, RAG, and applied machine learning buildathon open to university teams across Bangladesh.",
    tags: ["AI Agents", "LLM", "Dhaka", "University Teams"],
  },
  {
    id: "bd-winter-code-sprint-2027",
    title: "Bangladesh Inter-University Winter Code Sprint 2027",
    organizer: "BD University Tech Collective",
    dateStart: "2027-01-22",
    dateEnd: "2027-01-23",
    venue: "Dhaka (Tejgaon / Banani Hub)",
    mode: "Hybrid",
    category: "Hackathon",
    prizePool: "BDT 1,50,000",
    registrationUrl: "https://codeforces.com/",
    summary:
      "24-hour product engineering hackathon focused on civic tech, EdTech, and campus automation for undergraduate teams of 2–4.",
    tags: ["Full-Stack", "EdTech", "24h Sprint"],
  },
  {
    id: "seu-intra-programming-spring-2027",
    title: "SEU Intra-University Programming Contest (Spring 2027)",
    organizer: "Southeast Computer Club (SEUCC)",
    dateStart: "2027-02-14",
    venue: "SEU Permanent Campus, Tejgaon",
    mode: "In-Person",
    category: "ICPC / CP",
    prizePool: "Trophies, Certificates & ICPC Team Selection",
    registrationUrl: "https://www.facebook.com/seucc/",
    summary:
      "Official SEU campus ICPC-style team programming contest for CSE, SWE, and ICT students across Junior and Senior divisions.",
    tags: ["SEU Official", "Algorithms", "C++", "ICPC Prep"],
  },
  {
    id: "bd-cyber-shield-ctf-2027",
    title: "Bangladesh University Cyber Shield CTF 2027",
    organizer: "BD Cyber Security Community",
    dateStart: "2027-03-06",
    dateEnd: "2027-03-07",
    venue: "Online (Jeopardy Style)",
    mode: "Online",
    category: "CTF / Cyber",
    prizePool: "BDT 1,00,000 & Training Vouchers",
    registrationUrl: "https://ctftime.org/",
    summary:
      "48-hour Jeopardy Capture-The-Flag covering web security, cryptography, forensics, and cloud defense for student teams.",
    tags: ["Cybersecurity", "Web", "Crypto", "Online"],
  },
  {
    id: "icpc-dhaka-regional-2026",
    title: "ICPC Asia Dhaka Regional Contest 2026",
    organizer: "ICPC Foundation & Host University, Dhaka",
    dateStart: "2026-11-28",
    venue: "Dhaka, Bangladesh",
    mode: "In-Person",
    category: "ICPC / CP",
    prizePool: "World Finals Qualification",
    registrationUrl: "https://icpc.global/",
    summary:
      "Bangladesh's premier collegiate algorithmic programming contest featuring top university teams from across the country.",
    tags: ["ICPC", "Algorithms", "National"],
  },
  {
    id: "nasa-space-apps-dhaka-2026",
    title: "NASA Space Apps Challenge — Dhaka 2026",
    organizer: "BASIS Students' Forum & NASA",
    dateStart: "2026-10-03",
    dateEnd: "2026-10-04",
    venue: "Dhaka & Nationwide Hybrid",
    mode: "Hybrid",
    category: "Hackathon",
    prizePool: "Global Nominee Recognition",
    registrationUrl: "https://www.spaceappschallenge.org/",
    summary:
      "48-hour global innovation marathon solving NASA earth & space data challenges with strong participation from Bangladeshi universities.",
    tags: ["NASA", "Open Data", "Global"],
  },
  {
    id: "bd-national-datathon-2026",
    title: "Bangladesh National University Datathon 2026",
    organizer: "Data Science Bangladesh",
    dateStart: "2026-09-18",
    dateEnd: "2026-09-19",
    venue: "Dhaka, Bangladesh",
    mode: "In-Person",
    category: "Datathon",
    prizePool: "BDT 3,00,000",
    registrationUrl: "https://www.kaggle.com/",
    summary:
      "Real-world predictive modeling and analytics competition using Bangladeshi fintech and urban mobility datasets.",
    tags: ["Python", "ML", "Analytics"],
  },
  {
    id: "buet-cse-fest-hackathon-2026",
    title: "Inter-University CSE Fest Hackathon 2026",
    organizer: "CSE Student Chapters, Dhaka",
    dateStart: "2026-07-11",
    dateEnd: "2026-07-12",
    venue: "Dhaka, Bangladesh",
    mode: "In-Person",
    category: "Hackathon",
    prizePool: "BDT 2,50,000",
    registrationUrl: "https://seu.edu.bd/",
    summary:
      "Flagship 24-hour software & AI engineering hackathon open to undergraduate teams from all private and public universities.",
    tags: ["Software Engineering", "AI", "Inter-University"],
  },
];

export function splitHackathonsByDate(
  events: HackathonEvent[],
  todayIso: string
): { upcoming: HackathonEvent[]; past: HackathonEvent[] } {
  const upcoming: HackathonEvent[] = [];
  const past: HackathonEvent[] = [];
  for (const ev of events) {
    const cutoff = ev.dateEnd || ev.dateStart;
    if (cutoff >= todayIso) {
      upcoming.push(ev);
    } else {
      past.push(ev);
    }
  }
  upcoming.sort((a, b) => a.dateStart.localeCompare(b.dateStart));
  past.sort((a, b) => b.dateStart.localeCompare(a.dateStart));
  return { upcoming, past };
}
