import type { Language } from '../types/studio';

export interface FetchedKnowledge {
  title: string;
  summaryText: string;
  extractText: string;
  sourceUrl?: string;
}

const WIKI_UA = 'RestartAI-EduStudio/1.0 (https://eliyasha.netlify.app; contact@eliyasha.netlify.app)';

const CONVERSATIONAL_ONLY_RE =
  /^(hi|hello|hey|ok|okay|thanks|thank\s*you|bye|lol|lmao|bro|bhai|good\s*morning|good\s*night|who\s*are\s*you|what\s*is\s*your\s*name|how\s*are\s*you|ami\s*ki\s*korbo|tumi\s*ke|kemon\s*acho|kemon\s*aso|tui\s*kemon\s*achis|ki\s*khobor|valo\s*acho|amar\s*mon\s*valo\s*nai|ami\s*ghumabo|assalamu\s*alaikum|হাই|হ্যালো|কেমন\s*আছো|তুমি\s*কে|আমি\s*কী\s*করবো|আমি\s*কি\s*করবো|ধন্যবাদ|টাটা)[?!।.,\s]*$/i;

const BANGLISH_CHATTER_TOKENS = new Set([
  'amar', 'mon', 'valo', 'bhalo', 'kharap', 'nai', 'tui', 'tor', 'tomar', 'tumi',
  'achis', 'acho', 'aso', 'khobor', 'ghum', 'ghumabo', 'bhat', 'khabo', 'jabo', 'asbo',
  'pora', 'shuna', 'korish', 'korbi', 'korbo', 'dis', 'bhai', 'bro', 'dude', 'yaar',
  'lol', 'lmao', 'haha', 'wtf', 'omg', 'heda', 'hedar', 'bal', 'cdir', 'chudi', 'khanki',
  'magi', 'shala', 'bokachoda', 'bc', 'mc', 'fck', 'fuck', 'shit', 'keda', 'kda',
]);

function isChatterQuery(prompt: string): boolean {
  const clean = normalizeMatchText(prompt);
  if (!clean) return true;
  if (CONVERSATIONAL_ONLY_RE.test(prompt.trim())) return true;
  // Pure Latin input with >= 2 tokens where most tokens are casual Banglish/slang
  const hasBengali = /[\u0980-\u09FF]/.test(clean);
  if (!hasBengali) {
    const tokens = clean.split(' ').filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      const chatterCount = tokens.filter((t) => BANGLISH_CHATTER_TOKENS.has(t)).length;
      if (chatterCount === tokens.length || (tokens.length >= 2 && chatterCount / tokens.length >= 0.4)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Normalizes Bengali combining nuqta forms (য়/ড়/ঢ়) to precomposed NFC forms (য়/ড়/ঢ়)
 * so Wikipedia titles and student queries always match consistently.
 */
export function normalizeBengaliUnicode(input: string): string {
  return input
    .replace(/\u09DF/g, '\u09AF\u09BC')
    .replace(/\u09DC/g, '\u09A1\u09BC')
    .replace(/\u09DD/g, '\u09A2\u09BC');
}

function normalizeMatchText(input: string): string {
  return normalizeBengaliUnicode(input)
    .toLowerCase()
    .replace(/[()[\]{},.:;?!।"'“”‘’/\\]/g, ' ')
    .replace(/[-_–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Maps common Bengali, Banglish, practical tech, and scientific queries directly to
 * canonical Wikipedia article titles.
 * IMPORTANT: More specific / compound topics MUST come BEFORE shorter generic terms
 * (e.g., "solar panel" before "electricity", "cell division" before "cell",
 * "remote desktop" before "phone" or "computer").
 */
const CANONICAL_TOPIC_MAP: { re: RegExp; bn: string; en: string }[] = [
  // Compound & practical tech / how-to topics (must precede generic phone/pc/electricity)
  {
    re: /(?:ফোন|মোবাইল|স্মার্টফোন)\s*(?:দিয়ে|দিয়ে|থেকে)\s*(?:পিসি|কম্পিউটার|ল্যাপটপ)\s*(?:কন্ট্রোল|নিয়ন্ত্রণ|নিয়ন্ত্রণ|চালান|চালানো|ব্যবহার)|(?:phone|mobile)\s*(?:diye|die|to|se)\s*(?:pc|computer|laptop)\s*(?:control|operate|access)|remote\s*desktop|রিমোট\s*ডেস্কটপ|teamviewer|anydesk/i,
    bn: 'রিমোট ডেস্কটপ সফটওয়্যার',
    en: 'Remote desktop software',
  },
  {
    re: /মোবাইল\s*চার্জার|ফোন\s*চার্জার|ব্যাটারি\s*চার্জার|(?:mobile|phone|battery)\s*charger|চার্জার/i,
    bn: 'ব্যাটারি চার্জার',
    en: 'Battery charger',
  },
  {
    re: /সোলার\s*প্যানেল|সৌর\s*প্যানেল|সৌর\s*কোষ|সোলার\s*সেল|solar\s*(?:panel|cell)|photovoltaic/i,
    bn: 'সৌর প্যানেল',
    en: 'Solar panel',
  },
  {
    re: /কোষ\s*বিভাজন|cell\s*division/i,
    bn: 'কোষ বিভাজন',
    en: 'Cell division',
  },
  {
    re: /পানি\s*চক্র|জল\s*চক্র|water\s*cycle|panichokro|বৃষ্টি|brishti|\brain\b/i,
    bn: 'জলচক্র',
    en: 'Water cycle',
  },
  {
    re: /রক্ত\s*সঞ্চালন|blood\s*circulation|circulatory\s*system/i,
    bn: 'সংবহনতন্ত্র',
    en: 'Circulatory system',
  },
  {
    re: /পরিপাক\s*তন্ত্র|হজম|digestive\s*system|digestion/i,
    bn: 'পরিপাকতন্ত্র',
    en: 'Digestive system',
  },
  {
    re: /শ্বসন\s*তন্ত্র|শ্বসন|respiratory\s*system|respiration/i,
    bn: 'শ্বসন',
    en: 'Cellular respiration',
  },
  {
    re: /স্নায়ু\s*তন্ত্র|স্নায়ুতন্ত্র|nervous\s*system/i,
    bn: 'স্নায়ুতন্ত্র',
    en: 'Nervous system',
  },
  {
    re: /ক্লাউড\s*কম্পিউটিং|cloud\s*computing/i,
    bn: 'ক্লাউড কম্পিউটিং',
    en: 'Cloud computing',
  },
  {
    re: /সাইবার\s*(?:নিরাপত্তা|সিকিউরিটি)|cyber\s*security/i,
    bn: 'তথ্য নিরাপত্তা',
    en: 'Computer security',
  },
  {
    re: /অপারেটিং\s*সিস্টেম|operating\s*system|\bos\b/i,
    bn: 'অপারেটিং সিস্টেম',
    en: 'Operating system',
  },
  {
    re: /মেশিন\s*লার্নিং|machine\s*learning/i,
    bn: 'মেশিন লার্নিং',
    en: 'Machine learning',
  },
  {
    re: /কৃত্রিম\s*বুদ্ধিমত্তা|artificial\s*intelligence|\bai\b/i,
    bn: 'কৃত্রিম বুদ্ধিমত্তা',
    en: 'Artificial intelligence',
  },
  {
    re: /বঙ্গবন্ধু[- ]?১|বঙ্গবন্ধু\s*স্যাটেলাইট|bangabandhu[- ]?1|bangladesh\s*satellite/i,
    bn: 'বঙ্গবন্ধু-১',
    en: 'Bangabandhu-1',
  },
  {
    re: /নিউটনের\s*(?:গতির|গতিসূত্র|গতি\s*সূত্র|সূত্র|প্রথম|দ্বিতীয়|দ্বিতীয়|তৃতীয়|তৃতীয়)|newton'?s?\s*(?:first|second|third|laws?)/i,
    bn: 'নিউটনের গতিসূত্র',
    en: "Newton's laws of motion",
  },
  {
    re: /ওহমের\s*সূত্র|\bohm'?s?\s*law\b|\bohm\b/i,
    bn: 'ওহমের সূত্র',
    en: "Ohm's law",
  },
  {
    re: /পিথাগোরাস|pythagor|pithagoras/i,
    bn: 'পিথাগোরাসের উপপাদ্য',
    en: 'Pythagorean theorem',
  },
  {
    re: /এয়ার\s*কন্ডিশনার|এসি\s*কীভাবে|air\s*conditioner|\bac\s+work/i,
    bn: 'শীতাতপ নিয়ন্ত্রণ',
    en: 'Air conditioning',
  },
  {
    re: /মাইক্রোওয়েভ|microwave/i,
    bn: 'মাইক্রোওয়েভ ওভেন',
    en: 'Microwave oven',
  },
  {
    re: /ফ্রিজ|রেফ্রিজারেটর|refrigerator|fridge/i,
    bn: 'রেফ্রিজারেটর',
    en: 'Refrigerator',
  },
  {
    re: /সৌরজগৎ|solar\s*system|sourojogot/i,
    bn: 'সৌরজগৎ',
    en: 'Solar System',
  },
  {
    re: /জলবায়ু\s*পরিবর্তন|climate\s*change|jolobayu/i,
    bn: 'জলবায়ু পরিবর্তন',
    en: 'Climate change',
  },
  {
    re: /গ্রিনহাউস|greenhouse|grinhaus/i,
    bn: 'গ্রিনহাউস প্রভাব',
    en: 'Greenhouse effect',
  },
  {
    re: /পর্যায়\s*সারণি|periodic\s*table|porjay\s*sharoni/i,
    bn: 'পর্যায় সারণি',
    en: 'Periodic table',
  },
  {
    re: /কার্বন\s*ডাই\s*অক্সাইড|\bco2\b|carbon\s*dioxide/i,
    bn: 'কার্বন ডাই অক্সাইড',
    en: 'Carbon dioxide',
  },
  {
    re: /ব্ল্যাক\s*হোল|কৃষ্ণগহ্বর|black\s*hole/i,
    bn: 'কৃষ্ণগহ্বর',
    en: 'Black hole',
  },
  {
    re: /ওয়াই[- ]?ফাই|ওয়াই[- ]?ফাই|\bwi[- ]?fi\b/i,
    bn: 'ওয়াই-ফাই',
    en: 'Wi-Fi',
  },
  {
    re: /ওয়েবসাইট|ওয়েবসাইট|\bwebsite\b|web\s*site/i,
    bn: 'ওয়েবসাইট',
    en: 'Website',
  },
  {
    re: /ব্লুটুথ|\bbluetooth\b/i,
    bn: 'ব্লুটুথ',
    en: 'Bluetooth',
  },
  {
    re: /জিপিএস|\bgps\b/i,
    bn: 'জিপিএস',
    en: 'Global Positioning System',
  },
  {
    re: /রাউটার|\brouter\b/i,
    bn: 'রাউটার',
    en: 'Router (computing)',
  },
  {
    re: /ইউএসবি|\busb\b/i,
    bn: 'ইউএসবি',
    en: 'USB',
  },
  {
    re: /পাইথন|\bpython\b/i,
    bn: 'পাইথন (প্রোগ্রামিং ভাষা)',
    en: 'Python (programming language)',
  },
  {
    re: /জাভাস্ক্রিপ্ট|\bjavascript\b|\bjs\b/i,
    bn: 'জাভাস্ক্রিপ্ট',
    en: 'JavaScript',
  },
  {
    re: /এইচটিএমএল|\bhtml\b/i,
    bn: 'এইচটিএমএল',
    en: 'HTML',
  },
  {
    re: /সিএসএস|\bcss\b/i,
    bn: 'সিএসএস',
    en: 'CSS',
  },
  {
    re: /ডেটাবেজ|ডাটাবেজ|ডেটাবেস|\bdatabase\b/i,
    bn: 'ডেটাবেজ',
    en: 'Database',
  },
  {
    re: /সার্ভার|\bserver\b/i,
    bn: 'সার্ভার',
    en: 'Server (computing)',
  },
  {
    re: /ড্রোন|\bdrone\b/i,
    bn: 'চালকবিহীন আকাশযান',
    en: 'Unmanned aerial vehicle',
  },
  {
    re: /উড়োজাহাজ|বিমান|\b(?:airplane|aeroplane|biman|plane)\b/i,
    bn: 'উড়োজাহাজ',
    en: 'Airplane',
  },
  {
    re: /এলইডি|\bled\b/i,
    bn: 'আলোক নিঃসারী ডায়োড',
    en: 'Light-emitting diode',
  },
  {
    re: /ক্যামেরা|\bcamera\b/i,
    bn: 'ক্যামেরা',
    en: 'Camera',
  },
  {
    re: /ব্যাটারি|\bbattery\b/i,
    bn: 'ব্যাটারি',
    en: 'Electric battery',
  },
  {
    re: /স্মার্টফোন|\bsmartphone\b/i,
    bn: 'স্মার্টফোন',
    en: 'Smartphone',
  },
  {
    re: /ল্যাপটপ|\blaptop\b/i,
    bn: 'ল্যাপটপ',
    en: 'Laptop',
  },
  {
    re: /ইঞ্জিন|\bengine\b/i,
    bn: 'ইঞ্জিন',
    en: 'Engine',
  },
  {
    re: /মাইটোকন্ড্রিয়া|মাইটোকন্ড্রিয়া|mitochondri/i,
    bn: 'মাইটোকন্ড্রিয়া',
    en: 'Mitochondrion',
  },
  // Core science & math topics
  { re: /\b(h2o|water|pani)\b|পানি(?!চক্র)/i, bn: 'পানি', en: 'Water' },
  { re: /\b(o2|oxygen)\b|অক্সিজেন/i, bn: 'অক্সিজেন', en: 'Oxygen' },
  { re: /\b(nacl|salt)\b|খাদ্য\s*লবণ/i, bn: 'সোডিয়াম ক্লোরাইড', en: 'Sodium chloride' },
  { re: /\b(rainbow|ramdhonu|rongdhonu)\b|রামধনু|রংধনু/i, bn: 'রংধনু', en: 'Rainbow' },
  { re: /\b(dna)\b|ডিএনএ/i, bn: 'ডিএনএ', en: 'DNA' },
  { re: /\b(rna)\b|আরএনএ/i, bn: 'আরএনএ', en: 'RNA' },
  { re: /\b(gravity|gravitation|ovikorsho|mohakorsho)\b|মহাকর্ষ|অভিকর্ষ/i, bn: 'মহাকর্ষ', en: 'Gravity' },
  { re: /\b(photosynthesis|saloksongshleshon)\b|সালোকসংশ্লেষণ/i, bn: 'সালোকসংশ্লেষণ', en: 'Photosynthesis' },
  { re: /\b(electricity|electric|biddut)\b|বিদ্যুৎ|তড়িৎ/i, bn: 'বিদ্যুৎ', en: 'Electricity' },
  { re: /\b(heart|hritpindo)\b|হৃৎপিণ্ড|হৃদপিণ্ড/i, bn: 'হৃৎপিণ্ড', en: 'Heart' },
  { re: /\b(brain|mostishko)\b|মস্তিষ্ক/i, bn: 'মস্তিষ্ক', en: 'Brain' },
  { re: /\b(atom|poromanu)\b|পরমাণু/i, bn: 'পরমাণু', en: 'Atom' },
  { re: /\b(rocket)\b|রকেট/i, bn: 'রকেট', en: 'Rocket' },
  { re: /\b(satellite)\b|স্যাটেলাইট|কৃত্রিম\s*উপগ্রহ/i, bn: 'কৃত্রিম উপগ্রহ', en: 'Satellite' },
  { re: /\b(computer)\b|কম্পিউটার/i, bn: 'কম্পিউটার', en: 'Computer' },
  { re: /\b(internet)\b|ইন্টারনেট/i, bn: 'ইন্টারনেট', en: 'Internet' },
  { re: /\b(earthquake|bhumikompo)\b|ভূমিকম্প/i, bn: 'ভূমিকম্প', en: 'Earthquake' },
  { re: /\b(volcano|agneyogiri)\b|আগ্নেয়গিরি/i, bn: 'আগ্নেয়গিরি', en: 'Volcano' },
  { re: /\b(cyclone|ghurnijhor)\b|ঘূর্ণিঝড়/i, bn: 'ঘূর্ণিঝড়', en: 'Cyclone' },
  { re: /\b(cell|kosh)\b|কোষ/i, bn: 'কোষ (জীববিজ্ঞান)', en: 'Cell (biology)' },
  { re: /\b(light|alo)\b|আলো(?!ক)/i, bn: 'আলো', en: 'Light' },
  { re: /\b(sound|shobdo)\b|শব্দ(?!তরঙ্গ)/i, bn: 'শব্দ', en: 'Sound' },
  { re: /\b(trigonometr|trikonomiti)\b|ত্রিকোণমিতি/i, bn: 'ত্রিকোণমিতি', en: 'Trigonometry' },
  { re: /\b(calculus|kolonbidya)\b|ক্যালকুলাস/i, bn: 'ক্যালকুলাস', en: 'Calculus' },
  { re: /\b(relativit|apekkhikota)\b|আপেক্ষিকতা/i, bn: 'আপেক্ষিকতা তত্ত্ব', en: 'Theory of relativity' },
  { re: /\b(quantum|koyantam)\b|কোয়ান্টাম/i, bn: 'কোয়ান্টাম বলবিজ্ঞান', en: 'Quantum mechanics' },
  { re: /\b(mitosis)\b|মাইটোসিস/i, bn: 'মাইটোসিস', en: 'Mitosis' },
  { re: /\b(meiosis)\b|মিয়োসিস/i, bn: 'মিয়োসিস', en: 'Meiosis' },
  { re: /\b(neuron|snayu)\b|নিউরন|স্নায়ু/i, bn: 'নিউরন', en: 'Neuron' },
  { re: /\b(kidney|brikko)\b|বৃক্ক|কিডনি/i, bn: 'বৃক্ক', en: 'Kidney' },
  { re: /\b(lung|fushfush)\b|ফুসফুস/i, bn: 'ফুসফুস', en: 'Lung' },
  { re: /\b(liver|jokrit)\b|যকৃৎ|লিভার/i, bn: 'যকৃৎ', en: 'Liver' },
  { re: /\b(vaccine|tika)\b|টিকা|ভ্যাকসিন/i, bn: 'টিকা', en: 'Vaccine' },
  { re: /\b(antibiotic)\b|অ্যান্টিবায়োটিক/i, bn: 'অ্যান্টিবায়োটিক', en: 'Antibiotic' },
  { re: /\b(eclipse|surjogrohon|chondrogrohon)\b|সূর্যগ্রহণ|চন্দ্রগ্রহণ|গ্রহণ/i, bn: 'সূর্যগ্রহণ', en: 'Solar eclipse' },
  { re: /\b(magnet|chumbok)\b|চুম্বক/i, bn: 'চুম্বক', en: 'Magnet' },
  { re: /\b(transformer)\b|ট্রান্সফরমার/i, bn: 'ট্রান্সফরমার', en: 'Transformer' },
  { re: /\b(capacitor)\b|ধারক|ক্যাপাসিটর/i, bn: 'ধারক', en: 'Capacitor' },
  { re: /\b(semiconductor|ordhoporibahi)\b|অর্ধপরিবাহী|সেমিকন্ডাক্টর/i, bn: 'অর্ধপরিবাহী', en: 'Semiconductor' },
  { re: /\b(diode)\b|ডায়োড/i, bn: 'ডায়োড', en: 'Diode' },
  { re: /\b(transistor)\b|ট্রানজিস্টর/i, bn: 'ট্রানজিস্টর', en: 'Transistor' },
  { re: /\b(osmosis|ovisrobon)\b|অভিস্রবণ/i, bn: 'অভিস্রবণ', en: 'Osmosis' },
  { re: /\b(diffusion|byapon)\b|ব্যাপন/i, bn: 'ব্যাপন', en: 'Diffusion' },
  { re: /\b(acid|aml)\b|অ্যাসিড|এসিড|অম্ল/i, bn: 'অম্ল', en: 'Acid' },
  { re: /\b(blockchain)\b|ব্লকচেইন/i, bn: 'ব্লকচেইন', en: 'Blockchain' },
  { re: /\b(sundarbans?|shundorbon)\b|সুন্দরবন/i, bn: 'সুন্দরবন', en: 'Sundarbans' },
  { re: /\b(refraction|protishoron)\b|প্রতিসরণ/i, bn: 'প্রতিসরণ', en: 'Refraction' },
  { re: /\b(reflection|protifolon)\b|প্রতিফলন/i, bn: 'প্রতিফলন', en: 'Reflection' },
];

const NOISE_WORDS = new Set([
  // English question & filler words
  'how', 'does', 'do', 'did', 'what', 'is', 'are', 'was', 'were', 'why', 'when', 'where', 'which', 'who',
  'explain', 'tell', 'me', 'about', 'work', 'works', 'working', 'simply', 'please', 'can', 'you', 'could',
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'with', 'from', 'by', 'and', 'or', 'make', 'create',
  'build', 'use', 'using', 'used', 'between', 'types', 'type', 'definition', 'define', 'example', 'examples',
  'proof', 'prove', 'structure', 'function', 'functions', 'difference', 'benefits', 'advantages', 'meaning',
  // Banglish filler words
  'kivabe', 'kibhabe', 'ki', 'keno', 'kemon', 'kore', 'hoy', 'hoye', 'hobe', 'korle', 'korbo', 'korte',
  'ami', 'tumi', 'amra', 'amar', 'tomar', 'bol', 'bolo', 'dao', 'koro', 'ekta', 'ektu', 'sohoje', 'somporke',
  'bujhao', 'bujhiye', 'kake', 'bole', 'kothay', 'kokhon', 'niye', 'bishoye', 'karon', 'subidha', 'parthokko',
  'byabohar', 'shonga', 'diye', 'die', 'banabo', 'banano', 'upay', 'prokar', 'koto', 'gothon', 'kaj', 'sutro',
  // Bengali filler/question/connector words (NFC normalized)
  'কীভাবে', 'কিভাবে', 'কী', 'কি', 'কেন', 'কোন', 'কোনটি', 'কেমন', 'কখন', 'কোথায়', 'কার',
  'হয়', 'হলে', 'হচ্ছে', 'হবে', 'করে', 'করি', 'করা', 'করব', 'করবো', 'করতে', 'করার',
  'চলে', 'উড়ে', 'কাজ', 'তৈরি', 'বানাবো', 'বানাই', 'বানানো', 'ব্যবহার', 'ব্যবহারের',
  'সম্পর্কে', 'নিয়ে', 'বিষয়ে', 'ব্যাখ্যা', 'বোঝাও', 'বুঝিয়ে', 'বলো', 'বলুন', 'বল', 'আমাকে', 'লিখে',
  'করো', 'একটু', 'সহজে', 'সহজ', 'সহজভাবে', 'দাও', 'জানতে', 'জানি', 'চাই', 'শেখাও', 'শিখব', 'শিখবো', 'পড়ব', 'পড়বো',
  'আমি', 'তুমি', 'আমরা', 'আমার', 'তোমার', 'দেখতে',
  'কাকে', 'বলে', 'কারণ', 'কারণে', 'সুবিধা', 'অসুবিধা', 'উপকারিতা', 'উদাহরণ', 'পার্থক্য',
  'প্রকার', 'প্রকারভেদ', 'সংজ্ঞা', 'নিয়ম', 'প্রমাণ', 'গঠন', 'কার্যপ্রণালী', 'উপায়', 'কত',
  'দিয়ে', 'থেকে', 'জন্য', 'সাথে', 'মধ্যে', 'উপর', 'দ্বারা', 'এবং', 'অথবা', 'কিন্তু', 'তবে',
  'এর', 'ও', 'এ',
]);

// Cache fetched results in memory to avoid repeating API calls & hitting Wikipedia 429s
const knowledgeCache = new Map<string, { value: FetchedKnowledge | null; expiresAt: number }>();
const CACHE_HIT_TTL_MS = 30 * 60 * 1000;
const CACHE_MISS_TTL_MS = 60 * 1000;
const CACHE_MAX_ENTRIES = 180;

function readCache(key: string): { found: boolean; value: FetchedKnowledge | null } {
  const entry = knowledgeCache.get(key);
  if (!entry) return { found: false, value: null };
  if (Date.now() > entry.expiresAt) {
    knowledgeCache.delete(key);
    return { found: false, value: null };
  }
  return { found: true, value: entry.value };
}

function writeCache(key: string, value: FetchedKnowledge | null): void {
  if (knowledgeCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = knowledgeCache.keys().next().value;
    if (oldest) knowledgeCache.delete(oldest);
  }
  knowledgeCache.set(key, {
    value,
    expiresAt: Date.now() + (value ? CACHE_HIT_TTL_MS : CACHE_MISS_TTL_MS),
  });
}

export function stripQuestionNoise(prompt: string): string {
  const tokens = normalizeBengaliUnicode(prompt)
    .toLowerCase()
    .replace(/[?!।.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length >= 2 && !NOISE_WORDS.has(w));
  return tokens.join(' ').trim();
}

export function isConversationalPrompt(prompt: string): boolean {
  return isChatterQuery(prompt);
}

/**
 * Verifies that a Wikipedia search result genuinely matches the student's question.
 * Prevents returning random articles (e.g., unrelated actors or mosques) when a query
 * is vague, misspelled, or Banglish.
 */
export function isRelevantWikiHit(query: string, hitTitle: string, summaryText = ''): boolean {
  const qCore = stripQuestionNoise(query);
  if (!qCore) return false;
  const titleNorm = normalizeMatchText(hitTitle);
  const qNorm = normalizeMatchText(qCore);

  // Exact or direct containment match on the title
  if (titleNorm === qNorm || titleNorm.includes(qNorm) || qNorm.includes(titleNorm)) {
    return true;
  }

  const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
  const titleTokens = titleNorm.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0 || titleTokens.length === 0) return false;

  let titleMatches = 0;
  for (const qt of qTokens) {
    if (titleTokens.some((tt) => tt === qt || (qt.length >= 4 && (tt.startsWith(qt) || qt.startsWith(tt))))) {
      titleMatches++;
    }
  }

  // Require at least 60% of the student's core query words to appear in the article title
  if (titleMatches / qTokens.length >= 0.6) {
    return true;
  }

  // Strict fallback: if query has a single long exact word (>=4 chars) present in the first sentence
  const firstSentence = normalizeBengaliUnicode(summaryText).slice(0, 140).toLowerCase();
  if (qTokens.length === 1 && qTokens[0].length >= 4 && firstSentence.includes(qTokens[0])) {
    return true;
  }

  return false;
}

export interface WikiSearchCandidate {
  title: string;
  snippet?: string;
}

/**
 * Ranks Wikipedia search candidates so exact topic titles (like "Wi-Fi") beat
 * overly specific sub-brand articles (like "Nest Wifi").
 */
export function rankWikiCandidates(query: string, candidates: WikiSearchCandidate[]): WikiSearchCandidate[] {
  const qNorm = normalizeMatchText(stripQuestionNoise(query) || query);
  const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
  const qCompact = qNorm.replace(/\s+/g, '');

  const scored = candidates
    .filter((c) => Boolean(c.title?.trim()))
    .map((c, idx) => {
      const titleNorm = normalizeMatchText(c.title);
      const titleCompact = titleNorm.replace(/\s+/g, '');
      const snippetNorm = normalizeMatchText(stripHtmlTags(c.snippet || ''));
      const titleTokens = titleNorm.split(' ').filter((t) => t.length >= 2);

      let score = 0;
      if (titleNorm === qNorm || (qCompact.length >= 2 && titleCompact === qCompact)) {
        score += 100;
      } else if (titleNorm.startsWith(qNorm) && titleNorm.length <= qNorm.length + 12) {
        score += 45;
      } else if (qNorm.includes(titleNorm) && titleNorm.length >= 3) {
        score += 35;
      }

      for (const qt of qTokens) {
        if (titleTokens.some((tt) => tt === qt || (qt.length >= 4 && (tt.startsWith(qt) || qt.startsWith(tt))))) {
          score += 16;
        } else if (snippetNorm.includes(qt)) {
          score += 4;
        }
      }

      // Slightly prefer shorter canonical titles over niche multi-word product names
      score -= Math.max(0, titleTokens.length - qTokens.length) * 3;
      // Preserve Wikipedia's relevance ordering on ties
      score -= idx * 0.5;
      return { cand: c, score };
    });

  return scored.sort((a, b) => b.score - a.score).map((s) => s.cand);
}

/**
 * Generates progressive fallback queries from a multi-word student question:
 * full core -> 2-word sub-phrases -> strongest single content keyword (>= 4 chars).
 */
export function buildProgressiveQueries(core: string): string[] {
  const clean = normalizeBengaliUnicode(core).trim();
  if (!clean) return [];
  const out: string[] = [clean];
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length >= 3) {
    out.push(tokens.slice(0, 2).join(' '));
    out.push(tokens.slice(-2).join(' '));
  }
  if (tokens.length >= 2) {
    const sorted = [...tokens].filter((t) => t.length >= 4).sort((a, b) => b.length - a.length);
    if (sorted[0]) out.push(sorted[0]);
  }
  return Array.from(new Set(out));
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': WIKI_UA,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Single-call MediaWiki lookup returning title, 9-sentence intro extract, and canonical URL.
 * Cuts Wikipedia API calls in half vs REST summary + extracts.
 */
async function fetchExactWikiPage(
  wikiLang: 'bn' | 'en',
  exactTitle: string
): Promise<FetchedKnowledge | null> {
  const cacheKey = `wiki:${wikiLang}:${normalizeMatchText(exactTitle)}`;
  const cached = readCache(cacheKey);
  if (cached.found) return cached.value;

  const url =
    `https://${wikiLang}.wikipedia.org/w/api.php?action=query` +
    `&prop=extracts|info|pageprops&inprop=url&ppprop=disambiguation` +
    `&exintro=1&explaintext=1&exsentences=9&redirects=1` +
    `&titles=${encodeURIComponent(exactTitle)}&format=json&utf8=1`;

  const data = await fetchJsonWithTimeout<{
    query?: {
      pages?: Record<
        string,
        {
          missing?: string;
          title?: string;
          extract?: string;
          fullurl?: string;
          pageprops?: { disambiguation?: string };
        }
      >;
    };
  }>(url, 4500);

  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const page = pages[0];
  if (!page || page.missing !== undefined || page.pageprops?.disambiguation !== undefined) {
    writeCache(cacheKey, null);
    return null;
  }

  const extractText = page.extract?.trim() || '';
  if (!extractText || extractText.length < 30) {
    writeCache(cacheKey, null);
    return null;
  }

  const firstSentence = extractText.split(/(?<=[।!?]|\.(?=\s|$))\s+/).slice(0, 3).join(' ').trim();
  const result: FetchedKnowledge = {
    title: page.title?.trim() || exactTitle,
    summaryText: firstSentence || extractText,
    extractText,
    sourceUrl: page.fullurl,
  };
  writeCache(cacheKey, result);
  return result;
}

async function lookupWikipediaVerified(
  wikiLang: 'bn' | 'en',
  query: string
): Promise<FetchedKnowledge | null> {
  const searchUrl =
    `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search` +
    `&srsearch=${encodeURIComponent(query)}&srprop=snippet&format=json&srlimit=5&utf8=1`;
  const searchData = await fetchJsonWithTimeout<{
    query?: { search?: { title?: string; snippet?: string }[] };
  }>(searchUrl, 4500);

  const rawCandidates = (searchData?.query?.search ?? [])
    .filter((c) => Boolean(c?.title?.trim()))
    .map((c) => ({ title: c.title!.trim(), snippet: c.snippet || '' }));

  const ranked = rankWikiCandidates(query, rawCandidates);
  for (const cand of ranked) {
    const cleanSnippet = stripHtmlTags(cand.snippet || '');
    if (!isRelevantWikiHit(query, cand.title, cleanSnippet)) continue;

    const page = await fetchExactWikiPage(wikiLang, cand.title);
    if (page && isRelevantWikiHit(query, page.title, page.summaryText)) {
      return page;
    }
  }
  return null;
}

/**
 * Second free zero-key fallback: DuckDuckGo Instant Answer API.
 * Useful when Wikipedia rate-limits or lacks an entry for a practical tech term.
 */
async function lookupDuckDuckGoInstant(query: string): Promise<FetchedKnowledge | null> {
  const cacheKey = `ddg:${normalizeMatchText(query)}`;
  const cached = readCache(cacheKey);
  if (cached.found) return cached.value;

  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const data = await fetchJsonWithTimeout<{
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
  }>(url, 4000);

  const abstractText = data?.AbstractText?.trim() || '';
  const heading = data?.Heading?.trim() || '';
  if (!abstractText || !heading || abstractText.length < 30) {
    writeCache(cacheKey, null);
    return null;
  }

  if (!isRelevantWikiHit(query, heading, abstractText)) {
    writeCache(cacheKey, null);
    return null;
  }

  const result: FetchedKnowledge = {
    title: heading,
    summaryText: abstractText,
    extractText: abstractText,
    sourceUrl: data?.AbstractURL || undefined,
  };
  writeCache(cacheKey, result);
  return result;
}

/**
 * Fetches verified, relevant encyclopedic knowledge for a student question with zero API keys.
 * Rejects conversational chatter and irrelevant search results so wrong topics are NEVER shown.
 */
export async function fetchLiveKnowledgeForPrompt(
  prompt: string,
  language: Language
): Promise<FetchedKnowledge | null> {
  const trimmed = normalizeBengaliUnicode(prompt.trim());
  if (!trimmed || isConversationalPrompt(trimmed)) return null;

  const topCacheKey = `prompt:${language}:${normalizeMatchText(trimmed)}`;
  const topCached = readCache(topCacheKey);
  if (topCached.found) return topCached.value;

  // 1. Check canonical topic map first (most-specific entries placed before generic ones)
  for (const entry of CANONICAL_TOPIC_MAP) {
    if (entry.re.test(trimmed)) {
      const targetTitle = language === 'bn' ? entry.bn : entry.en;
      const direct = await fetchExactWikiPage(language, targetTitle);
      if (direct) {
        writeCache(topCacheKey, direct);
        return direct;
      }
      if (language === 'bn') {
        const directEn = await fetchExactWikiPage('en', entry.en);
        if (directEn) {
          writeCache(topCacheKey, directEn);
          return directEn;
        }
      }
      const ddgCanonical = await lookupDuckDuckGoInstant(entry.en);
      if (ddgCanonical) {
        writeCache(topCacheKey, ddgCanonical);
        return ddgCanonical;
      }
      break;
    }
  }

  // 2. Strict verified Wikipedia search against the FULL cleaned core query
  // (NEVER chop multi-word queries down to single words — prevents random hits like "Ville Valo" or "Biman Bose"!)
  const core = stripQuestionNoise(trimmed);
  if (!core || core.length < 2) {
    writeCache(topCacheKey, null);
    return null;
  }

  const primary = await lookupWikipediaVerified(language, core);
  if (primary && isRelevantWikiHit(core, primary.title, primary.summaryText)) {
    writeCache(topCacheKey, primary);
    return primary;
  }

  if (language === 'bn') {
    const enFallback = await lookupWikipediaVerified('en', core);
    if (enFallback && isRelevantWikiHit(core, enFallback.title, enFallback.summaryText)) {
      writeCache(topCacheKey, enFallback);
      return enFallback;
    }
  }

  // 3. DuckDuckGo Instant Answer fallback (free, zero-key, strictly validated against full core)
  const ddg = await lookupDuckDuckGoInstant(core);
  if (ddg && isRelevantWikiHit(core, ddg.title, ddg.summaryText)) {
    writeCache(topCacheKey, ddg);
    return ddg;
  }

  writeCache(topCacheKey, null);
  return null;
}

/**
 * Optional free-tier OpenAI-compatible chat call (supports Groq / OpenRouter server-side secrets).
 */
export async function callOpenAiCompatJson(opts: {
  url: string;
  apiKey?: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
  extraHeaders?: Record<string, string>;
}): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(opts.extraHeaders || {}),
    };
    if (opts.apiKey && opts.apiKey.trim()) {
      headers.Authorization = `Bearer ${opts.apiKey.trim()}`;
    }
    const resp = await fetch(opts.url, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model: opts.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.userPrompt },
        ],
      }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data?.choices?.[0]?.message?.content?.trim();
    return content || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
