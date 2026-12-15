export interface CampusPlace {
  id: string;
  name: string;
  floor: string;
  room: string;
  category: "Administration" | "Student Facilities" | "Academic & Labs" | "Support";
  description: string;
  hours?: string;
}

export interface ImportantContact {
  id: string;
  office: string;
  category: "Admissions" | "Accounts" | "Exams & Records" | "Academic" | "Student Welfare";
  handles: string;
  phone?: string;
  email?: string;
  url?: string;
}

export interface SeuPolicyFaqItem {
  id: string;
  category: "Waivers & Tuition" | "Registration & Drop" | "Exams & Grading" | "Campus & Records";
  question: string;
  answer: string;
}

export interface SeuClubInfo {
  id: string;
  name: string;
  shortName: string;
  category: "Tech & Engineering" | "Culture & Debate" | "Sports & Welfare" | "Business & Law";
  description: string;
  activities: string[];
  facebookUrl?: string;
  websiteUrl?: string;
}

export const SEU_CAMPUS_PLACES: CampusPlace[] = [
  {
    id: "admission-office",
    name: "Admission & Promotion Office",
    floor: "Ground Floor",
    room: "Main Lobby Wing",
    category: "Administration",
    description: "New admissions, program transfers, document submission, and campus tours.",
    hours: "9:00 AM – 6:00 PM (Sat–Thu)",
  },
  {
    id: "cafeteria",
    name: "SEU Campus Cafeteria",
    floor: "Ground Floor",
    room: "Cafeteria Hall (200 seats)",
    category: "Student Facilities",
    description: "Student dining hall offering snacks, tea/coffee, and affordable campus meals.",
    hours: "8:30 AM – 7:00 PM",
  },
  {
    id: "photocopy-bookshop",
    name: "Photocopy & Stationery Corner",
    floor: "Ground Floor",
    room: "Service Counter",
    category: "Student Facilities",
    description: "Cover page printing, lab report binding, spiral binding, and course handouts.",
    hours: "8:30 AM – 6:30 PM",
  },
  {
    id: "game-zone",
    name: "Indoor Game Zone & Student Lounge",
    floor: "Ground / Lower Concourse",
    room: "Recreation Zone",
    category: "Student Facilities",
    description: "Table tennis, carrom, chess, and informal student hangout space between classes.",
  },
  {
    id: "medical-center",
    name: "SEU Medical Center",
    floor: "Ground Floor",
    room: "First-Aid & Medical Room",
    category: "Support",
    description: "On-campus medical assistance, first aid, blood pressure checks, and emergency care.",
    hours: "9:00 AM – 5:00 PM",
  },
  {
    id: "accounts-office",
    name: "Accounts & Finance Office",
    floor: "1st Floor",
    room: "Accounts Counter",
    category: "Administration",
    description: "Student ledger checks, tuition installments (40/30/30), bank deposit verification, fines, and waivers.",
    hours: "9:00 AM – 5:00 PM",
  },
  {
    id: "registrar-office",
    name: "Office of the Registrar",
    floor: "2nd Floor",
    room: "Registrar Wing",
    category: "Administration",
    description: "Student records, semester withdrawal, credit transfer, ID card issues, and academic regulations.",
    hours: "9:00 AM – 5:00 PM",
  },
  {
    id: "controller-exams",
    name: "Controller of Examinations Office",
    floor: "2nd Floor",
    room: "Exam Control Wing",
    category: "Administration",
    description: "Exam clash applications, transcripts, provisional certificates, grade sheets, and degree verification.",
    hours: "9:00 AM – 5:00 PM",
  },
  {
    id: "proctor-office",
    name: "Office of the Proctor",
    floor: "2nd Floor",
    room: "Student Welfare Wing",
    category: "Support",
    description: "Campus safety, lost & found reports, code of conduct, and student welfare assistance.",
  },
  {
    id: "central-library",
    name: "SEU Central Library",
    floor: "Library Floor",
    room: "Reading Hall & Digital Zone",
    category: "Academic & Labs",
    description: "Quiet reading tables, textbooks, thesis archive, e-journals, and Wi-Fi study desks.",
    hours: "8:30 AM – 8:00 PM",
  },
  {
    id: "multipurpose-hall",
    name: "Multipurpose Hall & Auditorium",
    floor: "Upper Floor",
    room: "Main Auditorium",
    category: "Student Facilities",
    description: "Seminars, orientations, club fests, programming contest openings, and cultural programs.",
  },
  {
    id: "prayer-room",
    name: "Campus Prayer Room (Male & Female)",
    floor: "Designated Prayer Floor",
    room: "Separate Wudu & Prayer Areas",
    category: "Student Facilities",
    description: "Dedicated prayer spaces with wudu facilities open for all five daily prayers and Jumu'ah.",
  },
  {
    id: "it-office",
    name: "Office of Information Technology (IT)",
    floor: "Academic Wing",
    room: "IT Support Desk",
    category: "Support",
    description: "SEU institutional email (@seu.edu.bd), UMS login resets, and campus Wi-Fi troubleshooting.",
  },
  {
    id: "cse-labs",
    name: "CSE / SWE / ICT Computing & Robotics Labs",
    floor: "Engineering & IT Floors",
    room: "SEU Computer & Hardware Labs",
    category: "Academic & Labs",
    description: "Programming, networking, AI/robotics, and digital logic design lab rooms.",
  },
  {
    id: "eee-textile-labs",
    name: "EEE, Textile & Pharmacy Specialized Labs",
    floor: "Science & Engineering Floors",
    room: "Departmental Lab Wings",
    category: "Academic & Labs",
    description: "Circuits, power systems, textile wet-processing, and pharmaceutical chemistry labs.",
  },
];

export const SEU_IMPORTANT_CONTACTS: ImportantContact[] = [
  {
    id: "admission",
    office: "Department of Admission & Promotion",
    category: "Admissions",
    handles: "Online admission, program transfer, profile updates, and pending document queries",
    phone: "+8801766348518",
    email: "admission@seu.edu.bd",
    url: "https://admission.seu.edu.bd/",
  },
  {
    id: "admission-hotline-2",
    office: "Admission Hotline (Secondary)",
    category: "Admissions",
    handles: "Spring / Summer / Fall admission test schedules, seat availability, and brochure guidance",
    phone: "+8801632261081",
    email: "info@seu.edu.bd",
    url: "https://seu.edu.bd/admissions",
  },
  {
    id: "accounts",
    office: "Accounts & Finance Office",
    category: "Accounts",
    handles: "Student ledger, bank deposit confirmation, online payment, late fines, tuition waivers, and registration holds",
    phone: "+8802226603610",
    email: "accounts@seu.edu.bd",
    url: "https://seu.edu.bd/accounts-and-finance-office",
  },
  {
    id: "controller",
    office: "Controller of Examinations Office",
    category: "Exams & Records",
    handles: "Official transcripts, provisional certificates, exam clash applications, grade reviews, and degree verification",
    phone: "+8802226603610",
    email: "exam@seu.edu.bd",
    url: "https://seu.edu.bd/controller-of-examinations-office",
  },
  {
    id: "registrar",
    office: "Office of the Registrar",
    category: "Exams & Records",
    handles: "Semester drop/withdrawal, course add-drop policy, credit transfer, and official academic notices",
    phone: "+8802226603610",
    email: "registrar@seu.edu.bd",
    url: "https://seu.edu.bd/office-of-the-registrar",
  },
  {
    id: "program-offices",
    office: "Respective Department / Program Offices",
    category: "Academic",
    handles: "Advising permissions, prerequisite overrides, internship letters, testimonials, and department exam notices",
    phone: "+8802226603610",
    email: "info@seu.edu.bd",
    url: "https://seu.edu.bd/programs",
  },
  {
    id: "it-office",
    office: "Office of Information Technology (IT)",
    category: "Student Welfare",
    handles: "UMS password recovery, @seu.edu.bd student email setup, and campus Wi-Fi support",
    email: "it@seu.edu.bd",
    url: "https://seu.edu.bd/office-of-the-information-technology-(IT)",
  },
  {
    id: "library",
    office: "SEU Central Library Office",
    category: "Academic",
    handles: "Library card activation, textbook borrowing, research database access, and clearance",
    email: "library@seu.edu.bd",
    url: "https://seu.edu.bd/library-office",
  },
  {
    id: "proctor",
    office: "Office of the Proctor",
    category: "Student Welfare",
    handles: "Campus safety, lost & found items, emergency support, and student disciplinary queries",
    url: "https://seu.edu.bd/office-of-the-proctor",
  },
  {
    id: "iacp",
    office: "International Affairs & Career Planning (IACP)",
    category: "Student Welfare",
    handles: "Internships, career fairs, resume guidance, exchange opportunities, and alumni networking",
    url: "https://seu.edu.bd/office-of-the-international-affairs-career-planning",
  },
];

export const SEU_POLICY_FAQ: SeuPolicyFaqItem[] = [
  {
    id: "drop-semester-waiver",
    category: "Waivers & Tuition",
    question: "How can a semester be dropped while keeping my tuition waiver?",
    answer:
      "Submit an official Semester Withdrawal / Leave of Absence application through your Department Coordinator and Registrar's Office before the withdrawal deadline (with supporting documents such as medical records if applicable). Taking an unapproved gap without formal leave can suspend merit waivers.",
  },
  {
    id: "course-drop-refund",
    category: "Waivers & Tuition",
    question: "Will tuition fees be refunded or adjusted after dropping a course?",
    answer:
      "During the official Add/Drop period listed in the Academic Calendar, dropped courses are adjusted at 100% in your student ledger. Dropping after the Add/Drop deadline typically carries partial or no tuition adjustment depending on the Registrar's published circular for that semester.",
  },
  {
    id: "waiver-credits-min",
    category: "Waivers & Tuition",
    question: "What are the minimum credits and TGPA required to keep a merit waiver?",
    answer:
      "Undergraduate students generally must register for at least 12 credits (or 9+ credits in certain final/special cases approved by the department) and maintain the required semester TGPA threshold specified in SEU's Scholarship & Waiver policy without 'F' or 'W' grades in that term.",
  },
  {
    id: "installment-plan",
    category: "Waivers & Tuition",
    question: "How does SEU's 40% / 30% / 30% tuition installment plan work?",
    answer:
      "Semester fees are split into three installments: 40% at registration/Add-Drop, 30% before Midterm exams (to clear Midterm admit card), and the final 30% before Final exams (to clear Final admit card). Always check the latest payment notice in SEU Quick Hub.",
  },
  {
    id: "max-credits",
    category: "Registration & Drop",
    question: "What is the maximum number of credits allowed in a semester?",
    answer:
      "For Trimester undergraduate programs (CSE, EEE, BBA, etc.), a normal load is 12–15 credits (up to 15–18 credits for strong CGPA / graduating students with Coordinator approval). Bi-semester programs (Pharmacy & Law) follow higher semester credit loads per their curriculum roadmap.",
  },
  {
    id: "course-drop-procedure",
    category: "Registration & Drop",
    question: "What is the procedure to drop or withdraw from a course?",
    answer:
      "During the Add/Drop window, you can modify courses directly through UMS advising or your department coordinator. After the Add/Drop window closes, submit a Course Withdrawal ('W' grade) request before the withdrawal deadline printed on the official academic calendar.",
  },
  {
    id: "attendance-75",
    category: "Exams & Grading",
    question: "How strictly is SEU's 75% attendance requirement enforced?",
    answer:
      "Students need at least 75% class attendance in each course to sit for the Final Examination as a regular candidate. Attendance below 75% may require medical/special condonation or lead to debarment — use SEU Companion's Attendance Calculator to stay safely above 75%.",
  },
  {
    id: "retake-policy",
    category: "Exams & Grading",
    question: "How do course retakes and grade improvements affect my CGPA?",
    answer:
      "When you retake a course at SEU, the higher grade replaces the earlier attempt in your cumulative CGPA calculation (credits are counted once, not doubled). Non-GPA status grades like W (Withdrawal) and I (Incomplete) do not count in the GPA denominator.",
  },
  {
    id: "exam-clash",
    category: "Exams & Grading",
    question: "What should I do if two of my exams overlap at the same date and time?",
    answer:
      "Use SEU Companion's Exam Routine Clash Detector to confirm the exact overlap, then submit an Exam Clash Application to your Department Office / Controller of Examinations immediately after the routine is published (well before exam week).",
  },
  {
    id: "grading-scale",
    category: "Exams & Grading",
    question: "What grading scale does Southeast University follow?",
    answer:
      "SEU follows the official Bangladesh UGC uniform 4.00 scale: A+ (80–100%, 4.00), A (75–79%, 3.75), A- (70–74%, 3.50), B+ (65–69%, 3.25), B (60–64%, 3.00), B- (55–59%, 2.75), C+ (50–54%, 2.50), C (45–49%, 2.25), D (40–44%, 2.00), and F (<40%, 0.00).",
  },
  {
    id: "transcript-certificate",
    category: "Campus & Records",
    question: "How do I apply for an official transcript or provisional certificate?",
    answer:
      "Complete your departmental, library, and accounts clearances, pay the prescribed fee at Accounts/designated bank, and submit your application to the Controller of Examinations Office. Graduates can verify issued degrees online via degree-verify.seu.edu.bd.",
  },
  {
    id: "seu-email-ums",
    category: "Campus & Records",
    question: "How do I recover my UMS password or activate my @seu.edu.bd student email?",
    answer:
      "Visit the Office of Information Technology (IT) with your valid SEU Student ID card or email it@seu.edu.bd with your full name, 13-digit Student ID, and department for account recovery.",
  },
];

export const SEU_CLUBS: SeuClubInfo[] = [
  {
    id: "seucc",
    name: "Southeast Computer Club (SEUCC)",
    shortName: "SEUCC",
    category: "Tech & Engineering",
    description:
      "Flagship computing community of SEU hosting intra-university programming contests, workshops, hackathons, and ICPC preparation.",
    activities: ["Weekly CP Training", "Intra-SEU Programming Contest", "Web & AI Workshops", "Career Seminars"],
    facebookUrl: "https://www.facebook.com/seucc/",
  },
  {
    id: "seu-robotics",
    name: "SEU Robotics & Innovation Club",
    shortName: "SEU Robotics",
    category: "Tech & Engineering",
    description:
      "Brings together EEE, CSE, SWE, and ICT students to build autonomous bots, IoT prototypes, and compete in national robotics fests.",
    activities: ["Line Follower & Robo Soccer", "Arduino / ESP32 Bootcamps", "National Tech Fests"],
  },
  {
    id: "seu-debate",
    name: "Southeast Debate Club (SEUDC)",
    shortName: "SEUDC",
    category: "Culture & Debate",
    description:
      "Builds public speaking, parliamentary debating, and critical thinking skills for inter-university national debate championships.",
    activities: ["Parliamentary Debate Sessions", "Inter-University Tournaments", "Public Speaking Clinics"],
  },
  {
    id: "seu-cultural",
    name: "Southeast Cultural Society (SEUCS)",
    shortName: "SEUCS",
    category: "Culture & Debate",
    description:
      "Celebrates music, dance, drama, Pohela Boishakh, and national cultural festivals across Southeast University.",
    activities: ["Music & Band Nights", "Stage Drama", "Pohela Boishakh & Victory Day Events"],
  },
  {
    id: "seu-sports",
    name: "Southeast Games & Sports Club",
    shortName: "SEU Sports",
    category: "Sports & Welfare",
    description:
      "Organizes campus cricket, football, badminton, table tennis, chess, and inter-university sports tournaments.",
    activities: ["SEU Premier League Cricket", "Inter-Dept Futsal", "Indoor Table Tennis & Chess"],
  },
  {
    id: "seu-social",
    name: "Southeast Social Services Club",
    shortName: "SEU Social",
    category: "Sports & Welfare",
    description:
      "Student-led humanitarian club running winter cloth drives, blood donation campaigns, flood relief, and community volunteering.",
    activities: ["Campus Blood Donation Drives", "Winter Clothing Distribution", "Emergency Relief Campaigns"],
  },
  {
    id: "seu-photography",
    name: "Southeast University Photography Club",
    shortName: "SEUPC",
    category: "Culture & Debate",
    description:
      "Covers campus events, photo walks across Dhaka, exhibitions, and visual storytelling workshops.",
    activities: ["Campus Photo Walks", "Annual Photo Exhibition", "Editing & Framing Sessions"],
  },
  {
    id: "seu-business",
    name: "Southeast Business Club (SEUBC)",
    shortName: "SEUBC",
    category: "Business & Law",
    description:
      "Connects SBS students with national business case competitions, corporate talks, entrepreneurship fairs, and marketing challenges.",
    activities: ["Business Case Competitions", "Startup & Pitch Nights", "Corporate Grooming"],
  },
  {
    id: "seu-textile",
    name: "Southeast Textile Club",
    shortName: "SEUTC",
    category: "Tech & Engineering",
    description:
      "Supports Textile Engineering students with apparel industry visits, sustainable textile seminars, and technical competitions.",
    activities: ["Factory & Mill Tours", "Industry Expert Seminars", "Textile Innovation Showcase"],
  },
  {
    id: "seu-pharma",
    name: "Southeast Pharma Club",
    shortName: "SEUPC-Pharma",
    category: "Tech & Engineering",
    description:
      "Academic and professional forum for B. Pharm students focusing on healthcare awareness, pharma industry talks, and research.",
    activities: ["Health Awareness Camps", "Pharma Industry Visits", "Research Poster Sessions"],
  },
  {
    id: "seu-moot",
    name: "SEU Law & Moot Court Society",
    shortName: "SEU Moot",
    category: "Business & Law",
    description:
      "Prepares LLB and LLM students for national and international moot court competitions and legal advocacy.",
    activities: ["Mock Trials & Mooting", "Legal Drafting Workshops", "Human Rights Seminars"],
  },
  {
    id: "seu-english",
    name: "SEU English Literary & Language Club",
    shortName: "SEU English",
    category: "Culture & Debate",
    description:
      "Fosters creative writing, literary circles, IELTS/communication practice, and campus magazine publishing.",
    activities: ["Reading Circles", "Creative Writing Contests", "Communication Skill Labs"],
  },
];
