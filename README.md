# حلالك Halalk

A free halal checker for daily life in Japan: barcodes, Japanese ingredient labels, restaurant menus, a halal map, prayer times and an awareness guide. Arabic, English, Indonesian, Urdu, Bengali, Turkish and Japanese.

<div dir="rtl">

تطبيق مجاني يساعد المسلمين في اليابان على فحص الباركود وملصقات المكونات وقوائم المطاعم، مع خريطة للأماكن الحلال ومواقيت الصلاة ودليل توعية. النتائج إرشادية وليست فتوى.

</div>

> **Results are guidance, not a fatwa.** Always check with an authority you trust.

## How verdicts work

- Ingredient rules live in [`src/data/rules.json`](src/data/rules.json), so anyone can read and question them.
- Only an admin can write shared product verdicts. This is enforced by [`firestore.rules`](firestore.rules), not only by the interface.
- AI scans run with the user's own free Gemini key, sent from their device straight to Google.

## Run it

Needs Node.js 22 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Ingredient checks, guides, phrases and prayer times work right away.

Shared features (reports, suggestions, ratings) need your own Firebase project: replace the placeholder values in `firebase-applet-config.json`, turn on anonymous sign-in, and deploy `firestore.rules`.

## Tests

```bash
npm test             # unit tests
npm run lint         # type check
npm run test:rules   # database rules, needs Java 21
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Translation reviews and corrections with sources are very welcome.

## Data and credits

- Places and map: © OpenStreetMap contributors, ODbL.
- Products: Open Food Facts, ODbL.

## License

[Apache License 2.0](LICENSE). The name and logo are not included; see [NOTICE](NOTICE).
