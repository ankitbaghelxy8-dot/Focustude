import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AIStatus,
  DiscoveryRun,
  FocusTubeCategory,
  LearningDashboardData,
  UserProfile,
  VideoItem,
} from '../src/types/focustube.ts';
import { FOCUSTUBE_CATEGORIES } from '../src/types/focustube.ts';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'focustube.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT,
      is_guest INTEGER NOT NULL DEFAULT 0,
      selected_categories TEXT NOT NULL,
      daily_goal_minutes INTEGER NOT NULL DEFAULT 30,
      theme TEXT NOT NULL DEFAULT 'dark',
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      channel_title TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL,
      duration_formatted TEXT NOT NULL,
      view_count INTEGER NOT NULL DEFAULT 0,
      published_at TEXT NOT NULL,
      category TEXT NOT NULL,
      ai_score INTEGER NOT NULL,
      ai_status TEXT NOT NULL,
      ai_reasoning TEXT NOT NULL,
      educational_value INTEGER NOT NULL DEFAULT 85,
      practical_usefulness INTEGER NOT NULL DEFAULT 85,
      clickbait_risk INTEGER NOT NULL DEFAULT 5,
      entertainment_bias INTEGER NOT NULL DEFAULT 10,
      educational_highlights TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      trending_rank INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_saved_videos (
      user_id TEXT NOT NULL,
      video_id TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      PRIMARY KEY (user_id, video_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_watch_history (
      user_id TEXT NOT NULL,
      video_id TEXT NOT NULL,
      watched_seconds INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      last_watched_at TEXT NOT NULL,
      PRIMARY KEY (user_id, video_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_learning_stats (
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      minutes_learned INTEGER NOT NULL DEFAULT 0,
      videos_watched INTEGER NOT NULL DEFAULT 0,
      videos_completed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS discovery_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      query TEXT NOT NULL,
      videos_fetched INTEGER NOT NULL DEFAULT 0,
      videos_approved INTEGER NOT NULL DEFAULT 0,
      videos_held INTEGER NOT NULL DEFAULT 0,
      videos_rejected INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT,
      run_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_videos_status_category ON videos(ai_status, category);
    CREATE INDEX IF NOT EXISTS idx_videos_score ON videos(ai_score DESC);
  `);

  ensureGuestLearner();
  seedDemoEducationalVideos();
}

export const GUEST_USER_ID = 'guest-learner';

function ensureGuestLearner() {
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(GUEST_USER_ID);
  if (!existing) {
    const now = new Date().toISOString();
    const defaultCats = JSON.stringify([
      'Technology & AI',
      'Programming & Coding',
      'Computer Science',
      'Science & Mathematics',
      'Productivity',
    ]);
    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, is_guest, selected_categories, daily_goal_minutes, theme, onboarding_completed, created_at)
      VALUES (?, ?, ?, NULL, 1, ?, 30, 'dark', 0, ?)
    `).run(GUEST_USER_ID, 'guest@focustube.local', 'Focused Learner', defaultCats, now);

    // Seed subtle sample weekly stats for the guest learner so the dashboard chart is alive immediately
    const today = new Date();
    const sampleMinutes = [22, 35, 18, 42, 30, 25, 15];
    const insertStat = db.prepare(`
      INSERT OR IGNORE INTO daily_learning_stats (user_id, date, minutes_learned, videos_watched, videos_completed)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (let i = 6; i >= 1; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const mins = sampleMinutes[6 - i];
      insertStat.run(GUEST_USER_ID, dateStr, mins, Math.max(1, Math.round(mins / 14)), mins >= 30 ? 1 : 0);
    }
  }
}

interface SeedVideo {
  id: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationFormatted: string;
  viewCount: number;
  publishedAt: string;
  category: FocusTubeCategory;
  aiScore: number;
  aiStatus: AIStatus;
  aiReasoning: string;
  educationalValue: number;
  practicalUsefulness: number;
  clickbaitRisk: number;
  entertainmentBias: number;
  educationalHighlights: string[];
  trendingRank: number;
}

const CURATED_DEMO_VIDEOS: SeedVideo[] = [
  {
    id: 'aircAruvnKk',
    title: 'But what is a neural network? | Deep Learning Chapter 1',
    description: 'An intuitive visual introduction to neural networks, layered activations, weights, biases, and handwritten digit recognition by 3Blue1Brown.',
    channelId: 'UCYO_jab_esuFRV4b17AJtAw',
    channelTitle: '3Blue1Brown',
    thumbnailUrl: 'https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg',
    durationSeconds: 1153,
    durationFormatted: '19:13',
    viewCount: 19400000,
    publishedAt: '2017-10-05T14:00:00Z',
    category: 'Technology & AI',
    aiScore: 98,
    aiStatus: 'approved',
    aiReasoning: 'Exceptional mathematical clarity with visual intuition, zero clickbait, and foundational value for machine learning learners.',
    educationalValue: 99,
    practicalUsefulness: 95,
    clickbaitRisk: 2,
    entertainmentBias: 5,
    educationalHighlights: ['Layered neuron activations', 'Weights and biases intuition', 'MNIST digit classification pipeline'],
    trendingRank: 100,
  },
  {
    id: 'zjkBMFhNj_g',
    title: 'Intro to Large Language Models',
    description: 'A 1-hour rigorous technical overview of how Large Language Models work, pre-training, fine-tuning, RLHF, tool use, and security risks by Andrej Karpathy.',
    channelId: 'UCPk8m_r6fkUSYcxGatubVOA',
    channelTitle: 'Andrej Karpathy',
    thumbnailUrl: 'https://i.ytimg.com/vi/zjkBMFhNj_g/hqdefault.jpg',
    durationSeconds: 3585,
    durationFormatted: '59:45',
    viewCount: 4200000,
    publishedAt: '2023-11-23T18:00:00Z',
    category: 'Technology & AI',
    aiScore: 99,
    aiStatus: 'approved',
    aiReasoning: 'Authoritative graduate-level systems walkthrough covering transformer training stages, scaling laws, and practical LLM architectures.',
    educationalValue: 99,
    practicalUsefulness: 98,
    clickbaitRisk: 1,
    entertainmentBias: 3,
    educationalHighlights: ['Pre-training vs RLHF stages', 'Context window as working memory', 'Prompt injection and LLM security'],
    trendingRank: 98,
  },
  {
    id: 'rfscVS0vtbw',
    title: 'Learn Python - Full Course for Beginners',
    description: 'Comprehensive beginner-to-intermediate Python programming curriculum covering variables, functions, loops, OOP, file handling, and modules.',
    channelId: 'UC8butISFwT-Wl7EV0hUK0BQ',
    channelTitle: 'freeCodeCamp.org',
    thumbnailUrl: 'https://i.ytimg.com/vi/rfscVS0vtbw/hqdefault.jpg',
    durationSeconds: 16012,
    durationFormatted: '4:26:52',
    viewCount: 44500000,
    publishedAt: '2018-07-11T15:00:00Z',
    category: 'Programming & Coding',
    aiScore: 96,
    aiStatus: 'approved',
    aiReasoning: 'Structured, distraction-free full curriculum with live coding exercises and clear progression for new developers.',
    educationalValue: 97,
    practicalUsefulness: 98,
    clickbaitRisk: 3,
    entertainmentBias: 4,
    educationalHighlights: ['Data structures and control flow', 'Object-oriented Python classes', 'Building practical CLI projects'],
    trendingRank: 97,
  },
  {
    id: 'DHjqpvDnNGE',
    title: 'TypeScript in 100 Seconds & Practical Type Patterns',
    description: 'Concise breakdown of static typing, interfaces, type narrowing, generics, and compiling TypeScript cleanly for production web apps.',
    channelId: 'UCsBjURrPoezykLs9EqgamOA',
    channelTitle: 'Fireship',
    thumbnailUrl: 'https://i.ytimg.com/vi/zQnBQ4tB3ZA/hqdefault.jpg',
    durationSeconds: 742,
    durationFormatted: '12:22',
    viewCount: 2150000,
    publishedAt: '2022-04-12T16:00:00Z',
    category: 'Programming & Coding',
    aiScore: 91,
    aiStatus: 'approved',
    aiReasoning: 'High-density technical synthesis focused strictly on TypeScript type safety and compiler workflow.',
    educationalValue: 90,
    practicalUsefulness: 94,
    clickbaitRisk: 8,
    entertainmentBias: 15,
    educationalHighlights: ['Static type checking benefits', 'Interfaces vs type aliases', 'Generic utility patterns'],
    trendingRank: 89,
  },
  {
    id: '8hly31xKli0',
    title: 'Algorithms and Data Structures Tutorial - Full Course',
    description: 'University-grade introduction to Big-O complexity, binary search, linked lists, merge sort, recursion, and graph traversal.',
    channelId: 'UC8butISFwT-Wl7EV0hUK0BQ',
    channelTitle: 'freeCodeCamp.org',
    thumbnailUrl: 'https://i.ytimg.com/vi/8hly31xKli0/hqdefault.jpg',
    durationSeconds: 19320,
    durationFormatted: '5:22:00',
    viewCount: 6100000,
    publishedAt: '2021-04-29T14:00:00Z',
    category: 'Computer Science',
    aiScore: 97,
    aiStatus: 'approved',
    aiReasoning: 'Deep foundational computer science instruction with clear algorithmic proofs and step-by-step code analysis.',
    educationalValue: 98,
    practicalUsefulness: 96,
    clickbaitRisk: 2,
    entertainmentBias: 4,
    educationalHighlights: ['Asymptotic Big-O analysis', 'Linked lists & binary trees', 'Divide-and-conquer sorting'],
    trendingRank: 95,
  },
  {
    id: 'LfgP0h3kY9w',
    title: 'MIT 6.824 Distributed Systems: MapReduce & Consensus',
    description: 'MIT lecture exploring fault-tolerant distributed computing, RPC design, MapReduce worker coordination, and Raft consensus guarantees.',
    channelId: 'UCEBb1b_L6zDS3xTUrIALZOw',
    channelTitle: 'MIT OpenCourseWare',
    thumbnailUrl: 'https://i.ytimg.com/vi/cQP8WApzIQQ/hqdefault.jpg',
    durationSeconds: 4720,
    durationFormatted: '1:18:40',
    viewCount: 1650000,
    publishedAt: '2020-02-14T12:00:00Z',
    category: 'Computer Science',
    aiScore: 99,
    aiStatus: 'approved',
    aiReasoning: 'Primary university lecture material with rigorous engineering depth and real distributed systems case studies.',
    educationalValue: 100,
    practicalUsefulness: 95,
    clickbaitRisk: 0,
    entertainmentBias: 2,
    educationalHighlights: ['Fault tolerance & worker recovery', 'Distributed RPC semantics', 'Consensus invariants'],
    trendingRank: 93,
  },
  {
    id: 'WUvTyaaNkzM',
    title: 'The essence of calculus | Chapter 1',
    description: 'Discover how derivatives, integrals, and the fundamental theorem of calculus emerge naturally from measuring circles and motion.',
    channelId: 'UCYO_jab_esuFRV4b17AJtAw',
    channelTitle: '3Blue1Brown',
    thumbnailUrl: 'https://i.ytimg.com/vi/WUvTyaaNkzM/hqdefault.jpg',
    durationSeconds: 1024,
    durationFormatted: '17:04',
    viewCount: 10800000,
    publishedAt: '2017-04-28T15:00:00Z',
    category: 'Science & Mathematics',
    aiScore: 98,
    aiStatus: 'approved',
    aiReasoning: 'Masterclass in mathematical pedagogy turning abstract calculus formulas into crisp geometric reasoning.',
    educationalValue: 99,
    practicalUsefulness: 94,
    clickbaitRisk: 1,
    entertainmentBias: 5,
    educationalHighlights: ['Geometric intuition of area', 'Derivatives as local rate of change', 'Fundamental theorem of calculus'],
    trendingRank: 96,
  },
  {
    id: 'HeQX2HjkcNo',
    title: 'Math Has a Fatal Flaw — Gödel’s Incompleteness Theorem',
    description: 'How Kurt Gödel proved that every sufficiently expressive formal mathematical system contains true statements it cannot prove.',
    channelId: 'UCHnyfMqiRRG1u-2MsSQLbXA',
    channelTitle: 'Veritasium',
    thumbnailUrl: 'https://i.ytimg.com/vi/HeQX2HjkcNo/hqdefault.jpg',
    durationSeconds: 2040,
    durationFormatted: '34:00',
    viewCount: 9400000,
    publishedAt: '2021-05-24T15:00:00Z',
    category: 'Science & Mathematics',
    aiScore: 93,
    aiStatus: 'approved',
    aiReasoning: 'Rigorous historical and logical explanation of Principia Mathematica, Hilbert’s program, and Turing’s halting problem.',
    educationalValue: 94,
    practicalUsefulness: 86,
    clickbaitRisk: 12,
    entertainmentBias: 14,
    educationalHighlights: ['Russell’s Paradox & formal logic', 'Gödel numbering technique', 'Link to Turing computability'],
    trendingRank: 91,
  },
  {
    id: 'IlU-zDU6aQ0',
    title: 'Study Less Study Smart: A 6-Minute Summary of Marty Lobdell',
    description: 'Evidence-based cognitive science strategies for active recall, spaced repetition, focused study blocks, and avoiding passive rereading.',
    channelId: 'UCk1xSvk-2-x_z8r-2z0zKXg',
    channelTitle: 'Thomas Frank',
    thumbnailUrl: 'https://i.ytimg.com/vi/IlU-zDU6aQ0/hqdefault.jpg',
    durationSeconds: 492,
    durationFormatted: '8:12',
    viewCount: 4100000,
    publishedAt: '2017-01-19T15:00:00Z',
    category: 'Education & Career',
    aiScore: 89,
    aiStatus: 'approved',
    aiReasoning: 'Actionable evidence-backed learning methodology distilled clearly for students and self-directed learners.',
    educationalValue: 88,
    practicalUsefulness: 94,
    clickbaitRisk: 10,
    entertainmentBias: 12,
    educationalHighlights: ['25-minute attention decay curve', 'Active recall vs recognition', 'Dedicated study environment cues'],
    trendingRank: 84,
  },
  {
    id: 'HAnw168huqA',
    title: 'Think Fast, Talk Smart: Communication Techniques',
    description: 'Stanford Graduate School of Business lecture by Matt Abrahams teaching structured frameworks for clear, confident technical and executive speaking.',
    channelId: 'UCen6eN7lN_xS7Y1y8J_H6xA',
    channelTitle: 'Stanford Graduate School of Business',
    thumbnailUrl: 'https://i.ytimg.com/vi/HAnw168huqA/hqdefault.jpg',
    durationSeconds: 3495,
    durationFormatted: '58:15',
    viewCount: 38200000,
    publishedAt: '2014-12-04T18:00:00Z',
    category: 'Education & Career',
    aiScore: 95,
    aiStatus: 'approved',
    aiReasoning: 'Institutional university seminar offering immediately usable communication structures for interviews and leadership.',
    educationalValue: 94,
    practicalUsefulness: 97,
    clickbaitRisk: 2,
    entertainmentBias: 8,
    educationalHighlights: ['What-So What-Now What structure', 'Managing speaking anxiety', 'Listening actively in Q&A'],
    trendingRank: 92,
  },
  {
    id: 'PHe0bXAIuk0',
    title: 'How The Economic Machine Works',
    description: 'Clear systems-level visual model explaining credit cycles, productivity growth, interest rates, inflation, and deleveraging.',
    channelId: 'UCq2f_6q0X1M7e0U9m7Q0Z4A',
    channelTitle: 'Principles by Ray Dalio',
    thumbnailUrl: 'https://i.ytimg.com/vi/PHe0bXAIuk0/hqdefault.jpg',
    durationSeconds: 1860,
    durationFormatted: '31:00',
    viewCount: 39100000,
    publishedAt: '2013-09-22T15:00:00Z',
    category: 'Business & Finance',
    aiScore: 94,
    aiStatus: 'approved',
    aiReasoning: 'Coherent macroeconomic primer connecting transactions, central bank levers, and long-term debt cycles.',
    educationalValue: 95,
    practicalUsefulness: 93,
    clickbaitRisk: 3,
    entertainmentBias: 6,
    educationalHighlights: ['Productivity vs short-term debt cycle', 'Central bank interest rate mechanics', 'Beautiful deleveraging balance'],
    trendingRank: 90,
  },
  {
    id: 'WEDIj9JBTC8',
    title: 'Accounting Basics Explained Through a Story',
    description: 'Practical walkthrough of balance sheets, income statements, cash flow statements, and unit economics for founders and analysts.',
    channelId: 'UC7v1kG0_9_P7dD7B3eF3bQg',
    channelTitle: 'Accounting Stuff',
    thumbnailUrl: 'https://i.ytimg.com/vi/WEDIj9JBTC8/hqdefault.jpg',
    durationSeconds: 1110,
    durationFormatted: '18:30',
    viewCount: 2800000,
    publishedAt: '2020-08-11T14:00:00Z',
    category: 'Business & Finance',
    aiScore: 92,
    aiStatus: 'approved',
    aiReasoning: 'Crystal-clear financial literacy lesson translating core accounting equations into concrete business decisions.',
    educationalValue: 92,
    practicalUsefulness: 96,
    clickbaitRisk: 4,
    entertainmentBias: 9,
    educationalHighlights: ['Assets = Liabilities + Equity', 'Accrual vs cash flow timing', 'Reading profit margins accurately'],
    trendingRank: 83,
  },
  {
    id: 'Hu4Yvq-g7_Y',
    title: 'How to Focus Your Brain and Build Deep Work Habits',
    description: 'Neuroscience-grounded explanation of attention residue, dopamine regulation, and structuring uninterrupted cognitive blocks.',
    channelId: 'UC2D2CMWXMOVWx7giW1n3LIg',
    channelTitle: 'Huberman Lab',
    thumbnailUrl: 'https://i.ytimg.com/vi/LG53VxGg0_U/hqdefault.jpg',
    durationSeconds: 1620,
    durationFormatted: '27:00',
    viewCount: 3100000,
    publishedAt: '2022-09-12T13:00:00Z',
    category: 'Personal Development',
    aiScore: 90,
    aiStatus: 'approved',
    aiReasoning: 'Science-based behavioral protocol explaining visual focus triggers and ultradian work cycles without hype.',
    educationalValue: 91,
    practicalUsefulness: 93,
    clickbaitRisk: 7,
    entertainmentBias: 10,
    educationalHighlights: ['90-minute ultradian learning cycles', 'Visual focus narrows cognitive drift', 'Eliminating context switching'],
    trendingRank: 85,
  },
  {
    id: 'TQMbvJNRpLE',
    title: 'Why Procrastination Happens & How to Manage Emotional Triggers',
    description: 'Practical cognitive framing of task aversion, micro-commitments, and self-compassion strategies backed by behavioral psychology.',
    channelId: 'UCJ0-OtVpF0wOKEqT2Z1HEtA',
    channelTitle: 'TED-Ed',
    thumbnailUrl: 'https://i.ytimg.com/vi/arj7oStGLkU/hqdefault.jpg',
    durationSeconds: 845,
    durationFormatted: '14:05',
    viewCount: 15200000,
    publishedAt: '2016-04-06T15:00:00Z',
    category: 'Personal Development',
    aiScore: 88,
    aiStatus: 'approved',
    aiReasoning: 'Concise behavioral insight into executive function and practical friction reduction for consistent execution.',
    educationalValue: 87,
    practicalUsefulness: 91,
    clickbaitRisk: 6,
    entertainmentBias: 16,
    educationalHighlights: ['Emotional regulation over time management', 'Reducing activation energy', 'Concrete next-action framing'],
    trendingRank: 81,
  },
  {
    id: 'juKd26qkNAw',
    title: 'Master English Academic Writing & Essay Structure',
    description: 'Detailed guide to thesis clarity, paragraph cohesion, active voice, transition precision, and eliminating wordiness in English prose.',
    channelId: 'UCrBh3R_E5L8D9uU3rE7_wxg',
    channelTitle: 'English with Lucy',
    thumbnailUrl: 'https://i.ytimg.com/vi/juKd26qkNAw/hqdefault.jpg',
    durationSeconds: 1340,
    durationFormatted: '22:20',
    viewCount: 1900000,
    publishedAt: '2022-03-15T14:00:00Z',
    category: 'English Learning',
    aiScore: 91,
    aiStatus: 'approved',
    aiReasoning: 'Direct, well-structured instruction with concrete sentence rewrites and grammar precision.',
    educationalValue: 92,
    practicalUsefulness: 94,
    clickbaitRisk: 5,
    entertainmentBias: 8,
    educationalHighlights: ['Topic sentences & logical flow', 'Replacing weak modifiers', 'Formal vs conversational register'],
    trendingRank: 82,
  },
  {
    id: 'k547P_22p4M',
    title: 'English Pronunciation & Connected Speech Mechanics',
    description: 'Linguistic breakdown of schwa vowels, word stress rhythm, linking consonants, and natural listening comprehension.',
    channelId: 'UCsH3eJ2oR_2rP3O_9M4p7hQ',
    channelTitle: 'Rachel’s English',
    thumbnailUrl: 'https://i.ytimg.com/vi/M0d_P2G9T4Y/hqdefault.jpg',
    durationSeconds: 1080,
    durationFormatted: '18:00',
    viewCount: 1420000,
    publishedAt: '2021-11-08T16:00:00Z',
    category: 'English Learning',
    aiScore: 90,
    aiStatus: 'approved',
    aiReasoning: 'Phonetic precision and repeatable articulation drills tailored for intermediate and advanced English learners.',
    educationalValue: 91,
    practicalUsefulness: 93,
    clickbaitRisk: 4,
    entertainmentBias: 6,
    educationalHighlights: ['Schwa reduction in rapid speech', 'Syllable stress timing', 'Consonant linking rules'],
    trendingRank: 78,
  },
  {
    id: 'xuCn8ux2gbs',
    title: 'The Silk Road and Ancient Trade Networks | World History',
    description: 'How overland and maritime trade routes connected East Asia, Persia, and the Mediterranean, transforming technology, disease, and ideas.',
    channelId: 'UCX6b17PVsYBQ0ip5gyeme-Q',
    channelTitle: 'CrashCourse',
    thumbnailUrl: 'https://i.ytimg.com/vi/vfe-eNq-Qyg/hqdefault.jpg',
    durationSeconds: 695,
    durationFormatted: '11:35',
    viewCount: 7300000,
    publishedAt: '2012-03-22T17:00:00Z',
    category: 'History & Geography',
    aiScore: 91,
    aiStatus: 'approved',
    aiReasoning: 'High-information historical synthesis explaining economic interdependence and cultural diffusion clearly.',
    educationalValue: 93,
    practicalUsefulness: 84,
    clickbaitRisk: 4,
    entertainmentBias: 15,
    educationalHighlights: ['Nomadic pastoralists as trade bridges', 'Diffusion of paper & metallurgy', 'Economic impact of maritime routes'],
    trendingRank: 86,
  },
  {
    id: 'o8Z4Z2h0E6k',
    title: 'Why Geography Shaped Modern Geopolitics & Trade Corridors',
    description: 'Cartographic analysis of navigable rivers, mountain barriers, warm-water ports, and agricultural basins across continents.',
    channelId: 'UC9RM-iSvTu1uPJb8X5yp3EQ',
    channelTitle: 'Wendover Productions',
    thumbnailUrl: 'https://i.ytimg.com/vi/3u3x9r9q6yQ/hqdefault.jpg',
    durationSeconds: 1410,
    durationFormatted: '23:30',
    viewCount: 4850000,
    publishedAt: '2023-06-18T15:00:00Z',
    category: 'History & Geography',
    aiScore: 92,
    aiStatus: 'approved',
    aiReasoning: 'Analytical geographic framing grounded in logistics, topography, and historical infrastructure constraints.',
    educationalValue: 93,
    practicalUsefulness: 88,
    clickbaitRisk: 6,
    entertainmentBias: 10,
    educationalHighlights: ['River basin transport economics', 'Maritime choke points', 'Topography and state boundaries'],
    trendingRank: 87,
  },
  {
    id: 'k3eG0V5z3nM',
    title: 'Electrical Wiring & Multimeter Diagnostics for Beginners',
    description: 'Hands-on practical tutorial on safely measuring AC/DC voltage, continuity testing, circuit breakers, and diagnosing household faults.',
    channelId: 'UCb0MyFR6OSvS7d6h1L9r2XQ',
    channelTitle: 'Engineering Mindset',
    thumbnailUrl: 'https://i.ytimg.com/vi/bF3OyQ3HwfU/hqdefault.jpg',
    durationSeconds: 1245,
    durationFormatted: '20:45',
    viewCount: 3400000,
    publishedAt: '2021-07-19T14:00:00Z',
    category: 'Practical Skills',
    aiScore: 94,
    aiStatus: 'approved',
    aiReasoning: 'Directly applicable hands-on technical skill with explicit safety procedures and clear circuit visuals.',
    educationalValue: 93,
    practicalUsefulness: 98,
    clickbaitRisk: 3,
    entertainmentBias: 5,
    educationalHighlights: ['Safe multimeter probe placement', 'Continuity & resistance testing', 'Common residential fault diagnosis'],
    trendingRank: 88,
  },
  {
    id: 'sV7d6f8g9hJ',
    title: 'Essential First Aid, CPR & Emergency Response Principles',
    description: 'Step-by-step medical emergency guidance covering scene safety, CPR compression cadence, choking response, and bleeding control.',
    channelId: 'UC7kG0_9_P7dD7B3eF3bQg99',
    channelTitle: 'ProTrainings Medical',
    thumbnailUrl: 'https://i.ytimg.com/vi/hizBdM1Ob68/hqdefault.jpg',
    durationSeconds: 980,
    durationFormatted: '16:20',
    viewCount: 2200000,
    publishedAt: '2022-01-10T12:00:00Z',
    category: 'Practical Skills',
    aiScore: 96,
    aiStatus: 'approved',
    aiReasoning: 'Life-saving practical instruction presented cleanly with clinical accuracy and zero fluff.',
    educationalValue: 95,
    practicalUsefulness: 99,
    clickbaitRisk: 1,
    entertainmentBias: 2,
    educationalHighlights: ['100-120 BPM compression cadence', 'Recovery position protocol', 'Direct pressure hemorrhage control'],
    trendingRank: 85,
  },
  {
    id: 'gEx8P1q2R3s',
    title: 'Constitutional Framework & Public Policy Revision Lecture',
    description: 'Structured competitive exam preparation covering separation of powers, federal structure, judicial review, and legislative procedures.',
    channelId: 'UC7Pq3ko42YpkCB_Q4E981jw',
    channelTitle: 'Khan Academy',
    thumbnailUrl: 'https://i.ytimg.com/vi/bO7FQsCcbD8/hqdefault.jpg',
    durationSeconds: 1740,
    durationFormatted: '29:00',
    viewCount: 1850000,
    publishedAt: '2020-09-02T14:00:00Z',
    category: 'Government Exam Preparation',
    aiScore: 95,
    aiStatus: 'approved',
    aiReasoning: 'High-yield civil service and civics revision lecture focused purely on testable concepts and constitutional articles.',
    educationalValue: 96,
    practicalUsefulness: 95,
    clickbaitRisk: 1,
    entertainmentBias: 3,
    educationalHighlights: ['Checks and balances mechanics', 'Federal vs state jurisdiction', 'Landmark constitutional amendments'],
    trendingRank: 80,
  },
  {
    id: 'qAp9T2u3V4w',
    title: 'Quantitative Aptitude: Probability, Ratios & Data Interpretation',
    description: 'Timed problem-solving session for competitive exams covering conditional probability, weighted averages, and rapid ratio estimation.',
    channelId: 'UC3w_X7H9J4v_8q9Q0Z7Z8Zg',
    channelTitle: 'MIT OpenCourseWare',
    thumbnailUrl: 'https://i.ytimg.com/vi/1uW4B_7fA2s/hqdefault.jpg',
    durationSeconds: 2180,
    durationFormatted: '36:20',
    viewCount: 1120000,
    publishedAt: '2021-08-21T10:00:00Z',
    category: 'Government Exam Preparation',
    aiScore: 93,
    aiStatus: 'approved',
    aiReasoning: 'Methodical quantitative reasoning drills with clear worked examples ideal for civil service and aptitude exams.',
    educationalValue: 94,
    practicalUsefulness: 95,
    clickbaitRisk: 2,
    entertainmentBias: 4,
    educationalHighlights: ['Bayes theorem shortcuts', 'Weighted average balance method', 'Table & chart estimation drills'],
    trendingRank: 77,
  },
  {
    id: 'tN5m6p7q8rS',
    title: 'Building a Second Brain: Zettelkasten & Evergreen Notes',
    description: 'Practical knowledge management workflow for researchers and engineers: atomic notes, spaced synthesis, and retrieval-first tagging.',
    channelId: 'UCG-KntY7aVnIGXYEBQvmBAQ',
    channelTitle: 'Ali Abdaal',
    thumbnailUrl: 'https://i.ytimg.com/vi/f8Z9b0xZ7M4/hqdefault.jpg',
    durationSeconds: 1185,
    durationFormatted: '19:45',
    viewCount: 2650000,
    publishedAt: '2022-05-10T14:00:00Z',
    category: 'Productivity',
    aiScore: 87,
    aiStatus: 'approved',
    aiReasoning: 'Practical workflow demonstration for organizing technical reading into reusable writing and study output.',
    educationalValue: 86,
    practicalUsefulness: 92,
    clickbaitRisk: 9,
    entertainmentBias: 14,
    educationalHighlights: ['Atomic concept notes vs folders', 'Literature-to-permanent note workflow', 'Connecting ideas across domains'],
    trendingRank: 79,
  },
  {
    id: 'pX4y5z6a7bC',
    title: 'Time-Blocking & Deep Focus Scheduling for Engineers',
    description: 'How to structure weekly capacity budgets, batch shallow admin tasks, and protect uninterrupted 2-hour maker blocks.',
    channelId: 'UCOk-gHyjyEi8q9J8q7wZg',
    channelTitle: 'Cal Newport Deep Questions',
    thumbnailUrl: 'https://i.ytimg.com/vi/h5EofwRzit0/hqdefault.jpg',
    durationSeconds: 1520,
    durationFormatted: '25:20',
    viewCount: 980000,
    publishedAt: '2023-02-07T16:00:00Z',
    category: 'Productivity',
    aiScore: 94,
    aiStatus: 'approved',
    aiReasoning: 'Focused, zero-fluff operational guide to cognitive scheduling and intentional technology boundaries.',
    educationalValue: 92,
    practicalUsefulness: 97,
    clickbaitRisk: 2,
    entertainmentBias: 4,
    educationalHighlights: ['Multi-scale weekly planning', 'Fixed-schedule productivity rules', 'Shutdown ritual for mental recovery'],
    trendingRank: 88,
  },
];

function seedDemoEducationalVideos() {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM videos').get() as { cnt: number };
  if (countRow.cnt > 0) {
    return;
  }

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO videos (
      id, title, description, channel_id, channel_title, thumbnail_url,
      duration_seconds, duration_formatted, view_count, published_at,
      category, ai_score, ai_status, ai_reasoning,
      educational_value, practical_usefulness, clickbait_risk, entertainment_bias,
      educational_highlights, is_demo, trending_rank, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, 1, ?, ?, ?
    )
  `);

  const insertMany = db.transaction((items: SeedVideo[]) => {
    for (const v of items) {
      insert.run(
        v.id,
        v.title,
        v.description,
        v.channelId,
        v.channelTitle,
        v.thumbnailUrl,
        v.durationSeconds,
        v.durationFormatted,
        v.viewCount,
        v.publishedAt,
        v.category,
        v.aiScore,
        v.aiStatus,
        v.aiReasoning,
        v.educationalValue,
        v.practicalUsefulness,
        v.clickbaitRisk,
        v.entertainmentBias,
        JSON.stringify(v.educationalHighlights),
        v.trendingRank,
        now,
        now
      );
    }
  });

  insertMany(CURATED_DEMO_VIDEOS);
}

export function mapVideoRow(row: Record<string, unknown>, extra?: { watchedSeconds?: number; completed?: boolean; saved?: boolean }): VideoItem {
  let highlights: string[] = [];
  try {
    highlights = JSON.parse(String(row.educational_highlights || '[]'));
  } catch {
    highlights = [];
  }
  const cat = String(row.category);
  const validCategory = (FOCUSTUBE_CATEGORIES as readonly string[]).includes(cat)
    ? (cat as FocusTubeCategory)
    : 'Technology & AI';

  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    channelId: String(row.channel_id),
    channelTitle: String(row.channel_title),
    thumbnailUrl: String(row.thumbnail_url),
    durationSeconds: Number(row.duration_seconds),
    durationFormatted: String(row.duration_formatted),
    viewCount: Number(row.view_count),
    publishedAt: String(row.published_at),
    category: validCategory,
    aiScore: Number(row.ai_score),
    aiStatus: String(row.ai_status) as AIStatus,
    aiReasoning: String(row.ai_reasoning),
    educationalValue: Number(row.educational_value),
    practicalUsefulness: Number(row.practical_usefulness),
    clickbaitRisk: Number(row.clickbait_risk),
    entertainmentBias: Number(row.entertainment_bias),
    educationalHighlights: highlights,
    isDemo: Boolean(row.is_demo),
    trendingRank: Number(row.trending_rank),
    createdAt: String(row.created_at),
    watchedSeconds: extra?.watchedSeconds ?? (row.watched_seconds !== undefined ? Number(row.watched_seconds) : undefined),
    completed: extra?.completed ?? (row.completed !== undefined ? Boolean(row.completed) : undefined),
    saved: extra?.saved ?? (row.is_saved !== undefined ? Boolean(row.is_saved) : undefined),
  };
}

export function mapUserRow(row: Record<string, unknown>): UserProfile {
  let categories: FocusTubeCategory[] = [];
  try {
    categories = JSON.parse(String(row.selected_categories || '[]'));
  } catch {
    categories = ['Technology & AI', 'Programming & Coding'];
  }
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    isGuest: Boolean(row.is_guest),
    selectedCategories: categories,
    dailyGoalMinutes: Number(row.daily_goal_minutes),
    theme: String(row.theme) === 'light' ? 'light' : 'dark',
    onboardingCompleted: Boolean(row.onboarding_completed),
  };
}

export function upsertVideoRecord(video: Omit<VideoItem, 'createdAt' | 'watchedSeconds' | 'completed' | 'saved'>) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO videos (
      id, title, description, channel_id, channel_title, thumbnail_url,
      duration_seconds, duration_formatted, view_count, published_at,
      category, ai_score, ai_status, ai_reasoning,
      educational_value, practical_usefulness, clickbait_risk, entertainment_bias,
      educational_highlights, is_demo, trending_rank, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      view_count = excluded.view_count,
      ai_score = excluded.ai_score,
      ai_status = excluded.ai_status,
      ai_reasoning = excluded.ai_reasoning,
      educational_value = excluded.educational_value,
      practical_usefulness = excluded.practical_usefulness,
      clickbait_risk = excluded.clickbait_risk,
      entertainment_bias = excluded.entertainment_bias,
      educational_highlights = excluded.educational_highlights,
      trending_rank = excluded.trending_rank,
      updated_at = excluded.updated_at
  `).run(
    video.id,
    video.title,
    video.description,
    video.channelId,
    video.channelTitle,
    video.thumbnailUrl,
    video.durationSeconds,
    video.durationFormatted,
    video.viewCount,
    video.publishedAt,
    video.category,
    video.aiScore,
    video.aiStatus,
    video.aiReasoning,
    video.educationalValue,
    video.practicalUsefulness,
    video.clickbaitRisk,
    video.entertainmentBias,
    JSON.stringify(video.educationalHighlights),
    video.isDemo ? 1 : 0,
    video.trendingRank,
    now,
    now
  );
}

export function getDashboardData(userId: string): LearningDashboardData {
  const userRow = db.prepare('SELECT daily_goal_minutes FROM users WHERE id = ?').get(userId) as { daily_goal_minutes: number } | undefined;
  const dailyGoalMinutes = userRow?.daily_goal_minutes ?? 30;

  const totals = db.prepare(`
    SELECT
      COUNT(*) as total_watched,
      SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) as total_completed
    FROM user_watch_history
    WHERE user_id = ? AND (watched_seconds > 0 OR completed = 1)
  `).get(userId) as { total_watched: number; total_completed: number | null };

  const minutesRow = db.prepare(`
    SELECT COALESCE(SUM(minutes_learned), 0) as total_minutes
    FROM daily_learning_stats
    WHERE user_id = ?
  `).get(userId) as { total_minutes: number };

  const savedRow = db.prepare(`
    SELECT COUNT(*) as saved_count FROM user_saved_videos WHERE user_id = ?
  `).get(userId) as { saved_count: number };

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const weeklyStats: LearningDashboardData['weeklyStats'] = [];
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const statStmt = db.prepare(`
    SELECT minutes_learned, videos_watched, videos_completed
    FROM daily_learning_stats
    WHERE user_id = ? AND date = ?
  `);

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const row = statStmt.get(userId, dateStr) as { minutes_learned: number; videos_watched: number; videos_completed: number } | undefined;
    weeklyStats.push({
      date: dateStr,
      label: dayLabels[d.getDay()],
      minutesLearned: row?.minutes_learned ?? 0,
      videosWatched: row?.videos_watched ?? 0,
      videosCompleted: row?.videos_completed ?? 0,
    });
  }

  const todayMinutes = weeklyStats[weeklyStats.length - 1]?.minutesLearned ?? 0;

  // Compute learning streak (consecutive days backwards from today or yesterday with >0 minutes learned)
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const row = statStmt.get(userId, dateStr) as { minutes_learned: number } | undefined;
    if ((row?.minutes_learned ?? 0) > 0) {
      streak++;
    } else if (i === 0) {
      // Allow today to still be in progress if yesterday had activity
      continue;
    } else {
      break;
    }
  }

  const historyRows = db.prepare(`
    SELECT
      h.video_id, h.watched_seconds, h.completed, h.last_watched_at,
      v.title, v.channel_title, v.category, v.duration_seconds, v.duration_formatted, v.ai_score, v.thumbnail_url
    FROM user_watch_history h
    JOIN videos v ON v.id = h.video_id
    WHERE h.user_id = ?
    ORDER BY h.last_watched_at DESC
    LIMIT 12
  `).all(userId) as Array<Record<string, unknown>>;

  const recentHistory = historyRows.map((r) => ({
    videoId: String(r.video_id),
    title: String(r.title),
    channelTitle: String(r.channel_title),
    category: String(r.category) as FocusTubeCategory,
    durationSeconds: Number(r.duration_seconds),
    durationFormatted: String(r.duration_formatted),
    watchedSeconds: Number(r.watched_seconds),
    completed: Boolean(r.completed),
    aiScore: Number(r.ai_score),
    thumbnailUrl: String(r.thumbnail_url),
    lastWatchedAt: String(r.last_watched_at),
  }));

  return {
    totalVideosWatched: totals?.total_watched ?? 0,
    totalLearningMinutes: minutesRow?.total_minutes ?? 0,
    completedVideosCount: totals?.total_completed ?? 0,
    savedVideosCount: savedRow?.saved_count ?? 0,
    dailyGoalMinutes,
    todayMinutes,
    learningStreakDays: streak,
    weeklyStats,
    recentHistory,
  };
}

export function getDiscoveryRuns(limit = 20): DiscoveryRun[] {
  const rows = db.prepare(`
    SELECT id, category, query, videos_fetched, videos_approved, videos_held, videos_rejected, status, error_message, run_at
    FROM discovery_runs
    ORDER BY id DESC
    LIMIT ?
  `).all(limit) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    category: String(r.category),
    query: String(r.query),
    videosFetched: Number(r.videos_fetched),
    videosApproved: Number(r.videos_approved),
    videosHeld: Number(r.videos_held),
    videosRejected: Number(r.videos_rejected),
    status: String(r.status) as DiscoveryRun['status'],
    errorMessage: r.error_message ? String(r.error_message) : null,
    runAt: String(r.run_at),
  }));
}
