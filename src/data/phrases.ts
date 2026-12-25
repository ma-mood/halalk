/**
 * Offline Japanese phrase guide for Muslim visitors and residents in Japan.
 * Pure data: bundled with the app, so it works with no network.
 */

export type PhraseCategoryId = 'basics' | 'restaurant' | 'shopping' | 'prayer' | 'help';

export interface PhraseCategory {
  id: PhraseCategoryId;
  emoji: string;
  ar: string;
  en: string;
}

export interface Phrase {
  id: string;
  category: PhraseCategoryId;
  /** Japanese text to show the staff or read aloud. */
  ja: string;
  /** Hepburn romaji, so the user can say it themselves. */
  romaji: string;
  ar: string;
  en: string;
}

export const PHRASE_CATEGORIES: PhraseCategory[] = [
  { id: 'basics', emoji: '👋', ar: 'أساسيات', en: 'Basics' },
  { id: 'restaurant', emoji: '🍜', ar: 'في المطعم', en: 'At a restaurant' },
  { id: 'shopping', emoji: '🛒', ar: 'في المحل والكونبيني', en: 'Shops & konbini' },
  { id: 'prayer', emoji: '🕌', ar: 'الصلاة والأماكن', en: 'Prayer & places' },
  { id: 'help', emoji: '🆘', ar: 'مساعدة', en: 'Help' },
];

export const PHRASES: Phrase[] = [
  // Basics
  {
    id: 'excuse_me',
    category: 'basics',
    ja: 'すみません、ちょっと聞いてもいいですか？',
    romaji: 'Sumimasen, chotto kiite mo ii desu ka?',
    ar: 'عفواً، هل يمكنني أن أسأل سؤالاً؟',
    en: 'Excuse me, may I ask something?',
  },
  {
    id: 'i_am_muslim',
    category: 'basics',
    ja: '私はイスラム教徒なので、豚肉とお酒が食べられません。',
    romaji: 'Watashi wa isuramu-kyōto na node, butaniku to osake ga taberaremasen.',
    ar: 'أنا مسلم، لذلك لا آكل لحم الخنزير ولا الكحول.',
    en: "I'm Muslim, so I can't eat pork or alcohol.",
  },
  {
    id: 'speak_english',
    category: 'basics',
    ja: '英語は話せますか？',
    romaji: 'Eigo wa hanasemasu ka?',
    ar: 'هل تتحدث الإنجليزية؟',
    en: 'Do you speak English?',
  },
  {
    id: 'thank_you',
    category: 'basics',
    ja: 'ありがとうございます。',
    romaji: 'Arigatō gozaimasu.',
    ar: 'شكراً جزيلاً.',
    en: 'Thank you very much.',
  },

  // Restaurant
  {
    id: 'has_pork',
    category: 'restaurant',
    ja: 'これに豚肉は入っていますか？',
    romaji: 'Kore ni butaniku wa haitte imasu ka?',
    ar: 'هل يحتوي هذا الطبق على لحم الخنزير؟',
    en: 'Does this contain pork?',
  },
  {
    id: 'has_alcohol',
    category: 'restaurant',
    ja: 'これにお酒やみりんは入っていますか？',
    romaji: 'Kore ni osake ya mirin wa haitte imasu ka?',
    ar: 'هل يحتوي هذا الطبق على ساكي أو ميرين (كحول)؟',
    en: 'Does this contain sake or mirin?',
  },
  {
    id: 'soup_base',
    category: 'restaurant',
    ja: 'スープは何でだしをとっていますか？',
    romaji: 'Sūpu wa nan de dashi o totte imasu ka?',
    ar: 'من أي شيء صُنع مرق الحساء؟',
    en: 'What is the soup stock made from?',
  },
  {
    id: 'frying_oil',
    category: 'restaurant',
    ja: '揚げ油は何を使っていますか？ラードですか？',
    romaji: 'Ageabura wa nani o tsukatte imasu ka? Rādo desu ka?',
    ar: 'ما الزيت المستخدم في القلي؟ هل هو شحم الخنزير (لارد)؟',
    en: 'What oil do you fry with? Is it lard?',
  },
  {
    id: 'cook_without',
    category: 'restaurant',
    ja: '豚肉とお酒を使わずに作ってもらえますか？',
    romaji: 'Butaniku to osake o tsukawazu ni tsukutte moraemasu ka?',
    ar: 'هل يمكن تحضيره بدون لحم خنزير وبدون كحول؟',
    en: 'Could you make it without pork and alcohol?',
  },
  {
    id: 'halal_menu',
    category: 'restaurant',
    ja: 'ハラールのメニューはありますか？',
    romaji: 'Hārāru no menyū wa arimasu ka?',
    ar: 'هل لديكم قائمة طعام حلال؟',
    en: 'Do you have a halal menu?',
  },
  {
    id: 'seafood_veg',
    category: 'restaurant',
    ja: '魚介と野菜だけの料理はありますか？',
    romaji: 'Gyokai to yasai dake no ryōri wa arimasu ka?',
    ar: 'هل لديكم أطباق بالمأكولات البحرية والخضار فقط؟',
    en: 'Do you have dishes with only seafood and vegetables?',
  },

  // Shopping
  {
    id: 'show_ingredients',
    category: 'shopping',
    ja: '原材料を見せてもらえますか？',
    romaji: 'Genzairyō o misete moraemasu ka?',
    ar: 'هل يمكنني رؤية المكونات؟',
    en: 'May I see the ingredients?',
  },
  {
    id: 'has_gelatin',
    category: 'shopping',
    ja: 'この商品にゼラチンは入っていますか？',
    romaji: 'Kono shōhin ni zerachin wa haitte imasu ka?',
    ar: 'هل يحتوي هذا المنتج على جيلاتين؟',
    en: 'Does this product contain gelatin?',
  },
  {
    id: 'halal_certified',
    category: 'shopping',
    ja: 'ハラール認証の商品はありますか？',
    romaji: 'Hārāru ninshō no shōhin wa arimasu ka?',
    ar: 'هل لديكم منتجات حاصلة على شهادة حلال؟',
    en: 'Do you have halal-certified products?',
  },
  {
    id: 'plant_based',
    category: 'shopping',
    ja: 'これは植物性ですか？動物性ですか？',
    romaji: 'Kore wa shokubutsusei desu ka? Dōbutsusei desu ka?',
    ar: 'هل هذا من مصدر نباتي أم حيواني؟',
    en: 'Is this plant-based or animal-based?',
  },

  // Prayer & places
  {
    id: 'prayer_room',
    category: 'prayer',
    ja: '近くに礼拝室（お祈りの部屋）はありますか？',
    romaji: 'Chikaku ni reihaishitsu (oinori no heya) wa arimasu ka?',
    ar: 'هل يوجد مصلى قريب من هنا؟',
    en: 'Is there a prayer room nearby?',
  },
  {
    id: 'mosque',
    category: 'prayer',
    ja: '近くにモスクはありますか？',
    romaji: 'Chikaku ni mosuku wa arimasu ka?',
    ar: 'هل يوجد مسجد قريب من هنا؟',
    en: 'Is there a mosque nearby?',
  },
  {
    id: 'quiet_place',
    category: 'prayer',
    ja: '少しの間、静かな場所でお祈りをしてもいいですか？',
    romaji: 'Sukoshi no aida, shizuka na basho de oinori o shite mo ii desu ka?',
    ar: 'هل يمكنني الصلاة لبضع دقائق في مكان هادئ؟',
    en: 'May I pray in a quiet place for a few minutes?',
  },
  {
    id: 'halal_restaurant_near',
    category: 'prayer',
    ja: '近くにハラールのレストランはありますか？',
    romaji: 'Chikaku ni hārāru no resutoran wa arimasu ka?',
    ar: 'هل يوجد مطعم حلال قريب؟',
    en: 'Is there a halal restaurant nearby?',
  },

  // Help
  {
    id: 'toilet',
    category: 'help',
    ja: 'お手洗いはどこですか？',
    romaji: 'Otearai wa doko desu ka?',
    ar: 'أين دورة المياه؟',
    en: 'Where is the restroom?',
  },
  {
    id: 'write_it',
    category: 'help',
    ja: '紙に書いてもらえますか？',
    romaji: 'Kami ni kaite moraemasu ka?',
    ar: 'هل يمكنك كتابتها لي على ورقة؟',
    en: 'Could you write it down for me?',
  },
  {
    id: 'slowly',
    category: 'help',
    ja: 'もう少しゆっくり話してもらえますか？',
    romaji: 'Mō sukoshi yukkuri hanashite moraemasu ka?',
    ar: 'هل يمكنك التحدث ببطء أكثر قليلاً؟',
    en: 'Could you speak a little more slowly?',
  },
];

export function getPhrasesByCategory(category: PhraseCategoryId): Phrase[] {
  return PHRASES.filter((p) => p.category === category);
}
