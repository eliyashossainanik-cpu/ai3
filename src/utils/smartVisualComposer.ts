import type { LiveSketchLesson, SketchPrimitive, SketchStep } from '../types/liveSketch';
import type { Language } from '../types/studio';
import type { VideoScene, VideoSceneObject, VideoFlowPath } from '../types/videoLesson';

export type TopicDomain =
  | 'space'
  | 'electricity'
  | 'biology'
  | 'chemistry'
  | 'optics_wave'
  | 'earth_weather'
  | 'tech_ai'
  | 'physics_motion'
  | 'general';

export type VisualProfile =
  | 'black_hole'
  | 'satellite_orbit'
  | 'solar_system'
  | 'rocket_propulsion'
  | 'space_general'
  | 'optics_prism'
  | 'wave_sound'
  | 'cell_biology'
  | 'dna_genetics'
  | 'organ_biology'
  | 'plant_photosynthesis'
  | 'solar_panel_tech'
  | 'battery_circuit'
  | 'remote_desktop'
  | 'wireless_network'
  | 'geometry_pythagoras'
  | 'chemistry_atom'
  | 'physics_motion'
  | 'earth_weather'
  | 'general';

const BN_TERM_START = '(?:^|[\\s,.;:!?()।"\'“”‘’/\\-])';
const BN_TERM_END = '(?:ের|র|টি|টা|গুলো|সমূহ)?(?:$|[\\s,.;:!?()।"\'“”‘’/\\-])';

function termRe(terms: string[]): RegExp {
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\ /g, '\\s+'));
  return new RegExp(`${BN_TERM_START}(?:${escaped.join('|')})${BN_TERM_END}`, 'i');
}

const DOMAIN_RULES: { domain: TopicDomain; re: RegExp }[] = [
  {
    domain: 'space',
    re: termRe([
      'ব্ল্যাক হোল', 'কৃষ্ণগহ্বর', 'মহাকাশ', 'গ্রহ', 'নক্ষত্র', 'সূর্য', 'চাঁদ', 'সৌরজগৎ',
      'গ্যালাক্সি', 'ছায়াপথ', 'ছায়াপথ', 'স্যাটেলাইট', 'কৃত্রিম উপগ্রহ', 'রকেট', 'কক্ষপথ',
      'মহাকর্ষ', 'অভিকর্ষ', 'black hole', 'space', 'planet', 'star', 'sun', 'moon', 'solar',
      'solar system', 'galaxy', 'satellite', 'rocket', 'orbit', 'gravity', 'gravitation',
      'nebula', 'supernova', 'comet', 'asteroid', 'astronomy',
    ]),
  },
  {
    domain: 'optics_wave',
    re: termRe([
      'রামধনু', 'রংধনু', 'আলো', 'আলোক', 'প্রতিফলন', 'প্রতিসরণ', 'বিচ্ছুরণ', 'তরঙ্গ', 'শব্দ',
      'প্রিজম', 'লেন্স', 'ফ্রিকোয়েন্সি', 'ফ্রিকোয়েন্সি', 'লেজার', 'দর্পণ', 'rainbow', 'light',
      'optics', 'reflection', 'refraction', 'dispersion', 'prism', 'lens', 'wave', 'sound',
      'laser', 'spectrum', 'mirror', 'frequency', 'photon',
    ]),
  },
  {
    domain: 'electricity',
    re: termRe([
      'বিদ্যুৎ', 'তড়িৎ', 'তড়িৎ', 'কারেন্ট', 'ভোল্টেজ', 'ব্যাটারি', 'সার্কিট', 'বর্তনী',
      'ওহম', 'ওহমের সূত্র', 'চুম্বক', 'ডায়নামো', 'ডায়নামো', 'জেনারেটর', 'ট্রান্সফরমার', 'চার্জার',
      'electricity', 'electric', 'current', 'voltage', 'battery', 'charger', 'circuit', 'ohm', 'magnet',
      'generator', 'dynamo', 'motor', 'charge', 'capacitor', 'resistance', 'solar panel', 'সোলার প্যানেল', 'সৌর প্যানেল',
    ]),
  },
  {
    domain: 'biology',
    re: termRe([
      'কোষ', 'কোষ বিভাজন', 'মাইটোকন্ড্রিয়া', 'মাইটোকন্ড্রিয়া', 'হৃৎপিণ্ড', 'হৃদপিণ্ড', 'রক্ত', 'রক্ত সঞ্চালন',
      'মস্তিষ্ক', 'ডিএনএ', 'আরএনএ', 'জিন', 'সালোকসংশ্লেষণ', 'উদ্ভিদ', 'প্রাণী', 'ফুসফুস', 'শ্বসন',
      'ব্যাকটেরিয়া', 'ব্যাকটেরিয়া', 'ভাইরাস', 'এনজাইম', 'প্রোটিন', 'জীববিজ্ঞান', 'মাইটোসিস', 'মিয়োসিস',
      'মিয়োসিস', 'বৃক্ক', 'কিডনি', 'যকৃৎ', 'cell', 'mitochondria', 'mitochondrion', 'heart', 'blood',
      'brain', 'dna', 'rna', 'gene', 'photosynthesis', 'plant', 'lung', 'respiration', 'bacteria', 'virus',
      'enzyme', 'organ', 'protein', 'evolution', 'immune', 'biology', 'mitosis', 'meiosis',
    ]),
  },
  {
    domain: 'chemistry',
    re: termRe([
      'পরমাণু', 'অণু', 'রাসায়নিক', 'রাসায়নিক', 'রসায়ন', 'রসায়ন', 'এসিড', 'অ্যাসিড', 'ক্ষার',
      'লবণ', 'বিক্রিয়া', 'বিক্রিয়া', 'মৌল', 'যৌগ', 'পানি', 'অক্সিজেন', 'হাইড্রোজেন', 'কার্বন',
      'ইলেকট্রন', 'প্রোটন', 'নিউট্রন', 'পর্যায় সারণি', 'পর্যায় সারণি', 'h2o', 'co2', 'o2', 'nacl',
      'atom', 'molecule', 'chemistry', 'chemical', 'acid', 'base', 'salt', 'reaction', 'element',
      'compound', 'water', 'oxygen', 'hydrogen', 'carbon', 'electron', 'proton', 'neutron',
      'periodic table',
    ]),
  },
  {
    domain: 'earth_weather',
    re: termRe([
      'বৃষ্টি', 'পানিচক্র', 'জলচক্র', 'মেঘ', 'বায়ুমণ্ডল', 'বায়ুমণ্ডল', 'আবহাওয়া', 'আবহাওয়া',
      'জলবায়ু', 'জলবায়ু', 'ভূমিকম্প', 'আগ্নেয়গিরি', 'আগ্নেয়গিরি', 'সমুদ্র', 'নদী', 'ঘূর্ণিঝড়',
      'ঘূর্ণিঝড়', 'বন্যা', 'rain', 'water cycle', 'cloud', 'weather', 'climate', 'earthquake',
      'volcano', 'ocean', 'river', 'wind', 'cyclone', 'hurricane', 'atmosphere', 'soil', 'glacier',
    ]),
  },
  {
    domain: 'tech_ai',
    re: termRe([
      'কম্পিউটার', 'ইন্টারনেট', 'এআই', 'কৃত্রিম বুদ্ধিমত্তা', 'স্মার্টফোন', 'প্রোগ্রামিং',
      'সফটওয়্যার', 'সফটওয়্যার', 'অ্যালগরিদম', 'নেটওয়ার্ক', 'নেটওয়ার্ক', 'ডেটা', 'রোবট',
      'মাইক্রোচিপ', 'ওয়াই-ফাই', 'ওয়াই-ফাই', 'ব্লুটুথ', 'ওয়েবসাইট', 'ওয়েবসাইট', 'রিমোট ডেস্কটপ',
      'পিসি', 'ফোন', 'জিপিএস', 'রাউটার', 'সার্ভার', 'ড্রোন', 'computer', 'internet', 'artificial intelligence',
      'ai', 'software', 'algorithm', 'network', 'data', 'robot', 'code', 'programming', 'cpu', 'chip',
      'blockchain', 'wifi', 'wi-fi', 'bluetooth', 'website', 'remote desktop', 'smartphone', 'laptop', 'router', 'gps',
    ]),
  },
  {
    domain: 'physics_motion',
    re: termRe([
      'নিউটন', 'নিউটনের', 'গতিসূত্র', 'বলবিদ্যা', 'গতি', 'বেগ', 'ত্বরণ', 'শক্তি', 'ক্ষমতা',
      'ভরবেগ', 'চাপ', 'তাপ', 'তাপগতিবিদ্যা', 'ঘর্ষণ', 'newton', 'force', 'motion', 'velocity',
      'speed', 'acceleration', 'energy', 'momentum', 'pressure', 'heat', 'thermodynamics',
      'friction', 'pendulum', 'lever', 'mechanics', 'physics',
    ]),
  },
];

export function detectTopicDomain(query: string): TopicDomain {
  const clean = query.trim();
  if (!clean) return 'general';
  for (const rule of DOMAIN_RULES) {
    if (rule.re.test(clean)) return rule.domain;
  }
  return 'general';
}

/**
 * Picks a specific, scientifically accurate 2D+3D visual profile so a Black Hole
 * never renders a Satellite, DNA/Heart never renders a Leaf, and Newton's law never renders a Rocket.
 */
export function detectVisualProfile(query: string, domain?: TopicDomain): VisualProfile {
  const q = query.trim().toLowerCase();
  // Specific topics FIRST
  if (/ব্ল্যাক\s*হোল|কৃষ্ণগহ্বর|black\s*hole|event\s*horizon/i.test(q)) return 'black_hole';
  if (/সোলার\s*প্যানেল|সৌর\s*প্যানেল|সৌর\s*কোষ|solar\s*(?:panel|cell)|photovoltaic/i.test(q)) return 'solar_panel_tech';
  if (/পিথাগোরাস|pythagor|ত্রিকোণমিতি|trigonometr/i.test(q)) return 'geometry_pythagoras';
  if (/(?:ফোন|মোবাইল|স্মার্টফোন)\s*(?:দিয়ে|দিয়ে|থেকে)\s*(?:পিসি|কম্পিউটার|ল্যাপটপ)|remote\s*desktop|রিমোট\s*ডেস্কটপ|teamviewer|anydesk/i.test(q)) {
    return 'remote_desktop';
  }
  if (/ওয়াই[- ]?ফাই|ওয়াই[- ]?ফাই|wi[- ]?fi|ব্লুটুথ|bluetooth|রাউটার|router|জিপিএস|gps|ইন্টারনেট|internet|ওয়েবসাইট|ওয়েবসাইট|website|সার্ভার|server/i.test(q)) {
    return 'wireless_network';
  }
  if (/স্যাটেলাইট|কৃত্রিম\s*উপগ্রহ|satellite|বঙ্গবন্ধু[- ]?১|bangabandhu/i.test(q)) return 'satellite_orbit';
  if (/রকেট|rocket/i.test(q)) return 'rocket_propulsion';
  if (/সৌরজগৎ|solar\s*system|গ্রহ|planet|নক্ষত্র|star|গ্যালাক্সি|galaxy|সূর্যগ্রহণ|eclipse/i.test(q)) return 'solar_system';
  if (/ডিএনএ|dna|আরএনএ|rna|জিন|gene|ক্রোমোজোম|chromosome/i.test(q)) return 'dna_genetics';
  if (/সালোকসংশ্লেষণ|photosynthesis|পাতা|উদ্ভিদ|plant|leaf/i.test(q)) return 'plant_photosynthesis';
  if (/কোষ|মাইটোকন্ড্রিয়া|মাইটোকন্ড্রিয়া|মাইটোসিস|মিয়োসিস|মিয়োসিস|cell|mitochondri|mitosis|meiosis/i.test(q)) return 'cell_biology';
  if (/হৃৎপিণ্ড|হৃদপিণ্ড|heart|মস্তিষ্ক|brain|ফুসফুস|lung|বৃক্ক|কিডনি|kidney|যকৃৎ|liver|রক্ত|blood/i.test(q)) return 'organ_biology';
  if (/রামধনু|রংধনু|rainbow|প্রিজম|prism|প্রতিসরণ|refraction|প্রতিফলন|reflection|আলো|light|লেন্স|lens|optics/i.test(q)) return 'optics_prism';
  if (/শব্দ|sound|তরঙ্গ|wave|ফ্রিকোয়েন্সি|ফ্রিকোয়েন্সি|frequency/i.test(q)) return 'wave_sound';
  if (/চার্জার|charger|ব্যাটারি|battery|বিদ্যুৎ|electric|ওহম|ohm|সার্কিট|circuit|ট্রান্সফরমার|transformer|রূপান্তরক/i.test(q)) {
    return 'battery_circuit';
  }

  const d = domain || detectTopicDomain(query);
  if (d === 'space') return 'space_general';
  if (d === 'optics_wave') return 'optics_prism';
  if (d === 'electricity') return 'battery_circuit';
  if (d === 'biology') return 'cell_biology';
  if (d === 'chemistry') return 'chemistry_atom';
  if (d === 'earth_weather') return 'earth_weather';
  if (d === 'tech_ai') return 'wireless_network';
  if (d === 'physics_motion') return 'physics_motion';
  return 'general';
}

export function cleanKnowledgeText(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^()]{1,120}\)/g, (m) => (m.length > 48 ? '' : m))
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([।.!?,;:])/g, '$1')
    .trim();
}

export function splitFactsIntoSentences(raw: string, maxSentences = 8): string[] {
  const cleaned = cleanKnowledgeText(raw);
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[।!?]|\.(?=\s|$))\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  const out: string[] = [];
  for (const p of parts) {
    const trimmed = p.length > 220 ? `${p.slice(0, 217).trim()}...` : p;
    if (!out.includes(trimmed)) out.push(trimmed);
    if (out.length >= maxSentences) break;
  }
  return out;
}

function shortenLabel(text: string, maxChars = 18): string {
  const clean = text
    .replace(/[?!।.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'মূল বিষয়';
  if (clean.length <= maxChars) return clean;
  const words = clean.split(' ');
  let acc = '';
  for (const w of words) {
    if ((acc ? `${acc} ${w}` : w).length <= maxChars) {
      acc = acc ? `${acc} ${w}` : w;
    } else break;
  }
  return acc || clean.slice(0, maxChars);
}

interface DomainStyleMeta {
  tagBn: string;
  tagEn: string;
  backdropColor: string;
  primaryInk: string;
  secondaryInk: string;
  accentInk: string;
  flowColor: string;
  formula?: { expression: string; meaningBn: string; meaningEn: string };
}

const DOMAIN_META: Record<TopicDomain, DomainStyleMeta> = {
  space: {
    tagBn: 'মহাকাশ ও পদার্থবিজ্ঞান',
    tagEn: 'Space & Physics',
    backdropColor: '#090D16',
    primaryInk: '#312E81',
    secondaryInk: '#0284C7',
    accentInk: '#F59E0B',
    flowColor: '#38BDF8',
    formula: {
      expression: 'F = G · m₁m₂ / r²',
      meaningBn: 'মহাকর্ষ বলের সম্পর্ক',
      meaningEn: 'Universal gravitation law',
    },
  },
  optics_wave: {
    tagBn: 'আলো ও তরঙ্গ বিজ্ঞান',
    tagEn: 'Optics & Waves',
    backdropColor: '#0F172A',
    primaryInk: '#7C3AED',
    secondaryInk: '#0284C7',
    accentInk: '#F59E0B',
    flowColor: '#A78BFA',
    formula: {
      expression: 'v = f · λ',
      meaningBn: 'তরঙ্গের বেগ, কম্পাঙ্ক ও তরঙ্গদৈর্ঘ্য',
      meaningEn: 'Wave speed equation',
    },
  },
  electricity: {
    tagBn: 'তড়িৎ ও চুম্বকত্ব',
    tagEn: 'Electricity & Circuits',
    backdropColor: '#0F172A',
    primaryInk: '#1D4ED8',
    secondaryInk: '#B45309',
    accentInk: '#DC2626',
    flowColor: '#FACC15',
    formula: {
      expression: 'V = I · R',
      meaningBn: 'ওহমের সূত্র (বিভব, প্রবাহ ও রোধ)',
      meaningEn: "Ohm's Law",
    },
  },
  biology: {
    tagBn: 'জীববিজ্ঞান',
    tagEn: 'Biology',
    backdropColor: '#0D211B',
    primaryInk: '#15803D',
    secondaryInk: '#9D174D',
    accentInk: '#0284C7',
    flowColor: '#34D399',
  },
  chemistry: {
    tagBn: 'রসায়ন বিজ্ঞান',
    tagEn: 'Chemistry',
    backdropColor: '#090D16',
    primaryInk: '#7C3AED',
    secondaryInk: '#0284C7',
    accentInk: '#DC2626',
    flowColor: '#60A5FA',
  },
  earth_weather: {
    tagBn: 'পৃথিবী ও পরিবেশ',
    tagEn: 'Earth & Weather',
    backdropColor: '#EFF6FF',
    primaryInk: '#0284C7',
    secondaryInk: '#15803D',
    accentInk: '#B45309',
    flowColor: '#0EA5E9',
  },
  tech_ai: {
    tagBn: 'প্রযুক্তি ও কম্পিউটিং',
    tagEn: 'Technology & Computing',
    backdropColor: '#0F172A',
    primaryInk: '#1D4ED8',
    secondaryInk: '#7C3AED',
    accentInk: '#15803D',
    flowColor: '#38BDF8',
  },
  physics_motion: {
    tagBn: 'গতি ও বলবিদ্যা',
    tagEn: 'Motion & Mechanics',
    backdropColor: '#111827',
    primaryInk: '#DC2626',
    secondaryInk: '#1D4ED8',
    accentInk: '#B45309',
    flowColor: '#F97316',
    formula: {
      expression: 'F = m · a',
      meaningBn: 'বল, ভর ও ত্বরণের সম্পর্ক',
      meaningEn: "Newton's second law",
    },
  },
  general: {
    tagBn: 'জ্ঞান ও ধারণা',
    tagEn: 'Core Concept',
    backdropColor: '#EEF2F6',
    primaryInk: '#1D4ED8',
    secondaryInk: '#15803D',
    accentInk: '#B45309',
    flowColor: '#0284C7',
  },
};

function getProfileFormula(
  profile: VisualProfile,
  domainMeta: DomainStyleMeta
): { expression: string; meaningBn: string; meaningEn: string } | undefined {
  switch (profile) {
    case 'black_hole':
      return {
        expression: 'rₛ = 2GM / c²',
        meaningBn: 'শোয়ার্জশিল্ড ব্যাসার্ধ (ঘটনা দিগন্তের মাপ)',
        meaningEn: 'Schwarzschild radius (event horizon)',
      };
    case 'geometry_pythagoras':
      return {
        expression: 'a² + b² = c²',
        meaningBn: 'সমকোণী ত্রিভুজের বাহুগুলোর সম্পর্ক',
        meaningEn: 'Pythagorean theorem',
      };
    case 'satellite_orbit':
      return {
        expression: 'v = √(GM / r)',
        meaningBn: 'কক্ষপথে টিকে থাকার বেগ',
        meaningEn: 'Orbital velocity equation',
      };
    case 'solar_panel_tech':
      return {
        expression: 'P = V · I',
        meaningBn: 'সূর্যের আলো থেকে প্রাপ্ত তড়িৎ ক্ষমতা',
        meaningEn: 'Electrical power output',
      };
    case 'remote_desktop':
    case 'wireless_network':
      return undefined;
    default:
      return domainMeta.formula;
  }
}

interface ProfileLabels {
  leftBn: string;
  leftEn: string;
  rightBn: string;
  rightEn: string;
  flowLeftBn: string;
  flowLeftEn: string;
  flowRightBn: string;
  flowRightEn: string;
}

function getProfileLabels(profile: VisualProfile): ProfileLabels {
  switch (profile) {
    case 'black_hole':
      return {
        leftBn: 'ইভেন্ট হরাইজন',
        leftEn: 'Event Horizon',
        rightBn: 'অ্যাক্রিশন ডিস্ক',
        rightEn: 'Accretion Disk',
        flowLeftBn: 'গ্যাস ও আলো',
        flowLeftEn: 'Gas & Light',
        flowRightBn: 'ভিতরে আকর্ষণ',
        flowRightEn: 'Inward Pull',
      };
    case 'remote_desktop':
      return {
        leftBn: 'মোবাইল ফোন',
        leftEn: 'Smartphone',
        rightBn: 'পিসি / কম্পিউটার',
        rightEn: 'PC / Computer',
        flowLeftBn: 'কমান্ড প্রেরণ',
        flowLeftEn: 'Control Input',
        flowRightBn: 'স্ক্রিন স্ট্রিম',
        flowRightEn: 'Screen Feed',
      };
    case 'wireless_network':
      return {
        leftBn: 'রাউটার / সিগন্যাল',
        leftEn: 'Router / Signal',
        rightBn: 'সংযুক্ত ডিভাইস',
        rightEn: 'Client Device',
        flowLeftBn: 'ডেটা তরঙ্গ',
        flowLeftEn: 'Data Wave',
        flowRightBn: 'রিয়েল-টাইম সাড়া',
        flowRightEn: 'Response',
      };
    case 'solar_panel_tech':
      return {
        leftBn: 'সূর্যের আলো',
        leftEn: 'Sunlight',
        rightBn: 'ব্যাটারি / লোড',
        rightEn: 'Battery / Load',
        flowLeftBn: 'ফোটন শক্তি',
        flowLeftEn: 'Photon Energy',
        flowRightBn: 'ডিসি বিদ্যুৎ',
        flowRightEn: 'DC Power',
      };
    case 'geometry_pythagoras':
      return {
        leftBn: 'লম্ব (a)',
        leftEn: 'Perpendicular (a)',
        rightBn: 'অতিভুজ (c)',
        rightEn: 'Hypotenuse (c)',
        flowLeftBn: 'ভূমি (b)',
        flowLeftEn: 'Base (b)',
        flowRightBn: 'সমকোণ (90°)',
        flowRightEn: 'Right Angle (90°)',
      };
    case 'cell_biology':
      return {
        leftBn: 'কোষ পর্দা',
        leftEn: 'Membrane',
        rightBn: 'নিউক্লিয়াস',
        rightEn: 'Nucleus',
        flowLeftBn: 'পুষ্টি ও শক্তি',
        flowLeftEn: 'Nutrients',
        flowRightBn: 'বিভাজন / বৃদ্ধি',
        flowRightEn: 'Growth / Split',
      };
    case 'dna_genetics':
      return {
        leftBn: 'দ্বৈত সূত্রক',
        leftEn: 'Double Helix',
        rightBn: 'বেস জোড় (A-T, G-C)',
        rightEn: 'Base Pairs',
        flowLeftBn: 'জিন কোড',
        flowLeftEn: 'Genetic Code',
        flowRightBn: 'প্রোটিন গঠন',
        flowRightEn: 'Protein Build',
      };
    case 'organ_biology':
      return {
        leftBn: 'রক্ত / সিগন্যাল আগমন',
        leftEn: 'Inflow',
        rightBn: 'সরবরাহ / পাম্প',
        rightEn: 'Outflow',
        flowLeftBn: 'অক্সিজেন / উদ্দীপনা',
        flowLeftEn: 'Oxygen / Signal',
        flowRightBn: 'সারা দেহে কাজ',
        flowRightEn: 'Body Function',
      };
    case 'plant_photosynthesis':
      return {
        leftBn: 'সূর্যের আলো ও CO₂',
        leftEn: 'Light & CO₂',
        rightBn: 'অক্সিজেন (O₂)',
        rightEn: 'Oxygen (O₂)',
        flowLeftBn: 'পানি শোষণ',
        flowLeftEn: 'Water In',
        flowRightBn: 'খাদ্য (গ্লুকোজ)',
        flowRightEn: 'Glucose Out',
      };
    case 'optics_prism':
      return {
        leftBn: 'আপতিত আলো',
        leftEn: 'Incident Ray',
        rightBn: 'বিচ্ছুরিত বর্ণ',
        rightEn: 'Spectrum',
        flowLeftBn: 'প্রতিসরণ কোণ',
        flowLeftEn: 'Refraction',
        flowRightBn: '৭টি রঙ',
        flowRightEn: '7 Colors',
      };
    case 'wave_sound':
      return {
        leftBn: 'কম্পন উৎস',
        leftEn: 'Vibration',
        rightBn: 'শ্রবণ / তরঙ্গ',
        rightEn: 'Wave Front',
        flowLeftBn: 'সংকোচন',
        flowLeftEn: 'Compression',
        flowRightBn: 'প্রসারণ',
        flowRightEn: 'Rarefaction',
      };
    case 'battery_circuit':
      return {
        leftBn: 'শক্তির উৎস',
        leftEn: 'Power Source',
        rightBn: 'ডিভাইস / লোড',
        rightEn: 'Load / Device',
        flowLeftBn: 'ভোল্টেজ (V)',
        flowLeftEn: 'Voltage (V)',
        flowRightBn: 'কারেন্ট (I)',
        flowRightEn: 'Current (I)',
      };
    case 'chemistry_atom':
      return {
        leftBn: 'নিউক্লিয়াস',
        leftEn: 'Nucleus',
        rightBn: 'ইলেকট্রন কক্ষপথ',
        rightEn: 'Electron Shell',
        flowLeftBn: 'প্রোটন (+)',
        flowLeftEn: 'Proton (+)',
        flowRightBn: 'ইলেকট্রন (−)',
        flowRightEn: 'Electron (−)',
      };
    case 'physics_motion':
      return {
        leftBn: 'প্রযুক্ত বল (F)',
        leftEn: 'Applied Force (F)',
        rightBn: 'ত্বরণ ও গতি (a)',
        rightEn: 'Acceleration (a)',
        flowLeftBn: 'ভর (m)',
        flowLeftEn: 'Mass (m)',
        flowRightBn: 'গতির পরিবর্তন',
        flowRightEn: 'Velocity Change',
      };
    case 'satellite_orbit':
      return {
        leftBn: 'মহাকর্ষ টান',
        leftEn: 'Gravity Pull',
        rightBn: 'কক্ষপথের বেগ',
        rightEn: 'Orbit Velocity',
        flowLeftBn: 'পৃথিবী কেন্দ্র',
        flowLeftEn: 'Earth Core',
        flowRightBn: 'সিগন্যাল লিংক',
        flowRightEn: 'Signal Link',
      };
    case 'solar_system':
      return {
        leftBn: 'কেন্দ্রীয় নক্ষত্র',
        leftEn: 'Central Star',
        rightBn: 'গ্রহের কক্ষপথ',
        rightEn: 'Planetary Orbit',
        flowLeftBn: 'আলো ও তাপ',
        flowLeftEn: 'Light & Heat',
        flowRightBn: 'আবর্তন গতি',
        flowRightEn: 'Orbital Motion',
      };
    default:
      return {
        leftBn: 'মূল উপাদান',
        leftEn: 'Core Part',
        rightBn: 'কার্যপদ্ধতি',
        rightEn: 'Mechanism',
        flowLeftBn: 'শুরু / শর্ত',
        flowLeftEn: 'Condition',
        flowRightBn: 'ফলাফল',
        flowRightEn: 'Outcome',
      };
  }
}

function buildProfile2DStrokes(
  profile: VisualProfile,
  stepIdx: number,
  meta: DomainStyleMeta,
  shortTopic: string,
  lang: Language
): SketchPrimitive[] {
  const isBn = lang === 'bn';
  const labels = getProfileLabels(profile);
  const formula = getProfileFormula(profile, meta);

  if (stepIdx === 0) {
    const strokes: SketchPrimitive[] = [];
    if (profile === 'black_hole') {
      // Accurate textbook black hole: glowing orange accretion disk + pitch black event horizon!
      strokes.push(
        { id: 'bh-disk-outer', kind: 'ellipse', cx: 300, cy: 224, r: 158, ry: 44, color: '#F97316', fill: 'rgba(249,115,22,0.16)', strokeWidth: 3.5 },
        { id: 'bh-disk-inner', kind: 'ellipse', cx: 300, cy: 224, r: 112, ry: 28, color: '#FACC15', strokeWidth: 2, dashed: true, flow: true },
        { id: 'bh-horizon', kind: 'circle', cx: 300, cy: 224, r: 54, color: '#030712', fill: '#030712', strokeWidth: 3 },
        { id: 'bh-photon', kind: 'circle', cx: 300, cy: 224, r: 60, color: '#FDE047', strokeWidth: 2, dashed: true, flow: true }
      );
    } else if (profile === 'remote_desktop') {
      // Phone on left <-> Relay cloud in middle <-> PC Monitor on right
      strokes.push(
        { id: 'rd-phone', kind: 'rect', x: 116, y: 170, width: 62, height: 108, rx: 10, color: '#1D4ED8', fill: 'rgba(29,78,216,0.12)', strokeWidth: 2.8 },
        { id: 'rd-screen-p', kind: 'rect', x: 126, y: 184, width: 42, height: 70, rx: 4, color: '#38BDF8', fill: 'rgba(56,189,248,0.16)', strokeWidth: 1.5 },
        { id: 'rd-cloud', kind: 'ellipse', cx: 300, cy: 224, r: 52, ry: 34, color: '#0284C7', fill: 'rgba(2,132,199,0.12)', strokeWidth: 2.4, dashed: true },
        { id: 'rd-pc', kind: 'rect', x: 404, y: 172, width: 106, height: 76, rx: 8, color: '#15803D', fill: 'rgba(21,128,61,0.12)', strokeWidth: 2.8 },
        { id: 'rd-stand', kind: 'polyline', points: [[457, 248], [457, 272], [430, 272], [484, 272]], color: '#15803D', strokeWidth: 2.6 },
        { id: 'rd-link1', kind: 'arrow', x1: 184, y1: 214, x2: 244, y2: 214, color: '#0284C7', strokeWidth: 2.4, flow: true },
        { id: 'rd-link2', kind: 'arrow', x1: 356, y1: 214, x2: 400, y2: 214, color: '#15803D', strokeWidth: 2.4, flow: true }
      );
    } else if (profile === 'wireless_network') {
      strokes.push(
        { id: 'wn-base', kind: 'rect', x: 266, y: 224, width: 68, height: 42, rx: 8, color: '#1D4ED8', fill: 'rgba(29,78,216,0.14)', strokeWidth: 2.8 },
        { id: 'wn-ant', kind: 'polyline', points: [[300, 224], [300, 178]], color: '#1D4ED8', strokeWidth: 3 },
        { id: 'wn-r1', kind: 'circle', cx: 300, cy: 178, r: 34, color: '#0284C7', strokeWidth: 2.2, dashed: true, flow: true },
        { id: 'wn-r2', kind: 'circle', cx: 300, cy: 178, r: 64, color: '#38BDF8', strokeWidth: 2, dashed: true, flow: true }
      );
    } else if (profile === 'geometry_pythagoras') {
      strokes.push(
        { id: 'py-tri', kind: 'polygon', points: [[204, 294], [398, 294], [204, 134]], color: '#1D4ED8', fill: 'rgba(29,78,216,0.10)', strokeWidth: 3.2 },
        { id: 'py-sq', kind: 'polyline', points: [[204, 270], [228, 270], [228, 294]], color: '#DC2626', strokeWidth: 2.4 }
      );
    } else if (profile === 'solar_panel_tech') {
      strokes.push(
        { id: 'sp-sun', kind: 'circle', cx: 186, cy: 150, r: 32, color: '#F59E0B', fill: 'rgba(245,158,11,0.28)', strokeWidth: 2.6 },
        { id: 'sp-ray', kind: 'arrow', x1: 214, y1: 174, x2: 274, y2: 212, color: '#F59E0B', strokeWidth: 2.6, dashed: true, flow: true },
        { id: 'sp-panel', kind: 'polygon', points: [[250, 212], [374, 212], [354, 286], [230, 286]], color: '#1D4ED8', fill: 'rgba(29,78,216,0.18)', strokeWidth: 3 },
        { id: 'sp-mid', kind: 'polyline', points: [[312, 212], [292, 286]], color: '#38BDF8', strokeWidth: 1.8 }
      );
    } else if (profile === 'optics_prism') {
      strokes.push(
        { id: 'op-prism', kind: 'polygon', points: [[300, 128], [230, 290], [370, 290]], color: '#7C3AED', fill: 'rgba(124,58,237,0.12)', strokeWidth: 3 },
        { id: 'op-ray', kind: 'arrow', x1: 118, y1: 192, x2: 262, y2: 216, color: '#F59E0B', strokeWidth: 3, flow: true },
        { id: 'op-r1', kind: 'arrow', x1: 336, y1: 214, x2: 454, y2: 184, color: '#EF4444', strokeWidth: 2.2, flow: true },
        { id: 'op-r2', kind: 'arrow', x1: 342, y1: 224, x2: 458, y2: 218, color: '#10B981', strokeWidth: 2.2, flow: true },
        { id: 'op-r3', kind: 'arrow', x1: 348, y1: 234, x2: 454, y2: 252, color: '#3B82F6', strokeWidth: 2.2, flow: true }
      );
    } else if (profile === 'wave_sound') {
      strokes.push(
        { id: 'wv-src', kind: 'circle', cx: 180, cy: 224, r: 22, color: '#7C3AED', fill: 'rgba(124,58,237,0.2)', strokeWidth: 2.8 },
        { id: 'wv-line', kind: 'path', d: 'M208,224 Q238,162 268,224 T328,224 T388,224 T448,224', color: '#0284C7', strokeWidth: 3, flow: true }
      );
    } else if (profile === 'battery_circuit') {
      strokes.push(
        { id: 'bc-loop', kind: 'ellipse', cx: 300, cy: 222, r: 124, ry: 74, color: '#1D4ED8', strokeWidth: 3, dashed: true, flow: true },
        { id: 'bc-src', kind: 'rect', x: 244, y: 178, width: 112, height: 88, rx: 14, color: '#B45309', fill: 'rgba(180,83,9,0.12)', strokeWidth: 3 },
        { id: 'bc-bolt', kind: 'polyline', points: [[308, 192], [286, 224], [306, 224], [292, 254]], color: '#DC2626', strokeWidth: 3 }
      );
    } else if (profile === 'chemistry_atom') {
      strokes.push(
        { id: 'ca-nuc', kind: 'circle', cx: 300, cy: 222, r: 24, color: '#DC2626', fill: 'rgba(220,38,38,0.18)', strokeWidth: 2.8 },
        { id: 'ca-o1', kind: 'ellipse', cx: 300, cy: 222, r: 116, ry: 46, color: '#0284C7', strokeWidth: 2.2, flow: true },
        { id: 'ca-o2', kind: 'ellipse', cx: 300, cy: 222, r: 54, ry: 106, color: '#7C3AED', strokeWidth: 2.2, dashed: true, flow: true }
      );
    } else if (profile === 'cell_biology') {
      strokes.push(
        { id: 'cb-cell', kind: 'ellipse', cx: 300, cy: 222, r: 112, ry: 80, color: '#15803D', fill: 'rgba(21,128,61,0.12)', strokeWidth: 3 },
        { id: 'cb-nuc', kind: 'circle', cx: 300, cy: 220, r: 32, color: '#9D174D', fill: 'rgba(157,23,77,0.18)', strokeWidth: 2.6 },
        { id: 'cb-mito', kind: 'ellipse', cx: 236, cy: 236, r: 22, ry: 11, color: '#EA580C', fill: 'rgba(234,88,12,0.22)', strokeWidth: 2 }
      );
    } else if (profile === 'dna_genetics') {
      strokes.push(
        { id: 'dn-s1', kind: 'path', d: 'M180,192 Q240,140 300,224 T420,224', color: '#1D4ED8', strokeWidth: 3.2, flow: true },
        { id: 'dn-s2', kind: 'path', d: 'M180,256 Q240,308 300,224 T420,224', color: '#9D174D', strokeWidth: 3.2, flow: true },
        { id: 'dn-b1', kind: 'polyline', points: [[220, 174], [220, 274]], color: '#15803D', strokeWidth: 2 },
        { id: 'dn-b2', kind: 'polyline', points: [[340, 260], [340, 190]], color: '#F59E0B', strokeWidth: 2 }
      );
    } else if (profile === 'physics_motion') {
      strokes.push(
        { id: 'pm-ground', kind: 'polyline', points: [[156, 266], [444, 266]], color: '#475569', strokeWidth: 2.6 },
        { id: 'pm-body', kind: 'rect', x: 245, y: 178, width: 110, height: 86, rx: 12, color: '#1D4ED8', fill: 'rgba(29,78,216,0.12)', strokeWidth: 3 },
        { id: 'pm-vec', kind: 'arrow', x1: 358, y1: 221, x2: 434, y2: 221, color: '#DC2626', strokeWidth: 3.5, flow: true }
      );
    } else if (profile === 'earth_weather' || profile === 'satellite_orbit') {
      strokes.push(
        { id: 'ew-earth', kind: 'circle', cx: 300, cy: 224, r: 66, color: '#0284C7', fill: 'rgba(2,132,199,0.14)', strokeWidth: 3 },
        { id: 'ew-land', kind: 'path', d: 'M268,195 Q292,182 318,200 Q332,222 308,242 Q280,254 268,232 Z', color: '#15803D', fill: 'rgba(21,128,61,0.22)', strokeWidth: 2.2 },
        { id: 'ew-arc', kind: 'ellipse', cx: 300, cy: 224, r: 138, ry: 72, color: '#0EA5E9', strokeWidth: 2, dashed: true, flow: true }
      );
    } else {
      strokes.push(
        { id: 'gn-core', kind: 'circle', cx: 300, cy: 222, r: 62, color: meta.primaryInk, fill: 'rgba(29,78,216,0.10)', strokeWidth: 3 },
        { id: 'gn-orb', kind: 'ellipse', cx: 300, cy: 222, r: 130, ry: 60, color: meta.secondaryInk, strokeWidth: 2, dashed: true, flow: true }
      );
    }
    strokes.push({
      id: 's1-title',
      kind: 'label',
      x: 300,
      y: 80,
      text: shortTopic,
      color: '#1E293B',
      fontSize: 17,
      align: 'center',
    });
    return strokes;
  }

  if (stepIdx === 1) {
    const leftLbl = isBn ? labels.leftBn : labels.leftEn;
    const rightLbl = isBn ? labels.rightBn : labels.rightEn;
    return [
      { id: 's2-l-arr', kind: 'arrow', x1: 158, y1: 156, x2: 234, y2: 192, color: meta.secondaryInk, strokeWidth: 2.2 },
      { id: 's2-l-lbl', kind: 'label', x: 150, y: 152, text: leftLbl, color: '#1E293B', fontSize: 14, align: 'right' },
      { id: 's2-r-arr', kind: 'arrow', x1: 442, y1: 156, x2: 368, y2: 192, color: meta.accentInk, strokeWidth: 2.2 },
      { id: 's2-r-lbl', kind: 'label', x: 450, y: 152, text: rightLbl, color: '#1E293B', fontSize: 14, align: 'left' },
    ];
  }

  if (stepIdx === 2) {
    const leftText = isBn ? labels.flowLeftBn : labels.flowLeftEn;
    const rightText = isBn ? labels.flowRightBn : labels.flowRightEn;
    return [
      { id: 's3-flow-1', kind: 'curve', x1: 170, y1: 274, cx: 236, cy: 318, x2: 300, y2: 288, color: meta.secondaryInk, strokeWidth: 2.6, dashed: true, flow: true },
      { id: 's3-flow-2', kind: 'arrow', x1: 302, y1: 288, x2: 432, y2: 274, color: meta.accentInk, strokeWidth: 2.6, flow: true },
      { id: 's3-l-lbl', kind: 'label', x: 158, y: 270, text: leftText, color: '#1E293B', fontSize: 14, align: 'right' },
      { id: 's3-r-lbl', kind: 'label', x: 446, y: 270, text: rightText, color: '#1E293B', fontSize: 14, align: 'left' },
    ];
  }

  if (stepIdx === 3) {
    const formulaText = formula?.expression || (isBn ? 'মূল নীতি ও কাঠামো' : 'Core Principle');
    return [
      { id: 's4-box', kind: 'rect', x: 392, y: 344, width: 186, height: 52, rx: 10, color: meta.primaryInk, fill: 'rgba(29,78,216,0.08)', strokeWidth: 2.2 },
      { id: 's4-eq', kind: 'label', x: 485, y: 372, text: formulaText.slice(0, 22), color: '#1E293B', fontSize: 13, align: 'center' },
      { id: 's4-link', kind: 'arrow', x1: 330, y1: 292, x2: 400, y2: 342, color: meta.primaryInk, strokeWidth: 2, dashed: true },
    ];
  }

  return [
    { id: 's5-box', kind: 'rect', x: 22, y: 344, width: 210, height: 52, rx: 10, color: '#15803D', fill: 'rgba(21,128,61,0.09)', strokeWidth: 2.2 },
    { id: 's5-lbl', kind: 'label', x: 127, y: 372, text: isBn ? 'মূল সারাংশ ও প্রয়োগ' : 'Summary & Real Use', color: '#14532D', fontSize: 13, align: 'center' },
    { id: 's5-ok', kind: 'arrow', x1: 234, y1: 356, x2: 274, y2: 288, color: '#15803D', strokeWidth: 2, dashed: true },
  ];
}

function buildStepScene3D(
  profile: VisualProfile,
  stepIdx: number,
  meta: DomainStyleMeta,
  stepTitle: string,
  narration: string,
  shortTopic: string,
  lang: Language
): VideoScene {
  const isBn = lang === 'bn';
  const labels = getProfileLabels(profile);
  const formula = getProfileFormula(profile, meta);
  const cameraAngles: VideoScene['cameraAngle'][] = ['hero', 'orbit', 'side', 'top', 'hero'];

  const objects: VideoSceneObject[] = [];
  const flows: VideoFlowPath[] = [];

  if (profile === 'black_hole') {
    // Scientifically accurate Black Hole: pitch black Event Horizon + warm orange/gold Accretion Disk + inward matter!
    objects.push({
      id: 'horizon',
      label: isBn ? 'ইভেন্ট হরাইজন' : 'Event Horizon',
      shape: 'sphere',
      color: '#030712',
      position: [0, 0.08, 0],
      scale: [0.85, 0.85, 0.85],
      animation: 'none',
      emissive: false,
    });
    objects.push({
      id: 'accretion-outer',
      label: isBn ? 'অ্যাক্রিশন ডিস্ক' : 'Accretion Disk',
      shape: 'orbit_ring',
      color: '#F97316',
      position: [0, 0.08, 0],
      scale: [2.1, 2.1, 2.1],
      animation: 'spin',
      emissive: true,
      opacity: 0.9,
    });
    objects.push({
      id: 'photon-ring',
      label: isBn ? 'ফোটন বলয়' : 'Photon Ring',
      shape: 'ring',
      color: '#FDE047',
      position: [0, 0.08, 0],
      scale: [1.3, 1.3, 1.3],
      animation: 'pulse',
      emissive: true,
      opacity: 0.92,
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'gas-clump',
        label: isBn ? 'উত্তপ্ত গ্যাস' : 'Infalling Gas',
        shape: 'sphere',
        color: '#FB923C',
        position: [-2.25, -0.15, 0.72],
        scale: [0.3, 0.3, 0.3],
        animation: 'orbit',
        emissive: true,
      });
      flows.push({
        id: 'bh-pull-in',
        fromId: 'gas-clump',
        toId: 'horizon',
        color: '#F59E0B',
        particleCount: 16,
        speed: 1.0,
        arcHeight: 0.16,
      });
    }
    if (stepIdx >= 2) {
      objects.push({
        id: 'light-ray',
        label: isBn ? 'বাঁকানো আলো' : 'Bent Light',
        shape: 'sphere',
        color: '#FDE68A',
        position: [2.25, -0.05, -0.62],
        scale: [0.22, 0.22, 0.22],
        animation: 'pulse',
        emissive: true,
      });
      flows.push({
        id: 'bh-light-in',
        fromId: 'light-ray',
        toId: 'horizon',
        color: '#FDE047',
        particleCount: 14,
        speed: 1.1,
        arcHeight: 0.2,
      });
    }
  } else if (profile === 'remote_desktop') {
    objects.push({
      id: 'relay',
      label: isBn ? 'ইন্টারনেট / Wi-Fi' : 'Network / Relay',
      shape: 'cloud',
      color: '#38BDF8',
      position: [0, 0.92, 0],
      scale: [0.68, 0.68, 0.68],
      animation: 'float',
    });
    objects.push({
      id: 'phone',
      label: isBn ? 'মোবাইল ফোন' : 'Smartphone',
      shape: 'box',
      color: '#2563EB',
      position: [-2.15, -0.12, 0.35],
      scale: [0.46, 0.85, 0.16],
      animation: 'none',
    });
    objects.push({
      id: 'pc',
      label: isBn ? 'পিসি / কম্পিউটার' : 'PC / Computer',
      shape: 'box',
      color: '#10B981',
      position: [2.15, -0.05, -0.25],
      scale: [1.05, 0.72, 0.22],
      animation: 'none',
    });
    if (stepIdx >= 1) {
      flows.push({ id: 'rd-f1', fromId: 'phone', toId: 'relay', color: '#38BDF8', particleCount: 12, speed: 1.0, arcHeight: 0.25 });
    }
    if (stepIdx >= 2) {
      flows.push({ id: 'rd-f2', fromId: 'relay', toId: 'pc', color: '#34D399', particleCount: 12, speed: 1.0, arcHeight: 0.25 });
    }
  } else if (profile === 'wireless_network') {
    objects.push({
      id: 'router',
      label: shortTopic,
      shape: 'cylinder',
      color: '#2563EB',
      position: [0, -0.05, 0],
      scale: [0.55, 0.8, 0.55],
      animation: 'none',
    });
    objects.push({
      id: 'wave1',
      label: isBn ? 'সিগন্যাল' : 'Signal',
      shape: 'orbit_ring',
      color: '#38BDF8',
      position: [0, 0.2, 0],
      scale: [1.55, 1.55, 1.55],
      animation: 'pulse',
      emissive: true,
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'device',
        label: isBn ? 'ডিভাইস' : 'Device',
        shape: 'box',
        color: '#10B981',
        position: [1.9, 0.1, 0],
        scale: [0.55, 0.78, 0.18],
        animation: 'float',
      });
      flows.push({ id: 'wn-f1', fromId: 'router', toId: 'device', color: '#38BDF8', particleCount: 14, speed: 1.1, arcHeight: 0.25 });
    }
  } else if (profile === 'satellite_orbit') {
    objects.push({
      id: 'earth',
      label: isBn ? 'পৃথিবী' : 'Earth',
      shape: 'earth',
      color: '#0284C7',
      position: [0, 0, 0],
      scale: [0.92, 0.92, 0.92],
      animation: 'spin',
    });
    objects.push({
      id: 'orbit',
      label: isBn ? 'কক্ষপথ' : 'Orbit',
      shape: 'orbit_ring',
      color: '#38BDF8',
      position: [0, 0, 0],
      scale: [2.1, 2.1, 2.1],
      animation: 'none',
      emissive: true,
    });
    objects.push({
      id: 'sat',
      label: isBn ? 'স্যাটেলাইট' : 'Satellite',
      shape: 'satellite',
      color: '#F59E0B',
      position: [1.9, 0.35, 0],
      scale: [0.7, 0.7, 0.7],
      animation: 'orbit',
    });
    if (stepIdx >= 2) {
      flows.push({ id: 'sat-sig', fromId: 'sat', toId: 'earth', color: '#38BDF8', particleCount: 12, speed: 1.0, arcHeight: 0.15 });
    }
  } else if (profile === 'solar_system') {
    objects.push({
      id: 'sun',
      label: isBn ? 'নক্ষত্র / সূর্য' : 'Star / Sun',
      shape: 'sun',
      color: '#F59E0B',
      position: [0, 0.05, 0],
      scale: [0.92, 0.92, 0.92],
      animation: 'pulse',
      emissive: true,
    });
    objects.push({
      id: 'orbit',
      label: isBn ? 'কক্ষপথ' : 'Orbit',
      shape: 'orbit_ring',
      color: '#38BDF8',
      position: [0, 0.05, 0],
      scale: [2.1, 2.1, 2.1],
      animation: 'none',
      emissive: true,
    });
    objects.push({
      id: 'planet',
      label: isBn ? 'গ্রহ' : 'Planet',
      shape: 'earth',
      color: '#0EA5E9',
      position: [1.85, 0.08, 0.2],
      scale: [0.46, 0.46, 0.46],
      animation: 'orbit',
    });
  } else if (profile === 'rocket_propulsion') {
    objects.push({
      id: 'rocket',
      label: shortTopic,
      shape: 'rocket',
      color: '#E2E8F0',
      position: [0, 0.2, 0],
      scale: [0.9, 0.9, 0.9],
      animation: 'float',
    });
  } else if (profile === 'solar_panel_tech') {
    objects.push({
      id: 'panel',
      label: isBn ? 'সৌর প্যানেল' : 'Solar Panel',
      shape: 'box',
      color: '#1D4ED8',
      position: [0, 0.05, 0],
      scale: [1.4, 0.14, 0.9],
      animation: 'none',
    });
    objects.push({
      id: 'sun',
      label: isBn ? 'সূর্যের আলো' : 'Sunlight',
      shape: 'sun',
      color: '#F59E0B',
      position: [-1.8, 1.1, 0],
      scale: [0.58, 0.58, 0.58],
      animation: 'pulse',
      emissive: true,
    });
    flows.push({ id: 'sp-f1', fromId: 'sun', toId: 'panel', color: '#FACC15', particleCount: 14, speed: 1.0, arcHeight: 0.12 });
    if (stepIdx >= 1) {
      objects.push({
        id: 'battery',
        label: isBn ? 'ব্যাটারি' : 'Battery',
        shape: 'cylinder',
        color: '#10B981',
        position: [1.8, 0, 0],
        scale: [0.48, 0.72, 0.48],
        animation: 'none',
      });
      flows.push({ id: 'sp-f2', fromId: 'panel', toId: 'battery', color: '#38BDF8', particleCount: 12, speed: 1.0, arcHeight: 0.22 });
    }
  } else if (profile === 'plant_photosynthesis') {
    objects.push({
      id: 'leaf',
      label: isBn ? 'সবুজ পাতা' : 'Green Leaf',
      shape: 'leaf',
      color: '#22C55E',
      position: [0, 0, 0],
      scale: [0.95, 0.95, 0.95],
      animation: 'float',
    });
    objects.push({
      id: 'sun',
      label: isBn ? 'সূর্যের আলো' : 'Sunlight',
      shape: 'sun',
      color: '#F59E0B',
      position: [-1.9, 0.9, 0],
      scale: [0.55, 0.55, 0.55],
      animation: 'pulse',
      emissive: true,
    });
    flows.push({ id: 'ph-f1', fromId: 'sun', toId: 'leaf', color: '#FACC15', particleCount: 12, speed: 0.9, arcHeight: 0.18 });
  } else if (profile === 'cell_biology') {
    objects.push({
      id: 'nucleus',
      label: isBn ? 'নিউক্লিয়াস' : 'Nucleus',
      shape: 'sphere',
      color: '#9D174D',
      position: [0, 0.1, 0],
      scale: [0.68, 0.68, 0.68],
      animation: 'pulse',
    });
    objects.push({
      id: 'membrane',
      label: isBn ? 'কোষ পর্দা' : 'Cell Membrane',
      shape: 'orbit_ring',
      color: '#22C55E',
      position: [0, 0.1, 0],
      scale: [1.85, 1.85, 1.85],
      animation: 'none',
      emissive: true,
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'organelle',
        label: isBn ? 'মাইটোকন্ড্রিয়া' : 'Mitochondria',
        shape: 'capsule',
        color: '#EA580C',
        position: [1.2, 0.18, 0.3],
        scale: [0.36, 0.24, 0.24],
        animation: 'float',
      });
    }
  } else if (profile === 'dna_genetics') {
    objects.push({
      id: 'strand-a',
      label: isBn ? 'ডিএনএ সূত্রক ১' : 'Strand A',
      shape: 'capsule',
      color: '#2563EB',
      position: [-0.48, 0.1, 0],
      scale: [0.22, 1.5, 0.22],
      animation: 'spin',
    });
    objects.push({
      id: 'strand-b',
      label: isBn ? 'ডিএনএ সূত্রক ২' : 'Strand B',
      shape: 'capsule',
      color: '#DB2777',
      position: [0.48, 0.1, 0],
      scale: [0.22, 1.5, 0.22],
      animation: 'spin',
    });
    objects.push({
      id: 'base-pair',
      label: isBn ? 'বেস জোড়' : 'Base Pairs',
      shape: 'cylinder',
      color: '#10B981',
      position: [0, 0.1, 0],
      scale: [0.16, 0.9, 0.16],
      animation: 'pulse',
    });
  } else if (profile === 'organ_biology') {
    objects.push({
      id: 'organ',
      label: shortTopic,
      shape: 'sphere',
      color: '#DC2626',
      position: [0, 0.1, 0],
      scale: [0.92, 1.0, 0.85],
      animation: 'pulse',
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'in-vessel',
        label: isBn ? labels.leftBn : labels.leftEn,
        shape: 'cylinder',
        color: '#2563EB',
        position: [-1.4, 0.2, 0],
        scale: [0.26, 0.9, 0.26],
        animation: 'none',
      });
      flows.push({ id: 'org-in', fromId: 'in-vessel', toId: 'organ', color: '#3B82F6', particleCount: 12, speed: 1.0, arcHeight: 0.18 });
    }
    if (stepIdx >= 2) {
      objects.push({
        id: 'out-vessel',
        label: isBn ? labels.rightBn : labels.rightEn,
        shape: 'cylinder',
        color: '#EF4444',
        position: [1.4, 0.2, 0],
        scale: [0.26, 0.9, 0.26],
        animation: 'none',
      });
      flows.push({ id: 'org-out', fromId: 'organ', toId: 'out-vessel', color: '#F87171', particleCount: 12, speed: 1.0, arcHeight: 0.18 });
    }
  } else if (profile === 'chemistry_atom') {
    objects.push({
      id: 'atom',
      label: shortTopic,
      shape: 'atom',
      color: '#6366F1',
      position: [0, 0.1, 0],
      scale: [1.05, 1.05, 1.05],
      animation: 'spin',
    });
  } else if (profile === 'physics_motion') {
    objects.push({
      id: 'mass',
      label: isBn ? 'বস্তু (ভর m)' : 'Mass (m)',
      shape: 'box',
      color: '#2563EB',
      position: [-0.4, 0.1, 0],
      scale: [0.95, 0.72, 0.72],
      animation: 'slide',
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'force',
        label: isBn ? 'বল (F)' : 'Force (F)',
        shape: 'cone',
        color: '#DC2626',
        position: [1.35, 0.1, 0],
        scale: [0.38, 0.68, 0.38],
        animation: 'pulse',
      });
      flows.push({ id: 'pm-f', fromId: 'mass', toId: 'force', color: '#F97316', particleCount: 12, speed: 1.1, arcHeight: 0.1 });
    }
  } else if (profile === 'geometry_pythagoras') {
    objects.push({
      id: 'side-a',
      label: isBn ? 'লম্ব (a)' : 'Side a',
      shape: 'box',
      color: '#2563EB',
      position: [-1.1, 0.0, 0],
      scale: [0.32, 1.25, 0.32],
      animation: 'none',
    });
    objects.push({
      id: 'side-b',
      label: isBn ? 'ভূমি (b)' : 'Side b',
      shape: 'box',
      color: '#10B981',
      position: [0, -0.65, 0],
      scale: [1.65, 0.28, 0.32],
      animation: 'none',
    });
    objects.push({
      id: 'side-c',
      label: isBn ? 'অতিভুজ (c)' : 'Hypotenuse c',
      shape: 'box',
      color: '#F59E0B',
      position: [0.95, 0.15, 0],
      scale: [0.28, 1.6, 0.28],
      animation: 'pulse',
    });
  } else if (profile === 'earth_weather') {
    objects.push({
      id: 'earth',
      label: isBn ? 'পৃথিবী' : 'Earth',
      shape: 'earth',
      color: '#0284C7',
      position: [0, -0.1, 0],
      scale: [0.92, 0.92, 0.92],
      animation: 'spin',
    });
    objects.push({
      id: 'cloud',
      label: isBn ? 'মেঘ ও বায়ুমণ্ডল' : 'Cloud',
      shape: 'cloud',
      color: '#E2E8F0',
      position: [1.5, 0.9, 0],
      scale: [0.7, 0.7, 0.7],
      animation: 'float',
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'sun',
        label: isBn ? 'সূর্য' : 'Sun',
        shape: 'sun',
        color: '#F59E0B',
        position: [-1.75, 0.85, 0],
        scale: [0.55, 0.55, 0.55],
        animation: 'pulse',
        emissive: true,
      });
    }
  } else if (profile === 'optics_prism') {
    objects.push({
      id: 'prism',
      label: isBn ? 'প্রিজম / মাধ্যম' : 'Prism / Medium',
      shape: 'cone',
      color: '#8B5CF6',
      position: [0, 0.05, 0],
      scale: [0.85, 1.15, 0.85],
      animation: 'none',
      opacity: 0.82,
    });
    objects.push({
      id: 'ray-in',
      label: isBn ? 'সাদা আলো' : 'White Light',
      shape: 'sphere',
      color: '#FDE047',
      position: [-1.8, 0.25, 0],
      scale: [0.28, 0.28, 0.28],
      animation: 'pulse',
      emissive: true,
    });
    flows.push({ id: 'op-in', fromId: 'ray-in', toId: 'prism', color: '#FDE047', particleCount: 12, speed: 1.0, arcHeight: 0.08 });
    if (stepIdx >= 1) {
      objects.push({
        id: 'spectrum',
        label: isBn ? 'বর্ণালী' : 'Spectrum',
        shape: 'wave',
        color: '#38BDF8',
        position: [1.85, 0.05, 0],
        scale: [0.7, 0.7, 0.7],
        animation: 'float',
      });
      flows.push({ id: 'op-out', fromId: 'prism', toId: 'spectrum', color: '#A78BFA', particleCount: 14, speed: 1.0, arcHeight: 0.14 });
    }
  } else if (profile === 'wave_sound') {
    objects.push({
      id: 'source',
      label: isBn ? 'কম্পন উৎস' : 'Source',
      shape: 'sphere',
      color: '#7C3AED',
      position: [-1.5, 0.05, 0],
      scale: [0.55, 0.55, 0.55],
      animation: 'pulse',
      emissive: true,
    });
    objects.push({
      id: 'wave',
      label: shortTopic,
      shape: 'wave',
      color: '#38BDF8',
      position: [0.4, 0.05, 0],
      scale: [1.1, 1.0, 0.8],
      animation: 'float',
    });
    flows.push({ id: 'wv-f', fromId: 'source', toId: 'wave', color: '#38BDF8', particleCount: 14, speed: 1.2, arcHeight: 0.12 });
  } else if (profile === 'battery_circuit') {
    objects.push({
      id: 'source',
      label: isBn ? 'শক্তির উৎস' : 'Power Source',
      shape: 'cylinder',
      color: '#F59E0B',
      position: [-1.45, 0, 0],
      scale: [0.55, 0.9, 0.55],
      animation: 'none',
    });
    objects.push({
      id: 'load',
      label: isBn ? 'ডিভাইস / লোড' : 'Load',
      shape: 'box',
      color: '#2563EB',
      position: [1.45, 0, 0],
      scale: [0.75, 0.65, 0.65],
      animation: 'pulse',
    });
    flows.push({ id: 'bc-f1', fromId: 'source', toId: 'load', color: '#FACC15', particleCount: 14, speed: 1.1, arcHeight: 0.25 });
    if (stepIdx >= 1) {
      flows.push({ id: 'bc-f2', fromId: 'load', toId: 'source', color: '#38BDF8', particleCount: 12, speed: 1.0, arcHeight: 0.25 });
    }
  } else if (profile === 'space_general') {
    // Generic space topic WITHOUT any bogus satellite!
    objects.push({
      id: 'body',
      label: shortTopic,
      shape: 'sphere',
      color: '#3B82F6',
      position: [0, 0.08, 0],
      scale: [0.88, 0.88, 0.88],
      animation: 'spin',
    });
    objects.push({
      id: 'field',
      label: isBn ? 'মহাকর্ষ ক্ষেত্র' : 'Gravity Field',
      shape: 'orbit_ring',
      color: '#38BDF8',
      position: [0, 0.08, 0],
      scale: [1.85, 1.85, 1.85],
      animation: 'spin',
      emissive: true,
    });
  } else {
    // Clean, honest minimalist concept node — NEVER random satellites, suns, rockets, or leaves!
    objects.push({
      id: 'core',
      label: shortTopic,
      shape: 'octahedron',
      color: '#2563EB',
      position: [0, 0.1, 0],
      scale: [0.85, 0.85, 0.85],
      animation: 'spin',
    });
    if (stepIdx >= 1) {
      objects.push({
        id: 'part-a',
        label: isBn ? labels.leftBn : labels.leftEn,
        shape: 'sphere',
        color: '#38BDF8',
        position: [-1.75, 0.2, 0],
        scale: [0.46, 0.46, 0.46],
        animation: 'float',
      });
      flows.push({ id: 'gn-f1', fromId: 'part-a', toId: 'core', color: '#38BDF8', particleCount: 10, speed: 0.9, arcHeight: 0.2 });
    }
    if (stepIdx >= 2) {
      objects.push({
        id: 'part-b',
        label: isBn ? labels.rightBn : labels.rightEn,
        shape: 'box',
        color: '#10B981',
        position: [1.75, 0.15, 0],
        scale: [0.54, 0.54, 0.54],
        animation: 'float',
      });
      flows.push({ id: 'gn-f2', fromId: 'core', toId: 'part-b', color: '#34D399', particleCount: 10, speed: 0.9, arcHeight: 0.2 });
    }
  }

  return {
    id: `k3d-${stepIdx + 1}`,
    title: stepTitle,
    narration,
    durationSec: 8,
    backdropColor: meta.backdropColor,
    cameraAngle: cameraAngles[stepIdx % cameraAngles.length],
    equation: stepIdx >= 3 ? formula?.expression : undefined,
    keyPoints: [shortTopic, narration.slice(0, 72)],
    objects,
    flows,
  };
}

export interface KnowledgeLessonInput {
  question: string;
  language: Language;
  title?: string;
  summaryText?: string;
  extractText?: string;
  sourceUrl?: string;
}

/**
 * Pure, deterministic, zero-API-key visual lesson composer.
 * Transforms real fetched knowledge text (e.g. Bengali/English Wikipedia summary & extract)
 * into a clean, topic-accurate 5-step interactive 2D whiteboard + 3D Three.js lesson.
 */
export function buildKnowledgeSketchLesson(input: KnowledgeLessonInput): LiveSketchLesson {
  const isBn = input.language === 'bn';
  const cleanQ = input.question.trim() || (isBn ? 'বিজ্ঞান ও ধারণা' : 'Core Science Concept');
  const primaryDomain = detectTopicDomain(`${cleanQ} ${input.title || ''}`);
  const domain =
    primaryDomain !== 'general'
      ? primaryDomain
      : detectTopicDomain(input.summaryText || '');
  const meta = DOMAIN_META[domain];
  const profile = detectVisualProfile(`${cleanQ} ${input.title || ''}`, domain);
  const formula = getProfileFormula(profile, meta);

  const displayTitle = (input.title && input.title.trim()) || cleanQ;
  const shortTopic = shortenLabel(displayTitle, 20);

  const rawCombined = [input.summaryText || '', input.extractText || ''].filter(Boolean).join(' ');
  const facts = splitFactsIntoSentences(rawCombined, 8);

  const fallbackFactsBn = [
    `${displayTitle} হলো ${meta.tagBn}-এর একটি অত্যন্ত গুরুত্বপূর্ণ ধারণা যা আমাদের চারপাশের প্রকৃতি ও প্রযুক্তিকে বুঝতে সাহায্য করে।`,
    `প্রথমে এই বিষয়ের মূল উপাদান ও কাঠামোটি পরিষ্কারভাবে চিনে নেওয়া দরকার, কারণ প্রতিটি অংশ একে অপরের সাথে যুক্ত।`,
    `দ্বিতীয়ত, কারণ ও প্রভাবের সম্পর্ক ধরে ধাপে ধাপে লক্ষ্য করলে বোঝা যায় ঘটনাটি কীভাবে শুরু হয় ও পরিবর্তিত হয়।`,
    `যুক্তি ও মূল সূত্র মনে রাখলে মুখস্থ ছাড়াই পরীক্ষায় বা বাস্তব জীবনে এই ধারণাটি সহজে প্রয়োগ করা যায়।`,
    `সংক্ষেপে, ${shortTopic} বোঝার সবচেয়ে সহজ উপায় হলো মূল চিত্র, কারণ এবং বাস্তব উদাহরণ একসাথে মিলিয়ে পড়া।`,
  ];

  const fallbackFactsEn = [
    `${displayTitle} is a foundational concept in ${meta.tagEn} that helps explain how the world around us works.`,
    `Start by identifying the core structure and main components, since each part interacts with the others.`,
    `Follow the cause-and-effect sequence step by step to see what triggers the process and what happens next.`,
    `Understanding the underlying principle makes it easy to apply this idea without rote memorization.`,
    `In short, connecting the diagram, core rule, and a real-world example makes ${shortTopic} stick effortlessly.`,
  ];

  const fallbacks = isBn ? fallbackFactsBn : fallbackFactsEn;
  const stepSentences = [0, 1, 2, 3, 4].map((i) => facts[i] || fallbacks[i]);

  const stepTitles = isBn
    ? ['সহজ পরিচয়', 'মূল কাঠামো', 'কীভাবে ঘটে?', 'যুক্তি ও মূল নিয়ম', 'বাস্তব সারাংশ']
    : ['Introduction', 'Core Structure', 'How It Works', 'Key Principle', 'Takeaway'];

  const teacherTips = isBn
    ? [
        'প্রথমে চিত্রের কেন্দ্রীয় অংশটি ভালোভাবে মনে রাখো।',
        'বাম ও ডান দিকের লেবেলগুলো মিলিয়ে পড়লে দ্রুত মনে থাকে।',
        'তীরচিহ্নের দিক লক্ষ্য করে কারণ → ফলাফল ক্রমটি সাজিয়ে নাও।',
        'পরীক্ষার আগে মূল সূত্র বা নিয়মটি একবার খাতায় লিখে অনুশীলন করো।',
        'নিজের ভাষায় ২ লাইনে সারাংশ বলতে পারলেই টপিকটি পাকা হয়ে গেছে!',
      ]
    : [
        'Focus on the central shape first before reading the side labels.',
        'Pair the left and right labels mentally to lock in the structure.',
        'Follow the arrows to trace cause and effect in order.',
        'Write down the core principle once from memory before exams.',
        'If you can summarize it in two sentences, you truly understand it.',
      ];

  const steps: SketchStep[] = stepTitles.map((stepTitle, idx) => {
    const primaryLine = stepSentences[idx];
    const lead =
      idx === 0
        ? isBn
          ? `চলো আজ সহজভাবে বুঝে নিই, ${shortTopic} আসলে কী।`
          : `Let's understand ${shortTopic} clearly step by step.`
        : idx === 4
          ? isBn
            ? `সবশেষে চটজলদি মনে রাখার মতো মূল কথাটি দেখে নাও।`
            : `Let's wrap up with the key takeaway to remember.`
          : isBn
            ? `এবার ${idx + 1} নম্বর ধাপে মনোযোগ দাও।`
            : `Now let's look closely at step ${idx + 1}.`;

    const beats = [lead, primaryLine];
    const strokes = buildProfile2DStrokes(profile, idx, meta, shortTopic, input.language);
    const scene3d = buildStepScene3D(profile, idx, meta, stepTitle, primaryLine, shortTopic, input.language);

    return {
      id: `k-step-${idx + 1}`,
      stepTitle,
      captionBeats: beats,
      noteText: primaryLine,
      keyConcept: idx === 3 && formula ? formula.expression : shortTopic,
      detailText: facts[idx + 1] ? `${primaryLine} ${facts[idx + 1]}` : primaryLine,
      exampleText: input.sourceUrl
        ? isBn
          ? `নির্ভরযোগ্য তথ্যসূত্র থেকে সংগৃহীত: ${displayTitle}`
          : `Grounded in live reference knowledge for: ${displayTitle}`
        : undefined,
      formula: idx === 3 ? formula?.expression : undefined,
      teacherTip: teacherTips[idx],
      durationSec: 8,
      scene3d,
      clearPrevious: false,
      strokes,
    };
  });

  const summary = stepSentences[0];
  const noteBullets = stepSentences.slice(0, 4).map((s) => (s.length > 140 ? `${s.slice(0, 137)}...` : s));
  const formulas = formula
    ? [
        {
          expression: formula.expression,
          meaning: isBn ? formula.meaningBn : formula.meaningEn,
        },
      ]
    : [];

  const flashcards = [
    {
      front: isBn ? `${displayTitle} কী?` : `What is ${displayTitle}?`,
      back: stepSentences[0],
    },
    {
      front: isBn ? `${shortTopic}-এর মূল ধাপ বা কারণ কী?` : `How does ${shortTopic} work?`,
      back: stepSentences[2] || stepSentences[1],
    },
  ];

  return {
    id: `kb-${profile}-${Date.now()}`,
    question: cleanQ,
    title: displayTitle,
    subjectTag: isBn ? meta.tagBn : meta.tagEn,
    language: input.language,
    summary,
    steps,
    noteBullets,
    formulas,
    flashcards,
    sourceUrl: input.sourceUrl,
    provider: 'knowledge',
  };
}

export function buildKnowledgeTutorPayload(input: KnowledgeLessonInput) {
  const lesson = buildKnowledgeSketchLesson(input);
  const modelMap: Partial<Record<TopicDomain, string>> = {
    space: 'solar_system',
    biology: 'human_heart',
    chemistry: 'bohr_atom',
    earth_weather: 'earth_layers',
  };
  const domain = detectTopicDomain(input.question);
  const isBn = input.language === 'bn';

  return {
    title: lesson.title,
    reply: lesson.steps
      .slice(0, 2)
      .map((s) => s.noteText || s.captionBeats.join(' '))
      .join(' '),
    suggestedModel: modelMap[domain],
    boardCommands: [
      { type: 'heading', id: 'h1', text: lesson.title.slice(0, 40) },
      { type: 'node', id: 'n1', text: isBn ? 'মূল ধারণা' : 'Core Idea', subtext: lesson.subjectTag, color: '#1D4ED8' },
      { type: 'node', id: 'n2', text: isBn ? 'প্রক্রিয়া' : 'Process', subtext: isBn ? 'ধাপে ধাপে' : 'Step by step', color: '#B45309' },
      { type: 'node', id: 'n3', text: isBn ? 'ফলাফল' : 'Outcome', subtext: isBn ? 'প্রয়োগ' : 'Application', color: '#15803D' },
      { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2' },
      { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3' },
    ],
    noteTitle: lesson.title,
    noteBullets: lesson.noteBullets,
    formulas: lesson.formulas,
    flashcards: lesson.flashcards,
    sourceUrl: input.sourceUrl,
    provider: 'knowledge',
  };
}
