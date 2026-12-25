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
} from '../lib/geminiPrompts';
import type {
  BarcodeWebSearchResult,
  MenuScanResult,
  OnlineVerificationResult,
  VisionExtractionResult,
} from '../types/halal';

export class BrowserGeminiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function throwMappedBrowserError(error: unknown): never {
  if (error instanceof BrowserGeminiError) throw error;
  const classified = classifyGeminiError(error);
  throw new BrowserGeminiError(classified.message, classified.code, classified.statusCode);
}

export async function testUserGeminiKey(apiKey: string): Promise<
  | { ok: true }
  | { ok: false; code: string; message: string }
> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { ok: false, code: 'INVALID_KEY', message: 'Please enter an API key first.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, code: 'NETWORK_ERROR', message: 'No internet connection.' };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: cleanKey });
    const response = await ai.models.generateContent({
      model: FLASH_MODEL,
      contents: 'Reply with OK',
    });
    if (response.text !== undefined) {
      return { ok: true };
    }
    return { ok: true };
  } catch (err) {
    const classified = classifyGeminiError(err);
    return {
      ok: false,
      code: classified.code,
      message: classified.message,
    };
  }
}

export async function analyzeLabelWithUserKey(
  apiKey: string,
  images: { base64: string; mimeType: string }[]
): Promise<VisionExtractionResult> {
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const imageParts = images
      .slice(0, 3)
      .filter((img) => typeof img.base64 === 'string' && img.base64.trim().length > 0)
      .map((img) => ({
        inlineData: {
          mimeType: img.mimeType || 'image/jpeg',
          data: img.base64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
        },
      }));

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
  } catch (err) {
    throwMappedBrowserError(err);
  }
}

export async function analyzeMenuWithUserKey(
  apiKey: string,
  imageBase64: string,
  mimeType: string
): Promise<MenuScanResult> {
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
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
  } catch (err) {
    throwMappedBrowserError(err);
  }
}

export async function translateIngredientsWithUserKey(
  apiKey: string,
  items: string[]
): Promise<{ ja: string; en: string; ar: string }[]> {
  if (items.length === 0) return [];
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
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
  } catch (err) {
    throwMappedBrowserError(err);
  }
}

export async function verifySuspiciousSourceWithUserKey(
  apiKey: string,
  params: {
    productNameJa: string;
    manufacturer: string;
    suspiciousIngredients: string[];
  }
): Promise<OnlineVerificationResult> {
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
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
  } catch (err) {
    throwMappedBrowserError(err);
  }
}

export async function searchBarcodeWebWithUserKey(
  apiKey: string,
  params: { barcode: string; productNameHint?: string }
): Promise<BarcodeWebSearchResult> {
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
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
  } catch (err) {
    throwMappedBrowserError(err);
  }
}
