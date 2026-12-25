/**
 * "Beyond food": things in daily life in Japan, other than food, that may be haram,
 * with their Japanese names and halal alternatives where they exist.
 * Pure data: bundled with the app, so it works with no network.
 *
 * This is general awareness, not a fatwa. Where scholars differ, the entry says so
 * (ruling 'differ') and gives the main views. Content should be reviewed by a
 * trusted scholar before publishing.
 */

export type BeyondFoodCategoryId = 'gambling' | 'money' | 'work' | 'products' | 'social' | 'beliefs';

/** haram: forbidden by (near) consensus. differ: scholars differ. conditional: allowed with conditions. */
export type BeyondFoodRuling = 'haram' | 'differ' | 'conditional';

export interface BeyondFoodCategory {
  id: BeyondFoodCategoryId;
  emoji: string;
  ar: string;
  en: string;
}

export interface BeyondFoodText {
  title: string;
  /** Why it matters / what the ruling is based on. */
  why: string;
  /** The main scholarly views, when they differ or need detail. */
  scholars?: string;
}

export interface BeyondFoodAlternative {
  /** Japanese name of the alternative, if it has one worth showing. */
  ja?: string;
  ar: string;
  en: string;
}

export interface BeyondFoodItem {
  id: string;
  category: BeyondFoodCategoryId;
  /** Japanese name(s), as written on signs and in daily use. */
  ja: string;
  /** Hepburn romaji of `ja`. */
  romaji: string;
  ruling: BeyondFoodRuling;
  ar: BeyondFoodText;
  en: BeyondFoodText;
  alternatives: BeyondFoodAlternative[];
}

export const BEYOND_FOOD_CATEGORIES: BeyondFoodCategory[] = [
  { id: 'gambling', emoji: '🎰', ar: 'القمار والحظ', en: 'Gambling & chance' },
  { id: 'money', emoji: '💴', ar: 'الفوائد والمعاملات', en: 'Interest & money' },
  { id: 'work', emoji: '💼', ar: 'الشغل والبارت تايم', en: 'Jobs & part-time work' },
  { id: 'products', emoji: '🧴', ar: 'منتجات غير غذائية', en: 'Non-food products' },
  { id: 'social', emoji: '🤝', ar: 'عادات ومناسبات', en: 'Customs & occasions' },
  { id: 'beliefs', emoji: '⛩️', ar: 'أمور عقدية', en: 'Beliefs & rituals' },
];

export const BEYOND_FOOD_ITEMS: BeyondFoodItem[] = [
  // ───────── Gambling & chance ─────────
  {
    id: 'pachinko',
    category: 'gambling',
    ja: 'パチンコ・パチスロ',
    romaji: 'Pachinko / Pachisuro',
    ruling: 'haram',
    ar: {
      title: 'الباتشينكو والباتشيسلو',
      why: 'صالات منتشرة في كل مدينة بأضواء وأصوات عالية. تدفع مالاً لتشتري كرات معدنية، وما تربحه يُستبدل بجوائز ثم يُباع مقابل نقود في محل مجاور (نظام «三店方式»). فهو في حقيقته قمار (ميسر) مهما كان الاسم القانوني، والميسر محرم بنص القرآن (المائدة: 90).',
    },
    en: {
      title: 'Pachinko and pachislot',
      why: 'Loud, bright parlours found in every town. You pay for metal balls, and winnings are swapped for prizes that a shop next door buys back for cash (the "three-shop system"). Whatever its legal label, it is gambling (maysir), which the Quran forbids (5:90).',
    },
    alternatives: [
      { ja: 'ボウリング・カラオケ・ダーツ（賭けなし）', ar: 'البولينج والألعاب الرياضية والترفيهية بدون رهان', en: 'Bowling, sports and amusement without any betting' },
      { ja: 'ゲームセンター（景品なしのゲーム）', ar: 'ألعاب صالات الألعاب التي لا جائزة فيها', en: 'Arcade games that give no prizes' },
    ],
  },
  {
    id: 'race_betting',
    category: 'gambling',
    ja: '競馬・競輪・競艇（ボートレース）・オートレース',
    romaji: 'Keiba / Keirin / Kyōtei (Bōto rēsu) / Ōto rēsu',
    ruling: 'haram',
    ar: {
      title: 'المراهنة على سباقات الخيل والدراجات والقوارب',
      why: 'هذه السباقات في اليابان قائمة على شراء تذاكر رهان (馬券・車券・舟券). دفع المال على احتمال الربح أو الخسارة قمار محرم، ولو كان المبلغ صغيراً أو عبر تطبيق على الهاتف.',
      scholars: 'مشاهدة السباق نفسه بدون رهان ليست قماراً، لكن يُكره الإكثار من حضور أماكن القمار.',
    },
    en: {
      title: 'Betting on horse, bicycle, boat and motorbike races',
      why: 'These races in Japan run on betting tickets (baken, shaken, funaken). Paying money on a chance of winning or losing is forbidden gambling, however small the amount and even through a phone app.',
      scholars: 'Watching a race without betting is not gambling, but spending time in gambling venues is disliked.',
    },
    alternatives: [
      { ja: '乗馬体験', ar: 'تجربة ركوب الخيل نفسها، وهي رياضة مستحبة', en: 'Horse riding itself, an encouraged sport' },
    ],
  },
  {
    id: 'lottery',
    category: 'gambling',
    ja: '宝くじ・ジャンボ・ロト・toto/BIG',
    romaji: 'Takarakuji / Janbo / Roto / toto, BIG',
    ruling: 'haram',
    ar: {
      title: 'اليانصيب (تاكاراكوجي) وتذاكر الحظ الرياضية',
      why: 'خاصة «年末ジャンボ» في آخر السنة. تشتري تذكرة بمال، وأغلب المشترين يخسرون ليربح قليلون من أموالهم. هذا هو الميسر بعينه.',
    },
    en: {
      title: 'Lottery (takarakuji) and sports lottery',
      why: 'Especially the big year-end "Nenmatsu Jumbo". You pay for a ticket, and most buyers lose so that a few win their money. This is gambling (maysir) in its plainest form.',
    },
    alternatives: [
      { ja: '積立貯金', ar: 'الادخار الشهري المنتظم بدلاً من انتظار الحظ', en: 'Regular monthly saving instead of hoping for luck' },
    ],
  },
  {
    id: 'gacha',
    category: 'gambling',
    ja: 'ガチャ・一番くじ・クレーンゲーム（UFOキャッチャー）',
    romaji: 'Gacha / Ichiban kuji / Kurēn gēmu (UFO kyatchā)',
    ruling: 'differ',
    ar: {
      title: 'الجاتشا وألعاب الجوائز العشوائية',
      why: 'تدفع لتحصل على جائزة عشوائية: في ألعاب الهاتف (ガチャ)، أو كبسولات الألعاب (ガチャガチャ)، أو «一番くじ» في الكونبيني، أو آلة الملقط في صالات الألعاب.',
      scholars: 'إذا كنت تأخذ دائماً شيئاً يساوي ما دفعت تقريباً (مثل كبسولة لعبة بسعرها)، فكثير من العلماء يجيزه لأنه بيع فيه غرر يسير. أما الدفع المتكرر لاحتمال جائزة نادرة غالية، أو آلة الملقط التي قد تدفع فيها ولا تأخذ شيئاً، فكثير من العلماء يعدّونه قماراً أو غرراً محرماً. الأحوط تجنبه.',
    },
    en: {
      title: 'Gacha and random-prize games',
      why: 'You pay for a random prize: in phone games (gacha), capsule toys (gachagacha), "ichiban kuji" at konbini, or the claw machine at arcades.',
      scholars: 'If you always get something worth about what you paid (like a capsule toy at its price), many scholars allow it as a sale with minor uncertainty. Paying again and again for a chance at a rare, valuable prize, or a claw machine where you may pay and get nothing, is seen by many scholars as gambling or forbidden gharar. Avoiding it is safer.',
    },
    alternatives: [
      { ar: 'شراء الشيء الذي تريده مباشرة من المحل بسعر معروف', en: 'Buying the item you want directly at a known price' },
    ],
  },
  {
    id: 'fukubukuro',
    category: 'gambling',
    ja: '福袋',
    romaji: 'Fukubukuro',
    ruling: 'differ',
    ar: {
      title: 'شنطة الحظ (فوكوبوكورو) في رأس السنة',
      why: 'المحلات تبيعها في أول يناير بسعر ثابت، وما بداخلها مخفي. السؤال هنا عن الغرر (الجهالة في المبيع).',
      scholars: 'كثير من العلماء المعاصرين يجيزونها لأنك تأخذ بضاعة حقيقية دائماً، ونوعها معروف عادة (ملابس من نفس الماركة مثلاً)، وقيمتها في الغالب أكبر من السعر، فلا أحد يخسر كل شيء كما في القمار. وبعض العلماء يمنعونها لجهالة المحتوى. يخف الخلاف كثيراً عندما يكون المحتوى معروفاً.',
    },
    en: {
      title: 'New Year lucky bags (fukubukuro)',
      why: 'Shops sell them in early January at a fixed price with hidden contents. The question is gharar (uncertainty in what is sold).',
      scholars: 'Many contemporary scholars allow them: you always receive real goods, their type is usually known (clothes of the same brand, for example), and their value is usually above the price, so nobody loses everything as in gambling. Some scholars forbid them because the contents are unknown. The disagreement mostly falls away when the contents are shown.',
    },
    alternatives: [
      { ja: '中身が見える福袋', ar: 'شنطة الحظ المكشوف محتواها، وكثير من المحلات تعرضه الآن على موقعها', en: 'Lucky bags with the contents shown; many shops now list them online' },
      { ja: '初売りセール', ar: 'تخفيضات أول السنة العادية', en: 'Ordinary New Year sales' },
    ],
  },
  {
    id: 'fukubiki',
    category: 'gambling',
    ja: '福引き・抽選・キャンペーン',
    romaji: 'Fukubiki / Chūsen / Kyanpēn',
    ruling: 'conditional',
    ar: {
      title: 'السحب على الجوائز مع الشراء',
      why: 'مثل تذكرة سحب مجانية تأخذها عند الشراء من الشوتنجاي (商店街)، أو حملات النقاط في التطبيقات.',
      scholars: 'جائز عند أكثر العلماء إذا كانت المشاركة مجانية، واشتريت ما تحتاجه بسعره العادي، ولم تزد في الشراء فقط من أجل السحب. فإن دفعت مالاً مقابل فرصة السحب نفسها صار قماراً.',
    },
    en: {
      title: 'Prize draws with a purchase',
      why: 'For example a free draw ticket from a shopping street (shōtengai) when you buy, or points campaigns in apps.',
      scholars: 'Most scholars allow it when entry is free, you buy what you need at its normal price, and you do not buy extra just for the draw. If you pay for the chance to draw itself, it becomes gambling.',
    },
    alternatives: [],
  },

  // ───────── Interest & money ─────────
  {
    id: 'revolving_credit',
    category: 'money',
    ja: 'リボ払い・カードローン・キャッシング',
    romaji: 'Ribo-barai / Kādo rōn / Kyasshingu',
    ruling: 'haram',
    ar: {
      title: 'الدفع المقسّط بالفائدة وقروض البطاقات',
      why: 'الدفع «リボ» وتقسيط الشراء بعمولة (分割手数料) والسحب النقدي بالبطاقة (キャッシング) كلها قروض بفائدة، والربا من كبائر الذنوب. والمواقع تعرض «リボ» كثيراً بشكل تلقائي، فانتبه عند التسجيل.',
      scholars: 'استخدام بطاقة الائتمان نفسها جائز عند كثير من العلماء إذا دفعت المبلغ كاملاً في موعده بدون أي فائدة.',
    },
    en: {
      title: 'Revolving payments and card loans',
      why: '"Ribo" revolving payment, instalments with a fee (bunkatsu tesūryō) and cash advances (kyasshingu) are all interest-bearing loans, and riba is a major sin. Sites often switch "ribo" on by default, so check when signing up.',
      scholars: 'Using a credit card itself is allowed by many scholars if you pay the full amount on time with no interest.',
    },
    alternatives: [
      { ja: '一括払い', ar: 'الدفع مرة واحدة (إيكّاتسو)', en: 'Single payment (ikkatsu-barai)' },
      { ja: 'デビットカード', ar: 'بطاقة الخصم المباشر', en: 'Debit card' },
      { ja: '分割手数料無料・金利0%', ar: 'التقسيط بدون أي عمولة أو فائدة، مثل تقسيط بعض الهواتف (تأكد من العقد)', en: 'Instalments with no fee or interest, like some phone plans (check the contract)' },
    ],
  },
  {
    id: 'loans',
    category: 'money',
    ja: '住宅ローン・自動車ローン・残価設定ローン',
    romaji: 'Jūtaku rōn / Jidōsha rōn / Zanka settei rōn',
    ruling: 'differ',
    ar: {
      title: 'قروض البيت والسيارة',
      why: 'القروض البنكية في اليابان بفائدة، والأصل أن الربا محرم.',
      scholars: 'جمهور العلماء يحرمونها. وأجاز بعض المجامع (مثل المجلس الأوروبي للإفتاء) قرض شراء البيت للسكن عند الحاجة الشديدة لمن يعيش في بلد غير مسلم ولا يجد بديلاً، ولم يُجِزه غيرهم. هذه مسألة شخصية، فاسأل عالماً تثق به عن حالتك.',
    },
    en: {
      title: 'Home and car loans',
      why: 'Bank loans in Japan carry interest, and riba is forbidden in principle.',
      scholars: 'Most scholars forbid them. Some councils (such as the European Council for Fatwa) allowed a mortgage for a family home in real need, for Muslims in non-Muslim countries with no alternative; others did not. This is a personal case, so ask a scholar you trust.',
    },
    alternatives: [
      { ar: 'الادخار والشراء نقداً، أو شراء سيارة مستعملة أرخص', en: 'Saving and paying cash, or a cheaper used car' },
      { ja: 'カーリース（金利なしの定額契約か確認）', ar: 'استئجار السيارة بقسط ثابت، بعض العلماء يراه أقرب للإجارة إن خلا العقد من الفائدة (راجع العقد)', en: 'Car leasing at a fixed fee; some scholars see it as ijara if the contract has no interest (check it)' },
    ],
  },
  {
    id: 'scholarship',
    category: 'money',
    ja: '奨学金（第一種・第二種・給付型）',
    romaji: 'Shōgakukin (Dai-isshu / Dai-nishu / Kyūfu-gata)',
    ruling: 'conditional',
    ar: {
      title: 'المنح الدراسية (شوجاكوكين)',
      why: 'في اليابان كلمة «奨学金» تشمل قروضاً. منحة JASSO من «第二種» قرض بفائدة، أما «第一種» فبدون فائدة، و«給付型» منحة لا تُرد.',
      scholars: 'المنحة التي لا تُرد والقرض بدون فائدة جائزان. القرض بفائدة يدخل في الربا.',
    },
    en: {
      title: 'Student scholarships (shōgakukin)',
      why: 'In Japan "shōgakukin" also covers loans. JASSO Type 2 (dai-nishu) is an interest loan, Type 1 (dai-isshu) is interest-free, and the "kyūfu" type is a grant you do not repay.',
      scholars: 'Grants and interest-free loans are allowed. An interest-bearing loan is riba.',
    },
    alternatives: [
      { ja: '給付型奨学金', ar: 'المنحة التي لا تُرد', en: 'Grant-type scholarship' },
      { ja: '第一種奨学金（無利子）', ar: 'القرض الدراسي بدون فائدة', en: 'Interest-free Type 1 loan' },
    ],
  },
  {
    id: 'bank_interest',
    category: 'money',
    ja: '預金の利息',
    romaji: 'Yokin no risoku',
    ruling: 'conditional',
    ar: {
      title: 'فوائد الحساب البنكي',
      why: 'البنوك اليابانية تضيف فائدة صغيرة على الحسابات تلقائياً. فتح الحساب لحفظ المال وتحويل الراتب جائز للحاجة.',
      scholars: 'أكثر العلماء المعاصرين يقولون: لا تأكل الفائدة ولا تنتفع بها، وتخلص منها بإعطائها لوجوه الخير العامة بدون نية الصدقة. وتجنب الودائع الثابتة (定期預金) بهدف الفائدة.',
    },
    en: {
      title: 'Bank account interest',
      why: 'Japanese banks add a small interest to accounts automatically. Opening an account to keep money and receive salary is allowed out of need.',
      scholars: 'Most contemporary scholars say: do not use the interest yourself; get rid of it by giving it to public good causes, not as your own charity. Avoid time deposits (teiki yokin) taken for the interest.',
    },
    alternatives: [],
  },
  {
    id: 'insurance',
    category: 'money',
    ja: '生命保険・民間保険（国民健康保険は別）',
    romaji: 'Seimei hoken / Minkan hoken (Kokumin kenkō hoken wa betsu)',
    ruling: 'differ',
    ar: {
      title: 'التأمين التجاري',
      why: 'التأمين الصحي الوطني (国民健康保険) والمعاش (年金) إلزاميان بالقانون، ولا حرج عليك فيهما عند العلماء. السؤال عن التأمين التجاري الاختياري مثل تأمين الحياة.',
      scholars: 'كثير من المجامع الفقهية ترى التأمين التجاري محرماً لما فيه من الغرر وأحياناً الربا، وتجيز التأمين التعاوني. وبعض العلماء أجاز التجاري. وتأمين السيارة الإلزامي (自賠責) جائز لأنه مفروض بالقانون.',
    },
    en: {
      title: 'Commercial insurance',
      why: 'National health insurance (kokumin kenkō hoken) and the pension (nenkin) are required by law, and scholars see no blame on you for them. The question is optional commercial insurance such as life insurance.',
      scholars: 'Many fiqh councils hold commercial insurance forbidden for its gharar and sometimes riba, and allow cooperative insurance. Some scholars allowed commercial insurance. Compulsory car insurance (jibaiseki) is allowed since the law requires it.',
    },
    alternatives: [
      { ja: '共済（都道府県民共済・コープ共済など）', ar: 'الكيوساي: تأمين تعاوني غير ربحي، يراه بعض العلماء أقرب للتكافل', en: 'Kyōsai: non-profit mutual aid that some scholars see as closer to takaful' },
    ],
  },

  // ───────── Jobs & part-time work ─────────
  {
    id: 'konbini_job',
    category: 'work',
    ja: 'コンビニ・スーパーのレジ',
    romaji: 'Konbini / Sūpā no reji',
    ruling: 'differ',
    ar: {
      title: 'العمل في الكونبيني أو السوبرماركت',
      why: 'أغلب العمل هناك في بيع أشياء حلال، لكن الكاشير يبيع أيضاً الخمر ولحم الخنزير والسجائر. وقد لعن النبي ﷺ في الخمر عشرة منهم بائعها وحاملها.',
      scholars: 'بعض العلماء يمنع أي عمل فيه بيع الخمر بيدك. وأجاز آخرون العمل في محل أغلب بضاعته حلال إذا لم تكن مسؤولاً عن الخمر بالذات، مع الحرص على تجنب بيعها ورصّها قدر الإمكان، خاصة عند الحاجة. اطلب من المدير أن يتولى زميل بيع الخمر عنك، وكثير من المحلات تقبل ذلك.',
    },
    en: {
      title: 'Working at a konbini or supermarket',
      why: 'Most of the work is selling halal things, but the cashier also sells alcohol, pork and cigarettes. The Prophet ﷺ cursed ten people involved in alcohol, including its seller and carrier.',
      scholars: 'Some scholars forbid any job where you sell alcohol yourself. Others allow work in a shop whose goods are mostly halal if you are not specifically in charge of alcohol, trying to avoid selling or shelving it where you can, especially out of need. Ask the manager to let a colleague handle alcohol; many shops agree.',
    },
    alternatives: [
      { ja: '工場・倉庫の軽作業', ar: 'العمل الخفيف في المصانع والمخازن', en: 'Light work in factories and warehouses' },
      { ja: 'ハラールレストラン・ハラールショップ', ar: 'المطاعم والمحلات الحلال', en: 'Halal restaurants and shops' },
      { ja: '通訳・翻訳・家庭教師・塾講師', ar: 'الترجمة والتدريس الخصوصي', en: 'Interpreting, translation and tutoring' },
      { ja: 'ホテル清掃・引越し', ar: 'تنظيف الفنادق والمساعدة في النقل', en: 'Hotel cleaning and moving companies' },
    ],
  },
  {
    id: 'izakaya_job',
    category: 'work',
    ja: '居酒屋・バー・スナック',
    romaji: 'Izakaya / Bā / Sunakku',
    ruling: 'haram',
    ar: {
      title: 'العمل في الإيزاكايا والبارات',
      why: 'عمل هذه الأماكن الأساسي هو تقديم الخمر، فالعمل فيها نادلاً أو كاشيراً مشاركة مباشرة في المحرم.',
    },
    en: {
      title: 'Working at izakaya and bars',
      why: 'The main business of these places is serving alcohol, so working there as a server or cashier is direct involvement in the forbidden.',
    },
    alternatives: [
      { ja: 'ハラールレストラン・カフェ', ar: 'المطاعم الحلال والمقاهي التي لا تقدم الخمر', en: 'Halal restaurants and cafés that serve no alcohol' },
    ],
  },
  {
    id: 'pork_restaurant_job',
    category: 'work',
    ja: '豚肉料理店（とんかつ・ラーメンなど）の調理',
    romaji: 'Butaniku ryōri-ten (Tonkatsu, Rāmen nado) no chōri',
    ruling: 'differ',
    ar: {
      title: 'الطبخ في مطاعم الخنزير',
      why: 'مثل محلات التونكاتسو والرامن المعتمد على مرق الخنزير. أغلب العلماء يمنعون بيع الخنزير وتقديمه ولو لغير المسلمين، خاصة إذا كان هو أساس عمل المحل.',
      scholars: 'في مطعم عام يقدم أصنافاً كثيرة، أجاز بعض العلماء العمل عند الحاجة مع تجنب طبخ الخنزير بيدك قدر الإمكان، ومنعه آخرون. وعند الشافعية والحنابلة يجب غسل ما يلمس الخنزير سبع مرات إحداها بالتراب.',
    },
    en: {
      title: 'Cooking at pork restaurants',
      why: 'For example tonkatsu shops or ramen built on pork broth. Most scholars forbid selling or serving pork even to non-Muslims, especially when it is the core of the business.',
      scholars: 'In a general restaurant with many dishes, some scholars allowed working out of need while avoiding cooking pork yourself where possible; others did not. For Shafi\'is and Hanbalis, whatever touches pork must be washed seven times, once with earth.',
    },
    alternatives: [
      { ja: 'ハラールレストラン・弁当工場（豚なしライン）', ar: 'المطاعم الحلال أو مصانع الأكل في خطوط لا خنزير فيها', en: 'Halal restaurants or food factories on lines with no pork' },
    ],
  },
  {
    id: 'night_work',
    category: 'work',
    ja: 'パチンコ店・キャバクラ・ホストクラブ',
    romaji: 'Pachinko-ten / Kyabakura / Hosuto kurabu',
    ruling: 'haram',
    ar: {
      title: 'العمل في صالات القمار وأماكن السهر',
      why: 'العمل في صالة الباتشينكو خدمة للقمار. والكيباكورا والهوست كلوب قائمة على مجالسة الجنس الآخر وتقديم الخمر. ورواتبها العالية لا تغير الحكم.',
    },
    en: {
      title: 'Working at gambling halls and hostess clubs',
      why: 'Working at a pachinko hall serves gambling. Hostess and host clubs are built on keeping company with the opposite sex and serving alcohol. High pay does not change the ruling.',
    },
    alternatives: [
      { ja: '工場・倉庫・配送', ar: 'المصانع والمخازن والتوصيل', en: 'Factories, warehouses and delivery' },
    ],
  },

  // ───────── Non-food products ─────────
  {
    id: 'pig_bristle',
    category: 'products',
    ja: '豚毛ブラシ',
    romaji: 'Butage burashi',
    ruling: 'differ',
    ar: {
      title: 'فُرش شعر الخنزير',
      why: 'منتشرة جداً في اليابان: فرش الشعر، وفرش المكياج، وفرش الحلاقة، وفرش الرسم. اقرأ الملصق: «豚毛» تعني شعر خنزير.',
      scholars: 'عند الشافعية والحنابلة الخنزير نجس كله فلا تُستعمل. وعند المالكية شعره طاهر، وأجاز بعض الحنفية الانتفاع به للحاجة. الأحوط تجنبها ما دام البديل متوفراً.',
    },
    en: {
      title: 'Pig-bristle brushes',
      why: 'Very common in Japan: hair brushes, make-up brushes, shaving brushes and paint brushes. Read the label: "butage" (豚毛) means pig bristle.',
      scholars: 'For Shafi\'is and Hanbalis the pig is wholly impure, so they are not used. For Malikis its hair is pure, and some Hanafis allowed using it out of need. Since alternatives are easy to find, avoiding them is safer.',
    },
    alternatives: [
      { ja: '獣毛不使用・ナイロン毛・合成毛', ar: 'الشعر الصناعي أو النايلون', en: 'Synthetic or nylon bristles' },
      { ja: '馬毛・山羊毛', ar: 'شعر الخيل أو الماعز', en: 'Horse or goat hair' },
    ],
  },
  {
    id: 'pigskin',
    category: 'products',
    ja: '豚革・ピッグスキン',
    romaji: 'Butagawa / Piggu sukin',
    ruling: 'differ',
    ar: {
      title: 'جلد الخنزير',
      why: 'يُستخدم كثيراً في اليابان في بطانة الأحذية والجزم الجلدية، والقفازات، والشنط، والمحافظ. ابحث في الملصق عن «豚革» أو «ピッグスキン» أو «pig skin».',
      scholars: 'جمهور العلماء (ومنهم الحنفية) يرون أن جلد الخنزير لا يطهر بالدباغ، فيُتجنب. وخالف في ذلك أبو يوسف والظاهرية.',
    },
    en: {
      title: 'Pigskin leather',
      why: 'Widely used in Japan in shoe linings, gloves, bags and wallets. Look on the label for "butagawa" (豚革), "piggu sukin" or "pig skin".',
      scholars: 'Most scholars (Hanafis included) hold that pigskin is not purified by tanning, so it is avoided. Abu Yusuf and the Zahiris disagreed.',
    },
    alternatives: [
      { ja: '牛革・羊革', ar: 'جلد البقر أو الغنم', en: 'Cow or sheep leather' },
      { ja: '合成皮革・合皮', ar: 'الجلد الصناعي', en: 'Synthetic leather' },
    ],
  },
  {
    id: 'pig_ingredients',
    category: 'products',
    ja: '豚プラセンタ・豚コラーゲン・ゼラチンカプセル',
    romaji: 'Buta purasenta / Buta korāgen / Zerachin kapuseru',
    ruling: 'differ',
    ar: {
      title: 'مكونات الخنزير في التجميل والمكملات',
      why: 'كريمات ومشروبات «プラセンタ» و«コラーゲン» كثير منها من الخنزير، وكبسولات الأدوية والمكملات غالباً من الجيلاتين الحيواني.',
      scholars: 'ما يُؤكل أو يُشرب منها حكمه حكم الطعام فيُتجنب. وفي ما يُدهن على الجلد خلاف، وأكثر العلماء يمنعون استعمال النجس على البدن بلا حاجة. والدواء الضروري الذي لا بديل له يجوز للضرورة.',
    },
    en: {
      title: 'Pig-derived ingredients in beauty products and supplements',
      why: 'Many "placenta" and "collagen" creams and drinks are from pigs, and capsules in medicine and supplements are usually animal gelatin.',
      scholars: 'What is eaten or drunk follows the food ruling, so avoid it. For what goes on the skin scholars differ, and most forbid putting impure substances on the body without need. A needed medicine with no alternative is allowed out of necessity.',
    },
    alternatives: [
      { ja: '植物性カプセル・HPMCカプセル', ar: 'الكبسولات النباتية', en: 'Vegetable (HPMC) capsules' },
      { ja: 'マリンコラーゲン（魚由来）', ar: 'الكولاجين البحري من السمك', en: 'Marine (fish) collagen' },
      { ja: '馬プラセンタ・植物性プラセンタ', ar: 'بلاسنتا الخيل أو البلاسنتا النباتية', en: 'Horse or plant placenta' },
    ],
  },
  {
    id: 'alcohol_cosmetics',
    category: 'products',
    ja: 'エタノール・アルコール配合・日本酒化粧水',
    romaji: 'Etanōru / Arukōru haigō / Nihonshu keshōsui',
    ruling: 'conditional',
    ar: {
      title: 'الكحول في مستحضرات التجميل والمعقمات',
      why: 'الكحول (エタノール) موجود في كثير من العطور والتونر ومعقمات اليد.',
      scholars: 'أكثر العلماء المعاصرين يجيزون الكحول الصناعي في ما يُستعمل على الجلد لأنه ليس خمراً يُشرب، ولا يرونه نجساً. أما المنتجات المصنوعة من الخمر نفسه مثل «日本酒化粧水» (تونر الساكي) أو «酒粕» فالأحوط تجنبها.',
    },
    en: {
      title: 'Alcohol in cosmetics and sanitisers',
      why: 'Alcohol (ethanol) is in many perfumes, toners and hand sanitisers.',
      scholars: 'Most contemporary scholars allow industrial alcohol in products used on the skin, since it is not a drink of khamr, and do not consider it impure. Products made from actual alcoholic drinks, such as sake toner (nihonshu keshōsui) or sake lees (sakekasu), are safer avoided.',
    },
    alternatives: [
      { ja: 'アルコールフリー・ノンアルコール', ar: 'المنتجات الخالية من الكحول', en: 'Alcohol-free products' },
    ],
  },

  // ───────── Customs & occasions ─────────
  {
    id: 'onsen',
    category: 'social',
    ja: '温泉・銭湯・サウナ',
    romaji: 'Onsen / Sentō / Sauna',
    ruling: 'conditional',
    ar: {
      title: 'الحمامات العامة (الأونسن والسينتو)',
      why: 'الاستحمام فيها يكون عراة تماماً أمام الآخرين من نفس الجنس، وكشف العورة والنظر إلى عورات الناس محرم. أما ماء الأونسن نفسه فلا حرج فيه.',
      scholars: 'يجوز الاستمتاع بالأونسن إذا كان خاصاً بك أو بأسرتك، أو في مكان يسمح بلبس ما يستر العورة.',
    },
    en: {
      title: 'Public baths (onsen and sentō)',
      why: 'Bathing there is fully naked in front of others of the same sex, and showing your awrah or looking at others\' is forbidden. The onsen water itself is fine.',
      scholars: 'Enjoying an onsen is allowed when it is private to you or your family, or where covering garments are allowed.',
    },
    alternatives: [
      { ja: '貸切風呂・家族風呂', ar: 'الحمام المحجوز الخاص (كاشيكيري بورو) أو حمام العائلة', en: 'Private reserved bath (kashikiri-buro) or family bath' },
      { ja: '客室露天風呂付き', ar: 'غرفة فندق فيها أونسن خاص', en: 'Hotel room with its own open-air bath' },
      { ja: '湯浴み着OK', ar: 'أماكن تسمح بلبس ملابس الاستحمام', en: 'Places that allow bathing wear (yuamigi)' },
      { ja: '足湯', ar: 'حمام القدمين (آشيو) المجاني في الشارع', en: 'Free public foot baths (ashiyu)' },
    ],
  },
  {
    id: 'nomikai',
    category: 'social',
    ja: '飲み会・忘年会・新年会',
    romaji: 'Nomikai / Bōnenkai / Shinnenkai',
    ruling: 'differ',
    ar: {
      title: 'حفلات الشرب مع الشغل',
      why: 'حفلات الشركة والجامعة، خاصة «忘年会» آخر السنة، غالباً في إيزاكايا والخمر فيها أساسي. وفي الحديث النهي عن الجلوس على مائدة يُدار عليها الخمر.',
      scholars: 'بعض العلماء يمنع الحضور مطلقاً. وأجاز آخرون الحضور عند الحاجة لعلاقات العمل مع عدم الشرب وإظهار الإنكار بالامتناع، وتجنب الجلوس مع من يشرب قدر الإمكان. لا تشعر بالحرج من الرفض: قول «お酒は飲めません» مقبول جداً في اليابان.',
    },
    en: {
      title: 'Work drinking parties',
      why: 'Company and university parties, especially the year-end "bōnenkai", are usually in izakaya with alcohol at the centre. A hadith forbids sitting at a table where alcohol is passed around.',
      scholars: 'Some scholars forbid attending at all. Others allow attending out of need for work relations without drinking, showing disapproval by abstaining, and avoiding sitting with drinkers where possible. Do not feel awkward refusing: "O-sake wa nomemasen" (I don\'t drink) is very accepted in Japan.',
    },
    alternatives: [
      { ja: 'ランチ会・カフェ会', ar: 'اقترح غداء جماعياً أو لقاء في مقهى بدلاً منها', en: 'Suggest a group lunch or café meet-up instead' },
      { ja: 'ソフトドリンク・ノンアルコール', ar: 'إذا حضرت، اطلب مشروبات غازية أو عصير', en: 'If you attend, order soft drinks or juice' },
    ],
  },
  {
    id: 'alcohol_gifts',
    category: 'social',
    ja: 'お酒の贈り物（お歳暮・お中元・手土産）',
    romaji: 'O-sake no okurimono (Oseibo / Ochūgen / Temiyage)',
    ruling: 'haram',
    ar: {
      title: 'إهداء الخمر في المواسم',
      why: 'في اليابان من العادة إهداء الساكي أو البيرة للمدير أو الجيران في «お歳暮» آخر السنة و«お中元» الصيف. شراء الخمر وإهداؤه إعانة على شربه، فلا يجوز ولو كان المُهدى إليه غير مسلم.',
    },
    en: {
      title: 'Giving alcohol as a seasonal gift',
      why: 'In Japan it is common to give sake or beer to a boss or neighbours for year-end "oseibo" and summer "ochūgen". Buying and gifting alcohol helps someone drink it, so it is not allowed, even for a non-Muslim.',
    },
    alternatives: [
      { ja: '和菓子・果物・お茶・コーヒー', ar: 'الحلويات اليابانية والفواكه والشاي والقهوة', en: 'Japanese sweets, fruit, tea and coffee' },
      { ja: 'カタログギフト', ar: 'هدية الكتالوج: المُهدى إليه يختار بنفسه', en: 'Catalogue gift: the receiver chooses' },
    ],
  },
  {
    id: 'funeral_incense',
    category: 'social',
    ja: 'お葬式の焼香・仏壇への合掌',
    romaji: 'O-sōshiki no shōkō / Butsudan e no gasshō',
    ruling: 'conditional',
    ar: {
      title: 'حضور جنازة زميل ياباني',
      why: 'تقديم العزاء والحضور إحساناً لأهل المتوفى جائز. أما حرق البخور (焼香) والانحناء والتصفيق أمام صورة الميت أو المذبح البوذي فهي شعائر دينية لا يشارك فيها المسلم.',
    },
    en: {
      title: 'Attending a Japanese colleague\'s funeral',
      why: 'Attending and offering condolences out of kindness to the family is allowed. Burning incense (shōkō) and bowing or clapping before the deceased\'s photo or the Buddhist altar are religious rites a Muslim does not take part in.',
    },
    alternatives: [
      { ar: 'احضر وقدّم العزاء، وعند دورك انحنِ للأسرة فقط، وقل بأدب إن دينك لا يسمح بالبخور. اليابانيون يتفهمون ذلك عادة', en: 'Attend and give condolences; when your turn comes, bow to the family only and politely say your religion does not allow the incense. Japanese people usually understand' },
    ],
  },

  // ───────── Beliefs & rituals ─────────
  {
    id: 'shrine_worship',
    category: 'beliefs',
    ja: '神社・お寺の参拝・初詣',
    romaji: 'Jinja / O-tera no sanpai / Hatsumōde',
    ruling: 'haram',
    ar: {
      title: 'العبادة في المعابد (الجينجا والأوتيرا)',
      why: 'المشاركة في شعائر العبادة في المعابد مثل رمي العملة والتصفيق والدعاء أمام المعبد، أو الزيارة الدينية في رأس السنة (初詣)، عبادة لغير الله، وهذا شرك محرم.',
      scholars: 'دخول المعبد للسياحة أو التعلم بدون أي مشاركة في العبادة فيه خلاف: بعض العلماء يكرهه أو يمنعه، وأجازه آخرون عند الحاجة أو لغرض صحيح.',
    },
    en: {
      title: 'Worship at shrines and temples',
      why: 'Taking part in worship at shrines or temples, like throwing a coin, clapping and praying before the altar, or the New Year visit (hatsumōde), is worship of other than Allah, which is shirk and forbidden.',
      scholars: 'Entering one for sightseeing or learning without any worship is debated: some scholars dislike or forbid it, others allow it out of need or for a valid purpose.',
    },
    alternatives: [
      { ja: 'モスク見学・イベント', ar: 'زيارة المسجد القريب وحضور فعالياته في المواسم', en: 'Visiting the nearby mosque and its seasonal events' },
    ],
  },
  {
    id: 'omamori',
    category: 'beliefs',
    ja: 'お守り・おみくじ・絵馬・パワースポット',
    romaji: 'O-mamori / O-mikuji / Ema / Pawā supotto',
    ruling: 'haram',
    ar: {
      title: 'التمائم وأوراق الحظ',
      why: '«お守り» تميمة تُعلق في الشنطة أو السيارة على أنها تحمي أو تجلب الحظ، وفي الحديث: «من علّق تميمة فقد أشرك». و«おみくじ» ورقة تخبر بالحظ، و«絵馬» لوح تُكتب عليه الأمنيات للآلهة. وكلها مخالفة للتوحيد، ولو اشتريتها كتذكار.',
    },
    en: {
      title: 'Charms and fortune slips',
      why: '"O-mamori" is a charm hung on a bag or in a car to protect or bring luck, and a hadith says "whoever hangs an amulet has committed shirk". "O-mikuji" is a fortune slip, and an "ema" is a plaque of wishes to the gods. All go against tawhid, even if bought as a souvenir.',
    },
    alternatives: [
      { ar: 'أذكار الصباح والمساء والدعاء والتوكل على الله، وصلاة الاستخارة عند الحيرة', en: 'Morning and evening adhkar, du\'a and trust in Allah, and istikhara prayer when unsure' },
    ],
  },
  {
    id: 'fortune_telling',
    category: 'beliefs',
    ja: '占い・星座占い・血液型占い・手相',
    romaji: 'Uranai / Seiza uranai / Ketsuekigata uranai / Tesō',
    ruling: 'haram',
    ar: {
      title: 'قراءة الطالع والأبراج',
      why: 'برامج الصباح في التلفزيون تعرض حظ الأبراج يومياً، ومنتشر ربط الشخصية بفصيلة الدم، ومحلات قراءة الكف. وفي الحديث: «من أتى عرّافاً فسأله عن شيء لم تُقبل له صلاة أربعين ليلة»، ومن صدّقه فالأمر أشد.',
    },
    en: {
      title: 'Fortune-telling and horoscopes',
      why: 'Morning TV shows give daily star-sign luck, linking personality to blood type is popular, and palm-reading booths are common. A hadith says: "Whoever goes to a fortune-teller and asks him about something, his prayer is not accepted for forty nights", and believing him is graver still.',
    },
    alternatives: [
      { ar: 'صلاة الاستخارة والاستشارة عند اتخاذ القرارات', en: 'Istikhara prayer and seeking advice when deciding' },
    ],
  },
];

export function getBeyondFoodByCategory(category: BeyondFoodCategoryId): BeyondFoodItem[] {
  return BEYOND_FOOD_ITEMS.filter((item) => item.category === category);
}
