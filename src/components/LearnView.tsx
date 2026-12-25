import { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  RotateCcw,
  Tag,
  XCircle,
} from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { Language } from '../types/halal';

interface LearnViewProps {
  lang: Language;
  embedded?: boolean;
}

interface QuizQuestion {
  id: string;
  question_ar: string;
  question_en: string;
  options: { ar: string; en: string }[];
  correctIndex: number;
  explanation_ar: string;
  explanation_en: string;
}

interface Lesson {
  id: string;
  number: number;
  title_ar: string;
  title_en: string;
  summary_ar: string;
  summary_en: string;
  points: {
    heading_ar: string;
    heading_en: string;
    ja_example?: string;
    body_ar: string;
    body_en: string;
  }[];
  quiz: QuizQuestion[];
}

const LESSONS: Lesson[] = [
  {
    id: 'label-reading',
    number: 1,
    title_ar: 'كيف تقرأ ملصق المكونات الياباني (原材料名)',
    title_en: 'How to Read a Japanese Ingredient Label (原材料名)',
    summary_ar:
      'تتبع الملصقات الغذائية في اليابان قواعد قانونية دقيقة تساعدك على معرفة المكونات الأساسية والمواد المضافة ومسببات الحساسية بسرعة.',
    summary_en:
      'Japanese food labels follow strict legal formatting rules that help you identify core ingredients, additives, and allergens quickly.',
    points: [
      {
        heading_ar: '1. الترتيب التنازلي حسب الوزن',
        heading_en: '1. Descending Order by Weight',
        ja_example: '原材料名：小麦粉、砂糖、植物油脂、ショートニング／膨脹剤、乳化剤',
        body_ar:
          'تُكتب المكونات من الأكثر وزناً إلى الأقل وزناً. إذا ظهر «ラード» أو «豚脂» في البداية فهو مكون رئيسي كبير.',
        body_en:
          'Ingredients are listed heaviest first. If pork or lard appears near the front, it makes up a large share of the product.',
      },
      {
        heading_ar: '2. علامة الشرطة المائلة ( / ) الفاصلة',
        heading_en: '2. The Slash ( / ) Separator',
        ja_example: '砂糖、ココアバター、全粉乳 ／ 乳化剤、香料',
        body_ar:
          'كل ما يأتي قبل علامة «／» هو من المكونات الغذائية الأساسية، وكل ما يأتي بعدها هو من «المضافات الغذائية» (添加物) مثل المستحلبات والملونات والنكهات.',
        body_en:
          'Everything before the slash (／) is a base food ingredient; everything after it is a food additive (添加物) such as emulsifiers, colors, and flavorings.',
      },
      {
        heading_ar: '3. قسم مسببات الحساسية (アレルゲン)',
        heading_en: '3. Allergens Section (一部に〇〇を含む)',
        ja_example: '（一部に小麦・乳成分・大豆・豚肉・ゼラチンを含む）',
        body_ar:
          'غالباً في نهاية القائمة يكتب المصنّع «一部に…を含む» لذكر مسببات الحساسية الإلزامية والموصى بها — ومنها 豚肉 (خنزير) و ゼラチン (جيلاتين) و 牛肉 (لحم بقري).',
        body_en:
          'At the end of the list, manufacturers summarize allergens using 「一部に…を含む」 ("contains... in part"), which frequently reveals 豚肉 (pork), ゼラチン (gelatin), or 牛肉 (beef).',
      },
    ],
    quiz: [
      {
        id: 'q1-1',
        question_ar: 'ماذا يمثل الفاصل «／» داخل قائمة المكونات اليابانية (原材料名)؟',
        question_en: 'What does the slash (／) separate inside a Japanese 原材料名 list?',
        options: [
          { ar: 'المكونات الحلال عن المحرمة', en: 'Halal vs Haram items' },
          {
            ar: 'المكونات الغذائية الأساسية عن المضافات الغذائية (添加物)',
            en: 'Base ingredients from food additives (添加物)',
          },
          { ar: 'مكونات النكهة فقط', en: 'Flavorings only' },
        ],
        correctIndex: 1,
        explanation_ar:
          'قانون وضع العلامات الياباني يضع خط «／» للفصل بين المكونات الأساسية (قبل الخط) والمضافات الغذائية مثل 乳化剤 و 香料 (بعد الخط).',
        explanation_en:
          'Japanese labeling law uses ／ to separate base ingredients (before the slash) from food additives (after the slash).',
      },
      {
        id: 'q1-2',
        question_ar: 'كيف تُرتب المكونات داخل قائمة 原材料名؟',
        question_en: 'How are ingredients ordered in 原材料名?',
        options: [
          { ar: 'أبجدياً', en: 'Alphabetically' },
          { ar: 'من الأثقل وزناً إلى الأخف وزناً', en: 'By weight descending (heaviest first)' },
          { ar: 'من الأغلى سعراً', en: 'By cost' },
        ],
        correctIndex: 1,
        explanation_ar: 'المكون الأول هو الأعلى نسبة في المنتج، والأخير هو الأقل.',
        explanation_en: 'The first ingredient makes up the highest percentage by weight.',
      },
    ],
  },
  {
    id: 'bracket-notes',
    number: 2,
    title_ar: 'فهم الملاحظات بين الأقواس مثل (豚肉を含む) و (大豆由来)',
    title_en: 'Understanding Bracket Notes Like (豚肉を含む) & (大豆由来)',
    summary_ar:
      'الأقواس في الملصقات اليابانية غالباً ما تحسم الشك حول مصدر المكون؛ كلمة «由来» تعني "مشتق من" و«を含む» تعني "يحتوي على".',
    summary_en:
      'Parenthetical notes often settle whether an additive is plant- or animal-derived: 「由来」 means "derived from", while 「を含む」 means "contains".',
    points: [
      {
        heading_ar: '1. عبارة (〇〇由来) — المصدر المباشر للمضاف',
        heading_en: '1. (〇〇由来) — Direct Origin of an Additive',
        ja_example: '乳化剤(大豆由来)  vs  ゼラチン(豚由来)',
        body_ar:
          'إذا كُتب «乳化剤(大豆由来)» فالمستحلب مشتق من فول الصويا (آمن)، أما «ゼラチン(豚由来)» فيعني جيلاتين خنزير (حرام).',
        body_en:
          '「乳化剤(大豆由来)」 means soy-derived emulsifier (plant-based), whereas 「ゼラチン(豚由来)」 explicitly means pork-derived gelatin (haram).',
      },
      {
        heading_ar: '2. عبارة (一部に大豆・乳成分を含む) أو (豚肉を含む)',
        heading_en: '2. (一部に大豆・乳成分を含む) vs (豚肉を含む)',
        ja_example: 'たん白加水分解物(豚肉・大豆を含む)',
        body_ar:
          'وجود كلمة «豚肉を含む» يعني أن الخليط يحتوي على مشتق خنزير ولو كان المكون الرئيسي مبهماً مثل التوابل أو البروتين المتحلل.',
        body_en:
          'Seeing 「豚肉を含む」 inside brackets means pork derivatives are present in that compound ingredient (common in flavorings and protein hydrolysates).',
      },
      {
        heading_ar: '3. تنويه خط الإنتاج المشترك مقابل المكونات الفعلية',
        heading_en: '3. (国内製造) & Cross-Contamination Notes',
        ja_example: '砂糖(国内製造)  |  本品製造工場では…を含む製品を生産しています',
        body_ar:
          'عبارة «国内製造» تعني "مُصنّع في اليابان" ولا تحدد المصدر (نباتي/حيواني). أما «本品製造工場では…» فتعني أن نفس المصنع ينتج منتجات أخرى بتلك المواد.',
        body_en:
          '「国内製造」 only indicates "manufactured in Japan", not animal/plant origin. 「本品製造工場では…」 warns about shared factory lines.',
      },
    ],
    quiz: [
      {
        id: 'q2-1',
        question_ar: 'أي مكون من الآتي نباتي المصدر بوضوح بناءً على الأقواس؟',
        question_en: 'Which ingredient below clearly states a plant source in its brackets?',
        options: [
          { ar: '乳化剤(大豆由来)', en: '乳化剤(大豆由来)' },
          { ar: 'たん白加水分解物(豚肉を含む)', en: 'たん白加水分解物(豚肉を含む)' },
          { ar: '砂糖(国内製造)', en: '砂糖(国内製造)' },
        ],
        correctIndex: 0,
        explanation_ar: 'كلمة «大豆由来» تعني مشتق من فول الصويا، بينما 豚肉 تعني لحم خنزير و 国内製造 تعني التصنيع محلياً فقط.',
        explanation_en: '大豆由来 means derived from soybeans; 豚肉 is pork and 国内製造 only tells the country of manufacture.',
      },
      {
        id: 'q2-2',
        question_ar: 'ماذا تعني عبارة (豚肉・ゼラチンを含む)؟',
        question_en: 'What does (豚肉・ゼラチンを含む) indicate?',
        options: [
          { ar: 'خالٍ من الخنزير والجيلاتين', en: 'Free from pork and gelatin' },
          { ar: 'يحتوي على لحم خنزير وجيلاتين', en: 'Contains pork and gelatin' },
          { ar: 'نباتي 100%', en: '100% plant-based' },
        ],
        correctIndex: 1,
        explanation_ar: 'الفعل «を含む» يعني "يتضمن / يحتوي على".',
        explanation_en: '「を含む」 translates directly to "contains / includes".',
      },
    ],
  },
  {
    id: 'halal-logos',
    number: 3,
    title_ar: 'شعارات الحلال في اليابان وكيفية التعرّف عليها',
    title_en: 'Halal Logos in Japan & How to Recognize Them',
    summary_ar:
      'توجد في اليابان هيئات اعتماد حلال موثوقة، كما توجد شعارات غير رسمية مثل "Muslim Friendly" يجب فهم الفرق بينها.',
    summary_en:
      'Japan has recognized halal certification bodies alongside informal "Muslim Friendly" labels — knowing the difference prevents mistakes.',
    points: [
      {
        heading_ar: '1. هيئات الاعتماد اليابانية المعترف بها',
        heading_en: '1. Recognized Japanese Halal Certifiers',
        ja_example: 'NAHA (Nippon Asia Halal) · JHA (Japan Halal Assoc.) · JIT · MPJA',
        body_ar:
          'من أبرز الجهات المعتمدة في اليابان: جمعية الحلال اليابانية (JHA)، هيئة نيبون آسيا للحلال (NAHA)، هيئة JIT، وجمعية مسلمي اليابان المهنية (MPJA). غالباً يحمل الشعار اسم الهيئة ورقم الشهادة.',
        body_en:
          'Trusted certifiers include JHA (Japan Halal Association), NAHA (Nippon Asia Halal Association), JIT (Japan Islamic Trust), and MPJA. Authentic marks usually show the organization name and a certificate number.',
      },
      {
        heading_ar: '2. شعارات الحلال الدولية على المنتجات المستوردة',
        heading_en: '2. Imported Halal Marks (MUI, JAKIM, MUIS)',
        ja_example: 'MUI (Indonesia) · JAKIM (Malaysia) · MUIS (Singapore)',
        body_ar:
          'في متاجر مثل Don Quijote أو Gyomu Super ستجد منتجات مستوردة تحمل شعار JAKIM الماليزي أو MUI الإندونيسي أو MUIS السنغافوري — وهي شعارات اعتماد رسمية.',
        body_en:
          'Stores like Gyomu Super and Don Quijote carry imported foods certified by JAKIM (Malaysia), MUI (Indonesia), or MUIS (Singapore).',
      },
      {
        heading_ar: '3. الحذر من عبارة «Muslim Friendly» أو الشعارات الذاتية',
        heading_en: '3. "Muslim Friendly" / Pork-Free ≠ Full Halal Certification',
        ja_example: 'ムスリムフレンドリー / 豚肉不使用 (Pork-Free Only)',
        body_ar:
          'تضع بعض المطاعم أو العبوات علامة خضراء مكتوباً عليها «Muslim Friendly» أو «No Pork» لكنها قد تستخدم ميرين (كحول طهي) أو لحماً غير مذبوح شرعياً. تحقق دائماً من المكونات.',
        body_en:
          'Self-declared "Muslim Friendly" or "No Pork" signs may still involve mirin/sake cooking alcohol or non-zabiha meat. Always read the ingredient breakdown too.',
      },
    ],
    quiz: [
      {
        id: 'q3-1',
        question_ar: 'ماذا يعني وجود علامة «豚肉不使用» أو «Muslim Friendly» وحدها بدون شهادة؟',
        question_en: 'What does an uncertified "Muslim Friendly" or "豚肉不使用" label guarantee?',
        options: [
          {
            ar: 'يضمن خلو الطبق من الخنزير فقط، وقد يحتوي على كحول طهي أو لحم غير مذبوح',
            en: 'Only no pork — cooking alcohol or non-zabiha meat may still be used',
          },
          { ar: 'يعني أنه معتمد رسمياً من JAKIM', en: 'It is officially JAKIM certified' },
          { ar: 'يعني أنه خالٍ من كل المضافات الحيوانية والكحول', en: 'Guaranteed 100% alcohol and animal-free' },
        ],
        correctIndex: 0,
        explanation_ar: 'شهادة الحلال الرسمية تراجع الذبح والكحول والتلوث المتبادل، بينما «Pork-Free» تنفي الخنزير فقط.',
        explanation_en: 'Only formal halal certification audits zabiha slaughter, alcohol, and cross-contact.',
      },
      {
        id: 'q3-2',
        question_ar: 'أيّ مما يلي تُعد جهة اعتماد حلال يابانية معروفة؟',
        question_en: 'Which of the following is a recognized Japanese halal certifier?',
        options: [
          { ar: 'JHA / NAHA / JIT / MPJA', en: 'JHA / NAHA / JIT / MPJA' },
          { ar: 'JAS (علامة الجودة الزراعية اليابانية)', en: 'JAS standard mark' },
          { ar: '賞味期限 (تاريخ الانتهاء)', en: '賞味期限 (best-before mark)' },
        ],
        correctIndex: 0,
        explanation_ar: 'JHA و NAHA و JIT و MPJA هي من أبرز هيئات إصدار شهادات الحلال في اليابان.',
        explanation_en: 'JHA, NAHA, JIT, and MPJA are recognized Japanese halal certification organizations.',
      },
    ],
  },
  {
    id: 'e-numbers',
    number: 4,
    title_ar: 'ورقة الغش السريعة لرموز E (E-Numbers Cheat Sheet)',
    title_en: 'E-Numbers Cheat Sheet in Japan & Imported Snacks',
    summary_ar:
      'في اليابان غالباً ما تُكتب المضافات بأسمائها اليابانية بدلاً من أرقام E، لكن معرفة العلاقة بينهما تحميك في المنتجات المحلية والمستوردة.',
    summary_en:
      'Japanese labels usually print Japanese additive names rather than E-numbers, but knowing the mapping helps on both local and imported packs.',
    points: [
      {
        heading_ar: 'حرام غالباً (يُتجنب): E120 · E1510',
        heading_en: 'Haram / Avoid: E120 · E1510',
        ja_example: 'E120 = コチニール色素 / カルミン  |  E1510 = 酒精 / エタノール',
        body_ar:
          'E120 (الكارمين/القرمز) يُستخلص من الحشرات. وE1510 هو الإيثانول (الكحول المضاف كمذيب أو حافظ في الكيك الياباني).',
        body_en:
          'E120 (Carmine / Cochineal) is insect-derived. E1510 is Ethanol (酒精), commonly added as a preservative in Japanese cakes.',
      },
      {
        heading_ar: 'شبهة عالية (تحقق من المصدر): E441 · E471 · E422 · E631/E635',
        heading_en: 'High Suspicion (Verify Source): E441 · E471 · E422 · E631/E635',
        ja_example: 'E441 = ゼラチン | E471/E472 = 乳化剤 | E422 = グリセリン | E631/E635 = 調味料(核酸)',
        body_ar:
          'قد تكون من أصل خنزيري أو بقري غير مذبوح أو نباتي. E631 (إينوزينات) قد يكون من السمك أو اللحوم، وE471 من دهن حيواني أو زيت نخيل.',
        body_en:
          'May come from pork, non-zabiha beef, or plants. E631/E635 (nucleotides in ramen seasoning) can be meat- or fish-derived; E471 can be animal tallow/lard or palm oil.',
      },
      {
        heading_ar: 'شبهة منخفضة / غالباً نباتي: E322 · E621',
        heading_en: 'Low Suspicion / Usually Plant or Fermented: E322 · E621',
        ja_example: 'E322 = レシチン (大豆/卵黄) | E621 = グルタミン酸ナトリウム / 調味料(アミノ酸)',
        body_ar:
          'E322 (الليسيتين) في اليابان غالباً من فول الصويا أو صفار البيض، وE621 (MSG) يُنتج بالتخمير النباتي عادةً (تحقق إذا كتب 調味料(アミノ酸等) لأن بعض الخلطات تضيف E631).',
        body_en:
          'E322 (Lecithin) is usually soy or egg yolk; E621 (MSG) is typically plant-fermented, though 「調味料(アミノ酸等)」 blends can include E631/E635.',
      },
    ],
    quiz: [
      {
        id: 'q4-1',
        question_ar: 'ما المقابل الياباني لرمز E441 الذي يتطلب الحذر الشديد في الحلوى؟',
        question_en: 'What is the Japanese name for E441, which is frequently pork-derived in sweets?',
        options: [
          { ar: 'ゼラチン (جيلاتين)', en: 'ゼラチン (Gelatin)' },
          { ar: '砂糖 (سكر)', en: '砂糖 (Sugar)' },
          { ar: '塩 (ملح)', en: '塩 (Salt)' },
        ],
        correctIndex: 0,
        explanation_ar: 'E441 هو الجيلاتين (ゼラチン)، وفي اليابان يُصنع غالباً من الخنزير ما لم يُنص على أنه بقري حلال أو سمكي.',
        explanation_en: 'E441 is gelatin (ゼラチン), most commonly pork-derived in Japan unless stated as fish/halal beef.',
      },
      {
        id: 'q4-2',
        question_ar: 'إلى ماذا يشير رمز E120 (コチニール / カルミン)؟',
        question_en: 'What is E120 (コチニール色素 / カルミン)?',
        options: [
          { ar: 'صبغة قرمزية مستخلصة من حشرات القرمز', en: 'Red pigment extracted from cochineal insects' },
          { ar: 'مستخلص الشاي الأخضر', en: 'Green tea extract' },
          { ar: 'دقيق القمح', en: 'Wheat flour' },
        ],
        correctIndex: 0,
        explanation_ar: 'E120 يُستخلص من حشرات القرمز ويُصنف محرماً في دليلنا.',
        explanation_en: 'E120 (Carmine/Cochineal) is insect-derived and flagged as haram in our guide.',
      },
    ],
  },
];

const E_NUMBER_CHEATSHEET = [
  { code: 'E120', ja: 'コチニール色素 / カルミン', en: 'Carmine (Cochineal)', ar: 'ملون قرمزي (حشرات)', level: 'haram' },
  { code: 'E1510', ja: '酒精 / エタノール', en: 'Ethanol / Alcohol', ar: 'كحول / إيثانول', level: 'haram' },
  { code: 'E441', ja: 'ゼラチン', en: 'Gelatin', ar: 'جيلاتين', level: 'suspicious_high' },
  { code: 'E471 / E472', ja: '乳化剤 / グリセリン脂肪酸エステル', en: 'Mono- & diglycerides', ar: 'مستحلبات أحماض دهنية', level: 'suspicious_high' },
  { code: 'E473 / E475', ja: 'ショ糖脂肪酸エステル', en: 'Sucrose / Polyglycerol esters', ar: 'إسترات دهنية', level: 'suspicious_high' },
  { code: 'E422', ja: 'グリセリン', en: 'Glycerol / Glycerin', ar: 'جليسرين', level: 'suspicious_high' },
  { code: 'E470b / E570 / E572', ja: 'ステアリン酸塩', en: 'Stearic acid / Stearates', ar: 'أحماض/أملاح الستياريك', level: 'suspicious_high' },
  { code: 'E631 / E635', ja: '調味料(核酸等) / イノシン酸', en: 'Disodium inosinate / ribonucleotides', ar: 'محسنات نكهة (نيوكليوتيدات)', level: 'suspicious_high' },
  { code: 'E904', ja: 'シェラック / 光沢剤', en: 'Shellac (insect resin)', ar: 'شيلاك / ملمع', level: 'haram' },
  { code: 'E920', ja: 'L-システイン', en: 'L-Cysteine', ar: 'سيستئين (مخبوزات)', level: 'suspicious_high' },
  { code: 'E322', ja: 'レシチン / 乳化剤', en: 'Lecithin (often soy)', ar: 'ليسيثين (غالباً صويا)', level: 'suspicious_low' },
  { code: 'E621', ja: 'グルタミン酸Na / アミノ酸', en: 'MSG (Monosodium glutamate)', ar: 'غلوتامات الصوديوم', level: 'suspicious_low' },
] as const;

export function LearnView({ lang, embedded = false }: LearnViewProps) {
  const t = getCopy(lang);
  const [activeLessonId, setActiveLessonId] = useState<string>(LESSONS[0].id);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const activeLesson = LESSONS.find((l) => l.id === activeLessonId) ?? LESSONS[0];

  const lessonScore = activeLesson.quiz.reduce((acc, q) => {
    return acc + (answers[q.id] === q.correctIndex ? 1 : 0);
  }, 0);

  const answeredInLesson = activeLesson.quiz.filter(
    (q) => answers[q.id] !== undefined
  ).length;

  const handleResetQuiz = () => {
    setAnswers((prev) => {
      const next = { ...prev };
      for (const q of activeLesson.quiz) {
        delete next[q.id];
      }
      return next;
    });
  };

  const lessonIcons = [BookOpen, Tag, Award, FlaskConical];

  return (
    <div className="space-y-6">
      {!embedded && (
        <div>
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-6 h-6 text-teal-700" aria-hidden="true" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{t.learnTitle}</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">{t.learnSubtitle}</p>
        </div>
      )}

      {/* Lesson selector tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {LESSONS.map((lesson, idx) => {
          const Icon = lessonIcons[idx % lessonIcons.length];
          const isActive = lesson.id === activeLesson.id;
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => setActiveLessonId(lesson.id)}
              className={`min-h-[72px] p-4 rounded-2xl border text-start transition-all flex items-start gap-3 ${
                isActive
                  ? 'bg-teal-700 text-white border-teal-800 shadow-sm'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300 hover:bg-teal-50/40'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isActive ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-800'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[11px] font-bold ${
                    isActive ? 'text-teal-100' : 'text-teal-700'
                  }`}
                >
                  {lang === 'ar' ? `الدرس ${lesson.number}` : `Lesson ${lesson.number}`}
                </div>
                <div className="text-xs sm:text-sm font-bold leading-snug mt-0.5">
                  {lang === 'ar' ? lesson.title_ar : lesson.title_en}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Lesson Content */}
      <article className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="space-y-2 border-b border-slate-100 pb-5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            {lang === 'ar' ? activeLesson.title_ar : activeLesson.title_en}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {lang === 'ar' ? activeLesson.summary_ar : activeLesson.summary_en}
          </p>
        </div>

        <div className="space-y-4">
          {activeLesson.points.map((pt, i) => (
            <div
              key={i}
              className="rounded-2xl bg-[#F8FAF9] border border-slate-200 p-5 space-y-2.5"
            >
              <h3 className="text-base font-bold text-slate-900">
                {lang === 'ar' ? pt.heading_ar : pt.heading_en}
              </h3>
              {pt.ja_example && (
                <div className="rounded-xl bg-white border border-slate-200 px-4 py-2.5 font-jp text-sm sm:text-base font-bold text-slate-900 overflow-x-auto">
                  {pt.ja_example}
                </div>
              )}
              <p className="text-sm text-slate-700 leading-relaxed">
                {lang === 'ar' ? pt.body_ar : pt.body_en}
              </p>
            </div>
          ))}
        </div>

        {/* Special E-Numbers Table inside Lesson 4 */}
        {activeLesson.id === 'e-numbers' && (
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-4 py-3 text-xs sm:text-sm font-bold">
              {lang === 'ar'
                ? 'جدول مرجعي سريع لرموز E وما يقابلها باليابانية'
                : 'Quick E-Number ↔ Japanese Label Mapping'}
            </div>
            <div className="divide-y divide-slate-100">
              {E_NUMBER_CHEATSHEET.map((row) => (
                <div
                  key={row.code}
                  className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-code text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                        {row.code}
                      </span>
                      <span className="font-jp text-sm font-bold text-slate-900">
                        {row.ja}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {lang === 'ar' ? `${row.ar} · ${row.en}` : `${row.en} · ${row.ar}`}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold self-start sm:self-center whitespace-nowrap ${
                      row.level === 'haram'
                        ? 'bg-rose-100 text-rose-900'
                        : row.level === 'suspicious_high'
                        ? 'bg-amber-100 text-amber-950'
                        : 'bg-yellow-100 text-yellow-950'
                    }`}
                  >
                    {row.level === 'haram'
                      ? t.statusLabelHaram
                      : row.level === 'suspicious_high'
                      ? t.statusLabelSuspiciousHigh
                      : t.statusLabelSuspiciousLow}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Interactive Mini Quiz */}
        <section
          aria-label={t.quizTitle}
          className="rounded-2xl bg-slate-50 border border-slate-200 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-teal-700" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">{t.quizTitle}</h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-700 tabular-nums">
                {t.quizScoreLabel} {lessonScore} / {activeLesson.quiz.length}
              </span>
              {answeredInLesson > 0 && (
                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.quizReset}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-5">
            {activeLesson.quiz.map((q, qIdx) => {
              const chosen = answers[q.id];
              const hasAnswered = chosen !== undefined;
              const isCorrect = chosen === q.correctIndex;

              return (
                <div
                  key={q.id}
                  className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
                >
                  <div className="text-sm font-bold text-slate-900">
                    {qIdx + 1}. {lang === 'ar' ? q.question_ar : q.question_en}
                  </div>
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = chosen === optIdx;
                      const showCorrect = hasAnswered && optIdx === q.correctIndex;
                      const showWrong = hasAnswered && selected && !isCorrect;

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-start text-xs sm:text-sm font-medium transition-colors flex items-center justify-between gap-3 ${
                            showCorrect
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold'
                              : showWrong
                              ? 'bg-rose-50 border-rose-400 text-rose-950'
                              : selected
                              ? 'bg-teal-50 border-teal-500 text-teal-950'
                              : 'bg-slate-50/60 border-slate-200 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <span className="font-jp">
                            {lang === 'ar' ? opt.ar : opt.en}
                          </span>
                          {showCorrect && (
                            <CheckCircle2
                              className="w-4 h-4 text-emerald-700 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          {showWrong && (
                            <XCircle
                              className="w-4 h-4 text-rose-600 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {hasAnswered && (
                    <div
                      className={`rounded-xl p-3 text-xs leading-relaxed ${
                        isCorrect
                          ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                          : 'bg-amber-50 text-amber-950 border border-amber-200'
                      }`}
                    >
                      <span className="font-bold">
                        {isCorrect ? t.quizCorrect : t.quizIncorrect}{' '}
                      </span>
                      <span>{lang === 'ar' ? q.explanation_ar : q.explanation_en}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </article>
    </div>
  );
}
