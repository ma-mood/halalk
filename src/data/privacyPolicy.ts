/**
 * In-app privacy policy, written from what the code actually does (checked
 * 2026-12-26, public accounts switched off). Bump PRIVACY_POLICY_VERSION in
 * src/lib/userProfile.ts whenever this text changes.
 */
import type { Language } from '../types/halal';
import { policy as idPolicy } from '../locales/id';
import { policy as jaPolicy } from '../locales/ja';
import { policy as trPolicy } from '../locales/tr';
import { policy as bnPolicy } from '../locales/bn';
import { policy as urPolicy } from '../locales/ur';

export interface PolicySection {
  title: string;
  body: string[];
}

export interface PrivacyPolicyText {
  title: string;
  updatedNote: string;
  sections: PolicySection[];
}

export const PRIVACY_POLICY: Record<Language, PrivacyPolicyText> = {
  ar: {
    title: 'سياسة الخصوصية',
    updatedNote: 'آخر تحديث',
    sections: [
      {
        title: 'باختصار',
        body: [
          'يمكنك استخدام حلالك بالكامل دون إنشاء حساب.',
          'معظم بياناتك (السجل، المفضلة، مفتاح Gemini) تبقى على جهازك فقط.',
          'لا نطلب اسمك ولا بريدك الإلكتروني، ولا نرسل أي رسائل بريدية.',
          'لا نبيع بياناتك لأي جهة.',
        ],
      },
      {
        title: 'ما يُحفظ على جهازك فقط',
        body: [
          'سجل الفحوصات الأخيرة، والمنتجات والمكونات المفضلة، وسجل زيارات المطاعم.',
          'مفتاح Gemini الخاص بك إن أضفته. لا يُرسل إلى خوادمنا.',
          'نسخ مؤقتة من بيانات الخريطة والأماكن لتعمل دون إنترنت.',
          'آخر موقع استخدمته لأوقات الصلاة والقبلة، وإعدادات طريقة الحساب. تُحسب أوقات الصلاة على جهازك.',
          'تُحذف هذه البيانات إذا مسحت بيانات التطبيق أو المتصفح.',
        ],
      },
      {
        title: 'معرّف مجهول',
        body: [
          'عند الإبلاغ عن منتج أو إرساله للمراجعة أو مراسلتنا أو اقتراح مكان أو إضافته أو تقييمه أو التصويت عليه، ينشئ التطبيق معرّفاً مجهولاً عبر Firebase Authentication (من Google) لمنع التكرار والإزعاج. لا يحتوي هذا المعرّف على اسمك أو بريدك، ولا يُنشأ لمجرد التصفح.',
        ],
      },
      {
        title: 'ما يُحفظ على خوادمنا (Firebase Firestore من Google)',
        body: [
          'المنتجات التي ترسلها للمراجعة: رقم الباركود والاسم والمكونات وصورة الملصق، مع المعرّف. لا يقرؤها إلا المشرف، ولا يُنشر المنتج إلا بعد موافقته ودون معرّفك. تُحذف الصورة بعد المراجعة.',
          'البلاغات عن المنتجات: رقم الباركود والسبب والملاحظة وصورة الملصق التي تلتقطها، مع المعرّف. لا يقرؤها إلا المشرف.',
          'اقتراحات الأماكن: الاسم والنوع والعنوان والموقع أو رابط الخريطة والملاحظة، مع المعرّف. لا يقرؤها إلا المشرف، ولا يُنشر المكان إلا بعد موافقته.',
          'الأماكن التي تضيفها من زر «إضافة مكان» داخل الخريطة تظهر لكل المستخدمين فوراً بوصفها «غير موثقة» (الاسم والموقع والملاحظات وصورة الشهادة إن أضفتها).',
          'أصوات «تأكيد» و«بلاغ» على الأماكن، مرة واحدة لكل معرّف. أما تأكيدك للمنتجات فيبقى على جهازك.',
          'تقييمات الأماكن، مع المعرّف: النجوم تظهر للجميع، والتعليق لا يظهر إلا بعد مراجعة المشرف.',
          'رسائل «راسلنا»: نص الرسالة والرد عليها، مع المعرّف. لا يقرؤها إلا أنت والمشرف.',
          'عدّادات بسيطة لمنع الإرسال المتكرر (وقت آخر إرسال وعدد المرات).',
          'يبقى ما ترسله محفوظاً إلى أن تطلب حذفه أو يحذفه المشرف. مسح بيانات التطبيق من جهازك لا يحذفه من الخادم.',
        ],
      },
      {
        title: 'الموقع الجغرافي',
        body: [
          'نطلب الموقع لعرض الأماكن القريبة على الخريطة، ولملء الإحداثيات عندما تضغط «استخدم موقعي الحالي».',
          'لجلب الأماكن، يرسل التطبيق منطقة البحث إلى خدمات OpenStreetMap دون اسمك أو معرّفك. ترى هذه الخدمات عنوان الإنترنت (IP) الخاص بك مثل أي موقع تزوره.',
          'لا يُحفظ موقعك مع هويتك إلا إذا أرسلت بنفسك مكاناً أو اقتراحاً.',
          'تنبيه «أماكن جديدة قريبة» يقارن موقعك بالأماكن على جهازك فقط، ويعمل فقط إذا سمحت بالموقع مسبقاً. يمكنك إيقافه من الإعدادات.',
        ],
      },
      {
        title: 'خدمات خارجية',
        body: [
          'Google Firebase: المعرّف المجهول وقاعدة البيانات واستضافة التطبيق.',
          'Google Gemini: فقط عندما تستخدم مفتاحك. تُرسل الصورة أو النص من جهازك مباشرة إلى Google وتخضع لشروطها.',
          'Open Food Facts: يُرسل رقم الباركود للبحث عن المنتج.',
          'OpenStreetMap: صور الخريطة وبيانات الأماكن والبحث عن المدن.',
          'Google Fonts: تحميل خطوط التطبيق.',
          'روابط خرائط Google تفتح موقع Google خارج التطبيق.',
        ],
      },
      {
        title: 'بيانات تقنية',
        body: [
          'يعمل التطبيق على استضافة Google Firebase، وقد تحتفظ Google بسجلات تقنية معتادة مثل عنوان الإنترنت (IP). لا نستخدم أدوات إعلانات أو تتبع.',
        ],
      },
      {
        title: 'التواصل',
        body: [
          'لأي سؤال عن بياناتك أو لطلب حذفها، استخدم «راسلنا» في الصفحة الرئيسية أو الإعدادات. لا تحتاج إلى بريد إلكتروني، ويظهر الرد في المكان نفسه. أرسل طلب الحذف من الجهاز نفسه الذي أرسلت منه، لنتعرف على ما أرسلته.',
        ],
      },
    ],
  },
  en: {
    title: 'Privacy policy',
    updatedNote: 'Last updated',
    sections: [
      {
        title: 'In short',
        body: [
          'You can use Halalk fully without an account.',
          'Most of your data (history, favorites, Gemini key) stays on your device only.',
          "We don't ask for your name or email, and we don't send any emails.",
          "We don't sell your data.",
        ],
      },
      {
        title: 'Stored on your device only',
        body: [
          'Recent scan history, favorite products and ingredients, and restaurant visit history.',
          'Your Gemini key, if you add one. It is never sent to our servers.',
          'Cached map and place data so things work offline.',
          'The last location you used for prayer times and qibla, and your calculation settings. Prayer times are calculated on your device.',
          'This data is removed if you clear the app or browser data.',
        ],
      },
      {
        title: 'Anonymous ID',
        body: [
          'When you report a product or send one for review, message us, or suggest, add, rate or vote on a place, the app creates an anonymous ID through Firebase Authentication (by Google) to prevent duplicates and spam. It contains no name or email, and it is not created just by browsing.',
        ],
      },
      {
        title: 'Stored on our servers (Google Firebase Firestore)',
        body: [
          'Products you send for review: barcode, name, ingredients and the label photo, with the ID. Only the admin can read them, and a product is published only after approval and without your ID. The photo is deleted after review.',
          'Product reports: barcode, reason, note and the label photo you take, with the ID. Only the admin can read them.',
          'Place suggestions: name, type, address, location or map link, and note, with the ID. Only the admin can read them, and a place is published only after approval.',
          'Places you add with the map\'s "Add place" button are shown to all users right away as "unverified" (name, location, notes and a certificate photo if you add one).',
          '"Confirm" and "report" votes on places, one per ID. When you confirm a product, that stays on your device.',
          'Place ratings, with the ID: stars are shown to everyone, and a comment is shown only after the admin reviews it.',
          '"Contact us" messages: your text and our reply, with the ID. Only you and the admin can read them.',
          'Simple counters that stop repeated sending (time of last submission and a count).',
          'What you send is kept until you ask us to delete it or the admin removes it. Clearing the app data on your device does not delete it from the server.',
        ],
      },
      {
        title: 'Location',
        body: [
          'We ask for your location to show nearby places on the map, and to fill coordinates when you tap "Use my current location".',
          'To load places, the app sends the search area to OpenStreetMap services, without your name or ID. Like any site you visit, they can see your IP address.',
          'Your location is stored with your ID only if you submit a place or suggestion yourself.',
          'The "new places near you" alert compares your location with places on your device only, and runs only if you already allowed location. You can turn it off in Settings.',
        ],
      },
      {
        title: 'Third-party services',
        body: [
          'Google Firebase: anonymous ID, database and app hosting.',
          "Google Gemini: only when you use your own key. The photo or text goes from your device straight to Google, under Google's terms.",
          'Open Food Facts: the barcode number is sent to look up the product.',
          'OpenStreetMap: map images, place data and city search.',
          'Google Fonts: loads the fonts used in the app.',
          "Google Maps links open Google's site outside the app.",
        ],
      },
      {
        title: 'Technical data',
        body: [
          "The app is hosted on Google Firebase, and Google may keep standard technical logs such as IP addresses. We don't use advertising or tracking tools.",
        ],
      },
      {
        title: 'Contact',
        body: [
          'For questions about your data or to ask for deletion, use "Contact us" on the home page or in Settings. You don\'t need an email, and the reply appears in the same place. Send a deletion request from the same device you used, so we can find what you sent.',
        ],
      },
    ],
  },
  id: idPolicy,
  ja: jaPolicy,
  tr: trPolicy,
  bn: bnPolicy,
  ur: urPolicy,
};
