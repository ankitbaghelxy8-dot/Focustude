import { GoogleGenAI, Type } from '@google/genai';
import type { AIStatus, FocusTubeCategory } from '../src/types/focustube.ts';
import { FOCUSTUBE_CATEGORIES } from '../src/types/focustube.ts';

export interface VideoMetadataForAI {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  durationSeconds: number;
  durationFormatted: string;
  viewCount: number;
  categoryHint?: string;
}

export interface GeminiEvaluationResult {
  score: number;
  status: AIStatus;
  matchedCategory: FocusTubeCategory;
  educationalValue: number;
  practicalUsefulness: number;
  clickbaitRisk: number;
  entertainmentBias: number;
  reasoning: string;
  keyTakeaways: string[];
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function deriveStatusFromScore(score: number): AIStatus {
  if (score >= 80) return 'approved';
  if (score >= 60) return 'review';
  return 'rejected';
}

export async function evaluateVideoWithGemini(video: VideoMetadataForAI): Promise<GeminiEvaluationResult> {
  const ai = getAIClient();

  const prompt = `Evaluate this YouTube video for FocusTube, a strictly distraction-free educational and practical learning platform.

Video Metadata:
- Title: ${video.title}
- Channel: ${video.channelTitle}
- Duration: ${video.durationFormatted} (${video.durationSeconds} seconds)
- Views: ${video.viewCount}
- Category Hint: ${video.categoryHint || 'None'}
- Description:
${(video.description || '').slice(0, 2200) || '(No description provided)'}

Strict Evaluation Criteria:
1. Analyze title, description, channel authority, educational depth, and practical usefulness — never judge by title alone.
2. Reject or heavily penalize (<60): pranks, memes, celebrity gossip, random entertainment, repetitive shorts (<60s with shallow hooks), sensational clickbait, low-value reaction videos, or pure vlog drama.
3. Conservative rule: If description metadata is missing/insufficient or ambiguous, score conservatively below 80 (60-79 Review or <60 Reject).
4. Scoring bands:
   - 80-100: Approved (genuinely educational, informative, or practical skill-building with clear learning depth)
   - 60-79: Review / Hold (mixed entertainment/education or insufficient metadata)
   - 0-59: Reject (clickbait, entertainment-first, reaction, meme, gossip, or low-value)
5. Choose the closest matchedCategory strictly from: ${FOCUSTUBE_CATEGORIES.join(', ')}.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are FocusTube’s strict educational curriculum evaluator. Score conservatively and reject distractions, clickbait, gossip, reactions, and low-value entertainment.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: {
            type: Type.INTEGER,
            description: 'Overall usefulness and educational score from 0 to 100.',
          },
          matchedCategory: {
            type: Type.STRING,
            description: `Best fitting category from: ${FOCUSTUBE_CATEGORIES.join(', ')}`,
          },
          educationalValue: {
            type: Type.INTEGER,
            description: 'Depth of learning value from 0 to 100.',
          },
          practicalUsefulness: {
            type: Type.INTEGER,
            description: 'Actionable skill or knowledge applicability from 0 to 100.',
          },
          clickbaitRisk: {
            type: Type.INTEGER,
            description: 'Clickbait/sensationalism risk from 0 to 100 (lower is better).',
          },
          entertainmentBias: {
            type: Type.INTEGER,
            description: 'Entertainment-over-education bias from 0 to 100 (lower is better).',
          },
          reasoning: {
            type: Type.STRING,
            description: 'Concise 1-2 sentence explanation citing specific metadata signals.',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Up to 3 concise learning outcomes from the video metadata.',
          },
        },
        required: [
          'score',
          'matchedCategory',
          'educationalValue',
          'practicalUsefulness',
          'clickbaitRisk',
          'entertainmentBias',
          'reasoning',
          'keyTakeaways',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    score?: number;
    matchedCategory?: string;
    educationalValue?: number;
    practicalUsefulness?: number;
    clickbaitRisk?: number;
    entertainmentBias?: number;
    reasoning?: string;
    keyTakeaways?: string[];
  };

  let score = Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? 50))));

  // Conservative guard: ultra-short (<60s) or nearly empty description cannot auto-approve into main feed
  if (video.durationSeconds > 0 && video.durationSeconds < 60 && score >= 80) {
    score = 72;
  }
  if ((video.description || '').trim().length < 25 && score >= 80) {
    score = 74;
  }

  const matchedCategory = (FOCUSTUBE_CATEGORIES as readonly string[]).includes(String(parsed.matchedCategory))
    ? (String(parsed.matchedCategory) as FocusTubeCategory)
    : ((FOCUSTUBE_CATEGORIES as readonly string[]).includes(String(video.categoryHint))
        ? (String(video.categoryHint) as FocusTubeCategory)
        : 'Technology & AI');

  return {
    score,
    status: deriveStatusFromScore(score),
    matchedCategory,
    educationalValue: Math.max(0, Math.min(100, Math.round(Number(parsed.educationalValue ?? score)))),
    practicalUsefulness: Math.max(0, Math.min(100, Math.round(Number(parsed.practicalUsefulness ?? score)))),
    clickbaitRisk: Math.max(0, Math.min(100, Math.round(Number(parsed.clickbaitRisk ?? 15)))),
    entertainmentBias: Math.max(0, Math.min(100, Math.round(Number(parsed.entertainmentBias ?? 15)))),
    reasoning: String(parsed.reasoning || 'Evaluated using video title, description, channel context, and educational depth.'),
    keyTakeaways: Array.isArray(parsed.keyTakeaways)
      ? parsed.keyTakeaways.slice(0, 3).map((t) => String(t))
      : ['Core conceptual explanation', 'Practical domain insights'],
  };
}
