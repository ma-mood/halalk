export type RuleStatus = 'haram' | 'suspicious_high' | 'suspicious_low' | 'halal';
export type IngredientStatus = RuleStatus | 'unknown';
export type VerdictType = 'halal' | 'haram' | 'suspicious_high' | 'suspicious_low' | 'unknown';
export type Language = 'ar' | 'en' | 'id' | 'ur' | 'bn' | 'tr' | 'ja';
export type ProductSource = 'openfoodfacts' | 'user_photo' | 'web_search';
export type CacheStatus = 'unverified' | 'verified';

export interface RuleEntry {
  id: string;
  ja: string;
  aliases: string[];
  en: string;
  ar: string;
  level: RuleStatus;
  reason_ar: string;
  reason_en: string;
  found_in_ar: string;
}

export interface ExtractedIngredientInput {
  ja: string;
  en?: string;
  ar?: string;
}

export interface VisionExtractionResult {
  product_name_ja: string;
  product_name_en: string;
  manufacturer: string;
  ingredients: { ja: string; en: string; ar: string }[];
  allergens_ja: string[];
  halal_logo_detected: boolean;
  halal_logo_text: string;
  alcohol_mentioned: boolean;
  confidence: number;
}

export interface EvaluatedIngredient {
  ja: string;
  en: string;
  ar: string;
  status: IngredientStatus;
  matchType: 'rule_scan' | 'override' | 'en_fallback' | 'none';
  ruleId?: string;
  matchedRuleIds?: string[];
  reason_ar: string;
  reason_en: string;
}

export interface JudgmentResult {
  verdict: VerdictType;
  verdict_details: string[];
  ingredients: EvaluatedIngredient[];
  allergen_notices: EvaluatedIngredient[];
  halalLogoNote: boolean;
  halalLogoText: string;
  counts: {
    haram: number;
    suspicious_high: number;
    suspicious_low: number;
    unknown: number;
    halal: number;
  };
}

export interface OnlineVerificationSource {
  title: string;
  uri: string;
}

export interface OnlineVerificationResult {
  summary_ar: string;
  summary_en: string;
  origin_assessment: 'plant' | 'animal' | 'mixed' | 'unclear';
  confidence: 'high' | 'medium' | 'low';
  sources: OnlineVerificationSource[];
  queries_used: string[];
}

export interface CachedProduct {
  barcode: string;
  name_ja: string;
  name_en: string;
  manufacturer: string;
  ingredients: EvaluatedIngredient[];
  allergen_notices?: EvaluatedIngredient[];
  verdict: VerdictType;
  verdict_details: string[];
  source: ProductSource;
  verified_count: number;
  report_count: number;
  last_verified: string; // ISO string
  created_at: string; // ISO string
  status: CacheStatus;
  halal_logo_detected?: boolean;
  halal_logo_text?: string;
  /** The verdict was set by the admin after checking a product sent by a user. */
  admin_reviewed?: boolean;
  createdByUid?: string;
  storageBackend?: 'firestore' | 'local';
}

export interface ScanHistoryItem {
  id: string;
  barcode?: string;
  name_ja: string;
  name_en: string;
  manufacturer: string;
  verdict: VerdictType;
  source: ProductSource;
  ingredients: EvaluatedIngredient[];
  allergen_notices?: EvaluatedIngredient[];
  verdict_details: string[];
  halal_logo_detected?: boolean;
  halal_logo_text?: string;
  scannedAt: string; // ISO string
}

export type MenuDishRisk = 'haram_likely' | 'caution_alcohol_lard' | 'likely_safe';

export interface MenuDishAnalysis {
  name_ja: string;
  name_en: string;
  name_ar: string;
  description_ja: string;
  risk: MenuDishRisk;
  contains_pork: boolean;
  contains_alcohol: boolean;
  contains_lard: boolean;
  flagged_terms_ja: string[];
  note_ar: string;
  note_en: string;
}

export interface MenuScanResult {
  menu_title: string;
  dishes: MenuDishAnalysis[];
  confidence: number;
}

// Restaurant Mode / Show to Staff
export type RestaurantConcernId =
  | 'pork'
  | 'lard'
  | 'alcohol'
  | 'gelatin'
  | 'animal_stock'
  | 'cross_contact'
  | 'halal_meat';

export type StaffAnswer = 'safe' | 'forbidden' | 'uncertain' | 'unanswered';

export type RestaurantSummaryOutcome = 'safe_all' | 'forbidden_found' | 'not_confirmed';

export interface RestaurantVisitRecord {
  id: string;
  restaurantName: string;
  dishName: string;
  visitedAt: string; // ISO string
  selectedConcerns: RestaurantConcernId[];
  answers: Partial<Record<RestaurantConcernId, StaffAnswer>>;
  outcome: RestaurantSummaryOutcome;
  forbiddenConcerns: RestaurantConcernId[];
}

// Barcode Web Search Fallback
export interface BarcodeWebSearchResult {
  found: boolean;
  product_name_ja: string;
  product_name_en: string;
  manufacturer: string;
  ingredients_ja: string[];
  summary_ar: string;
  summary_en: string;
  sources: OnlineVerificationSource[];
}

// Halal Map
export type HalalPlaceType = 'restaurant' | 'store' | 'mosque' | 'prayer_room' | 'hotel';
export type HalalLevel = 'certified' | 'muslim_friendly' | 'halal_options' | 'unverified';
/** 'halalk' = admin-managed "Verified by Halalk" entry (collection verifiedPlaces). */
export type PlaceSource = 'osm' | 'user' | 'halalk';
export type OsmPlaceBadge = 'tagged_halal' | 'name_match' | 'mosque' | 'prayer_room';

export interface HalalPlace {
  id: string;
  name_ja: string;
  name_en: string;
  name_ar: string;
  type: HalalPlaceType;
  lat: number;
  lng: number;
  address: string;
  halal_level: HalalLevel;
  osm_badge?: OsmPlaceBadge;
  opening_hours?: string;
  notes: string;
  photo_url?: string;
  certificate_photo?: string;
  source: PlaceSource;
  verified_count: number;
  report_count: number;
  status: CacheStatus;
  last_verified: string;
  created_at: string;
  createdByUid?: string;
  /** Only on 'halalk' places. */
  link?: string;
  phone?: string;
}


