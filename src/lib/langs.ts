// Every language in Telegram's TinyASR packs. Codes match the ones stored inside each model file.

export interface Language {
	code: string;
	/** English name, also what search matches. */
	name: string;
	/** What its speakers call it. */
	native: string;
	pack: string;
	font: FontKey;
	/** Set when this is another way of writing or speaking a language already in the list. */
	variantOf?: string;
}

type FontKey = keyof typeof FONTS;

// Captions use Anybody for Latin letters; other scripts load a matching variable font when first needed.
const FONTS = {
	latin: null,
	wide: { family: 'Roboto Flex Variable', load: () => import('@fontsource-variable/roboto-flex/standard.css') },
	deva: { family: 'Anek Devanagari Variable', load: () => import('@fontsource-variable/anek-devanagari/standard.css') },
	arab: { family: 'Noto Sans Arabic Variable', load: () => import('@fontsource-variable/noto-sans-arabic/standard.css') },
	hebr: { family: 'Noto Sans Hebrew Variable', load: () => import('@fontsource-variable/noto-sans-hebrew/standard.css') },
	beng: { family: 'Noto Sans Bengali Variable', load: () => import('@fontsource-variable/noto-sans-bengali/standard.css') },
	guru: { family: 'Noto Sans Gurmukhi Variable', load: () => import('@fontsource-variable/noto-sans-gurmukhi/standard.css') },
	gujr: { family: 'Noto Sans Gujarati Variable', load: () => import('@fontsource-variable/noto-sans-gujarati/standard.css') },
	orya: { family: 'Noto Sans Oriya Variable', load: () => import('@fontsource-variable/noto-sans-oriya/standard.css') },
	taml: { family: 'Noto Sans Tamil Variable', load: () => import('@fontsource-variable/noto-sans-tamil/standard.css') },
	telu: { family: 'Noto Sans Telugu Variable', load: () => import('@fontsource-variable/noto-sans-telugu/standard.css') },
	knda: { family: 'Noto Sans Kannada Variable', load: () => import('@fontsource-variable/noto-sans-kannada/standard.css') },
	mlym: { family: 'Noto Sans Malayalam Variable', load: () => import('@fontsource-variable/noto-sans-malayalam/standard.css') },
	sinh: { family: 'Noto Sans Sinhala Variable', load: () => import('@fontsource-variable/noto-sans-sinhala/standard.css') },
	thai: { family: 'Noto Sans Thai Variable', load: () => import('@fontsource-variable/noto-sans-thai/standard.css') },
	laoo: { family: 'Noto Sans Lao Variable', load: () => import('@fontsource-variable/noto-sans-lao/standard.css') },
	khmr: { family: 'Noto Sans Khmer Variable', load: () => import('@fontsource-variable/noto-sans-khmer/standard.css') },
	mymr: { family: 'Noto Sans Myanmar Variable', load: () => import('@fontsource-variable/noto-sans-myanmar') },
	geor: { family: 'Noto Sans Georgian Variable', load: () => import('@fontsource-variable/noto-sans-georgian/standard.css') },
	armn: { family: 'Noto Sans Armenian Variable', load: () => import('@fontsource-variable/noto-sans-armenian/standard.css') },
	ethi: { family: 'Noto Sans Ethiopic Variable', load: () => import('@fontsource-variable/noto-sans-ethiopic/standard.css') },
	hans: { family: 'Noto Sans SC Variable', load: () => import('@fontsource-variable/noto-sans-sc') },
	hant: { family: 'Noto Sans TC Variable', load: () => import('@fontsource-variable/noto-sans-tc') },
	hk: { family: 'Noto Sans HK Variable', load: () => import('@fontsource-variable/noto-sans-hk') },
	jpan: { family: 'Noto Sans JP Variable', load: () => import('@fontsource-variable/noto-sans-jp') },
	kore: { family: 'Noto Sans KR Variable', load: () => import('@fontsource-variable/noto-sans-kr') }
} as const;

type Row = [code: string, name: string, native: string, font?: FontKey, variantOf?: string];

const PACKS: Record<string, Row[]> = {
	'en-ru-uk': [
		['en', 'English', 'English'],
		['ru', 'Russian', 'Русский', 'wide'],
		['uk', 'Ukrainian', 'Українська', 'wide']
	],
	'hi-mr-ur': [
		['hi', 'Hindi', 'हिन्दी', 'deva'],
		['hi-Deva', 'Hindi, all in Devanagari', 'हिन्दी', 'deva', 'hi'],
		['mr', 'Marathi', 'मराठी', 'deva'],
		['mr-Deva', 'Marathi, all in Devanagari', 'मराठी', 'deva', 'mr'],
		['ur', 'Urdu', 'اردو', 'arab']
	],
	'en-es-it-pt': [
		['es', 'Spanish', 'Español'],
		['it', 'Italian', 'Italiano'],
		['pt', 'Portuguese', 'Português']
	],
	'fr-de': [
		['fr', 'French', 'Français'],
		['de', 'German', 'Deutsch']
	],
	ar: [
		['ar', 'Arabic', 'العربية', 'arab'],
		['ar-EG', 'Arabic, Egyptian', 'العربية', 'arab', 'ar'],
		['ar-Levantine', 'Arabic, Levantine', 'العربية', 'arab', 'ar'],
		['ar-Gulf', 'Arabic, Gulf', 'العربية', 'arab', 'ar'],
		['ar-IQ', 'Arabic, Iraqi', 'العربية', 'arab', 'ar'],
		['ar-MA', 'Arabic, Moroccan', 'العربية', 'arab', 'ar'],
		['ar-DZ', 'Arabic, Algerian', 'العربية', 'arab', 'ar'],
		['ar-TN', 'Arabic, Tunisian', 'العربية', 'arab', 'ar'],
		['ar-LY', 'Arabic, Libyan', 'العربية', 'arab', 'ar'],
		['ar-SD', 'Arabic, Sudanese', 'العربية', 'arab', 'ar'],
		['ar-YE', 'Arabic, Yemeni', 'العربية', 'arab', 'ar'],
		['ar-MR', 'Arabic, Mauritanian', 'العربية', 'arab', 'ar']
	],
	zh: [
		['zh-Hans', 'Chinese, Simplified', '简体中文', 'hans'],
		['zh-Hant', 'Chinese, Traditional', '繁體中文', 'hant', 'zh-Hans']
	],
	yue: [['yue', 'Cantonese', '廣東話', 'hk']],
	ja: [
		['ja', 'Japanese', '日本語', 'jpan'],
		['ja-Hira', 'Japanese, all in hiragana', 'ひらがな', 'jpan', 'ja'],
		['ja-Kana', 'Japanese, all in katakana', 'カタカナ', 'jpan', 'ja']
	],
	ko: [['ko', 'Korean', '한국어', 'kore']],
	vi: [['vi', 'Vietnamese', 'Tiếng Việt']],
	'id-ms': [
		['id', 'Indonesian', 'Bahasa Indonesia'],
		['ms', 'Malay', 'Bahasa Melayu']
	],
	'th-lo': [
		['th', 'Thai', 'ไทย', 'thai'],
		['lo', 'Lao', 'ລາວ', 'laoo']
	],
	'en-km': [['km', 'Khmer', 'ខ្មែរ', 'khmr']],
	my: [['my', 'Burmese', 'မြန်မာ', 'mymr']],
	bn: [['bn', 'Bengali', 'বাংলা', 'beng']],
	'gu-bn-pa-si-or-as': [
		['gu', 'Gujarati', 'ગુજરાતી', 'gujr'],
		['pa', 'Punjabi', 'ਪੰਜਾਬੀ', 'guru'],
		['si', 'Sinhala', 'සිංහල', 'sinh'],
		['or', 'Odia', 'ଓଡ଼ିଆ', 'orya'],
		['as', 'Assamese', 'অসমীয়া', 'beng']
	],
	'ta-te-kn-ml': [
		['ta', 'Tamil', 'தமிழ்', 'taml'],
		['te', 'Telugu', 'తెలుగు', 'telu'],
		['kn', 'Kannada', 'ಕನ್ನಡ', 'knda'],
		['ml', 'Malayalam', 'മലയാളം', 'mlym']
	],
	'tr-az': [
		['tr', 'Turkish', 'Türkçe'],
		['az', 'Azerbaijani', 'Azərbaycanca']
	],
	fa: [['fa', 'Persian', 'فارسی', 'arab']],
	he: [['he', 'Hebrew', 'עברית', 'hebr']],
	ku: [
		['ku-Kurmanji', 'Kurdish, Kurmanji', 'Kurmancî'],
		['ku-Sorani', 'Kurdish, Sorani', 'سۆرانی', 'arab', 'ku-Kurmanji']
	],
	'pl-cs-sk': [
		['pl', 'Polish', 'Polski'],
		['cs', 'Czech', 'Čeština'],
		['sk', 'Slovak', 'Slovenčina']
	],
	'bg-sr-hr-bs-sl-mk': [
		['bg', 'Bulgarian', 'Български', 'wide'],
		['sr', 'Serbian', 'Српски', 'wide'],
		['sr_latn', 'Serbian, Latin script', 'Srpski', 'latin', 'sr'],
		['hr', 'Croatian', 'Hrvatski'],
		['bs', 'Bosnian', 'Bosanski'],
		['sl', 'Slovenian', 'Slovenščina'],
		['mk', 'Macedonian', 'Македонски', 'wide']
	],
	be: [['be', 'Belarusian', 'Беларуская', 'wide']],
	'nl-sv-no-da-is-af': [
		['nl', 'Dutch', 'Nederlands'],
		['sv', 'Swedish', 'Svenska'],
		['no-Bokmål', 'Norwegian Bokmål', 'Norsk bokmål'],
		['no-Nynorsk', 'Norwegian Nynorsk', 'Norsk nynorsk', 'latin', 'no-Bokmål'],
		['da', 'Danish', 'Dansk'],
		['is', 'Icelandic', 'Íslenska'],
		['af', 'Afrikaans', 'Afrikaans']
	],
	'hu-fi-et': [
		['hu', 'Hungarian', 'Magyar'],
		['fi', 'Finnish', 'Suomi'],
		['et', 'Estonian', 'Eesti']
	],
	'ro-sq': [
		['ro', 'Romanian', 'Română'],
		['sq', 'Albanian', 'Shqip']
	],
	'lt-lv': [
		['lt', 'Lithuanian', 'Lietuvių'],
		['lv', 'Latvian', 'Latviešu']
	],
	el: [['el', 'Greek', 'Ελληνικά', 'wide']],
	'ka-hy': [
		['ka', 'Georgian', 'ქართული', 'geor'],
		['hy', 'Armenian', 'Հայերեն', 'armn']
	],
	uz: [
		['uz-Latn', 'Uzbek', 'Oʻzbekcha'],
		['uz-Latin-Russian', 'Uzbek with Russian words', 'Oʻzbekcha', 'wide', 'uz-Latn'],
		['uz-Cyrl', 'Uzbek, Cyrillic script', 'Ўзбекча', 'wide', 'uz-Latn']
	],
	'kk-ky': [
		['kk', 'Kazakh', 'Қазақша', 'wide'],
		['ky', 'Kyrgyz', 'Кыргызча', 'wide']
	],
	tg: [['tg', 'Tajik', 'Тоҷикӣ', 'wide']],
	tk: [['tk', 'Turkmen', 'Türkmençe']],
	'tt-ba': [
		['tt', 'Tatar', 'Татарча', 'wide'],
		['ba', 'Bashkir', 'Башҡортса', 'wide']
	],
	mn: [['mn', 'Mongolian', 'Монгол', 'wide']],
	am: [['am', 'Amharic', 'አማርኛ', 'ethi']]
};

export const LANGUAGES: Language[] = Object.entries(PACKS)
	.flatMap(([pack, rows]) =>
		rows.map(([code, name, native, font = 'latin', variantOf]) => ({ code, name, native, pack, font, variantOf }))
	)
	.sort((a, b) => a.name.localeCompare(b.name, 'en'));

const byCode = new Map(LANGUAGES.map((l) => [l.code, l]));

export const language = (code: string): Language => byCode.get(code) ?? byCode.get('en')!;

/** Distinct languages, leaving out alternative scripts and dialects. */
export const MAIN_LANGUAGES = LANGUAGES.filter((l) => !l.variantOf);

const RTL = new Set<FontKey>(['arab', 'hebr']);
export const isRtl = (code: string) => RTL.has(language(code).font);

/** Scripts whose marks reach far above or below the letters need more room between lines. */
const TALL = new Set<FontKey>(['deva', 'arab', 'beng', 'guru', 'gujr', 'orya', 'taml', 'telu', 'knda', 'mlym', 'sinh', 'thai', 'laoo', 'khmr', 'mymr']);
export const leadingFor = (code: string) => (TALL.has(language(code).font) ? 1.35 : 1);

const stack = (font: FontKey) => {
	const f = FONTS[font];
	return `'Anybody Variable'${f ? `, '${f.family}'` : ''}, system-ui, sans-serif`;
};
export const fontFor = (code: string) => stack(language(code).font);

/** Canvas text silently falls back until the exact glyphs are loaded, so this waits for them. */
export async function loadFonts(code: string, text: string) {
	const f = FONTS[language(code).font];
	await f?.load();
	const sample = text || language(code).native;
	await Promise.all([
		document.fonts.load(`800 40px 'Anybody Variable'`, sample),
		f && document.fonts.load(`800 40px '${f.family}'`, sample)
	]);
}

/** A valid BCP 47 tag for the lang attribute and Intl. */
export const tagFor = (code: string) =>
	({ 'no-Bokmål': 'nb', 'no-Nynorsk': 'nn', sr_latn: 'sr-Latn', 'ku-Kurmanji': 'kmr', 'ku-Sorani': 'ckb', 'uz-Latin-Russian': 'uz' })[code] ??
	code.replace(/-(Levantine|Gulf)$/, '');

/** The closest supported language to a browser preference such as "pt-BR". */
export function fromBrowser(tags: readonly string[]): string {
	for (const tag of tags) {
		const base = tag.toLowerCase().split('-')[0];
		if (byCode.has(base)) return base;
		if (base === 'zh') return /tw|hk|hant/i.test(tag) ? 'zh-Hant' : 'zh-Hans';
		if (base === 'nb' || base === 'no') return 'no-Bokmål';
		if (base === 'nn') return 'no-Nynorsk';
		if (base === 'uz') return 'uz-Latn';
	}
	return 'en';
}
