import { GoogleGenAI } from '@google/genai';
import {
  FLASH_MODEL,
  LABEL_EXTRACTION_PROMPT,
  LABEL_RESPONSE_SCHEMA,
  MENU_RESPONSE_SCHEMA,
  MENU_SCAN_PROMPT,
  TRANSLATE_RESPONSE_SCHEMA,
  buildBarcodeWebPrompt,
  buildTranslatePrompt,
  buildVerifySourcePrompt,
  classifyGeminiError,
  extractGroundingSources,
  normalizeBarcodeWebResponse,
  normalizeLabelExtractionResult,
  normalizeMenuScanResult,
  normalizeVerifySourceResponse,
} from '../lib/geminiPrompts.ts';
import type {
  BarcodeWebSearchResult,
  MenuScanResult,
  OnlineVerificationResult,
  VisionExtractionResult,
} from '../types/halal.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY_MISSING');
    err.name = 'GeminiConfigError';
    throw err;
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

export class GeminiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function mapGeminiError(error: unknown): never {
  if (error instanceof GeminiServiceError) throw error;
  const classified = classifyGeminiError(error);
  throw new GeminiServiceError(classified.message, classified.statusCode, classified.code);
}

export interface LabelImageInput {
  base64: string;
  mimeType?: string;
}

export async function analyzeIngredientLabelImage(
  imagesOrBase64: LabelImageInput[] | string,
  legacyMimeType?: string
): Promise<VisionExtractionResult> {
  try {
    const ai = getClient();
    const rawList: LabelImageInput[] = Array.isArray(imagesOrBase64)
      ? imagesOrBase64.slice(0, 3)
      : [{ base64: imagesOrBase64, mimeType: legacyMimeType }];

    const imageParts = rawList
      .filter((img) => typeof img.base64 === 'string' && img.base64.trim().length > 0)
      .map((img) => ({
        inlineData: {
          mimeType: img.mimeType || 'image/jpeg',
          data: img.base64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
        },
      }));

    if (imageParts.length === 0) {
      throw new GeminiServiceError('No valid image provided.', 400, 'BAD_REQUEST');
    }

    const response = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: {
        parts: [...imageParts, { text: LABEL_EXTRACTION_PROMPT }],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: LABEL_RESPONSE_SCHEMA,
      },
    });

    return normalizeLabelExtractionResult(response.text ?? '{}');
  } catch (error) {
    mapGeminiError(error);
  }
}

export async function translateJapaneseIngredients(
  items: string[]
): Promise<{ ja: string; en: string; ar: string }[]> {
  if (items.length === 0) return [];
  try {
    const ai = getClient();
    const response = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: buildTranslatePrompt(items),
      config: {
        responseMimeType: 'application/json',
        responseSchema: TRANSLATE_RESPONSE_SCHEMA,
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim()) as {
      ja: string;
      en: string;
      ar: string;
    }[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    mapGeminiError(error);
  }
}

export async function verifySuspiciousSourceOnline(params: {
  productNameJa: string;
  manufacturer: string;
  suspiciousIngredients: string[];
}): Promise<OnlineVerificationResult> {
  try {
    const ai = getClient();
    const { prompt, queriesUsed } = buildVerifySourcePrompt(params);

    const response = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const sources = extractGroundingSources(response.candidates);
    return normalizeVerifySourceResponse((response.text ?? '').trim(), sources, queriesUsed);
  } catch (error) {
    mapGeminiError(error);
  }
}

export async function analyzeMenuPhoto(
  imageBase64: string,
  mimeType: string
): Promise<MenuScanResult> {
  try {
    const ai = getClient();
    const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    const response = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'image/jpeg',
              data: cleanedBase64,
            },
          },
          { text: MENU_SCAN_PROMPT },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: MENU_RESPONSE_SCHEMA,
      },
    });

    return normalizeMenuScanResult(response.text ?? '{}');
  } catch (error) {
    mapGeminiError(error);
  }
}

export async function searchBarcodeIngredientsWeb(params: {
  barcode: string;
  productNameHint?: string;
}): Promise<BarcodeWebSearchResult> {
  try {
    const ai = getClient();
    const { prompt, hint } = buildBarcodeWebPrompt(params);

    const response = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const sources = extractGroundingSources(response.candidates);
    return normalizeBarcodeWebResponse((response.text ?? '').trim(), sources, hint);
  } catch (error) {
    mapGeminiError(error);
  }
}
