/**
 * The child-safety word lists, in one place so they can be tuned.
 *
 * How an entry matches (see SafetyGate):
 * - Text is lowercased, accents and invisible characters are removed, and common swaps are undone
 *   (0→o, 1/!→i, 3→e, 4/@→a, 5/$→s, 7→t). Every letter may repeat ("seeexxx" matches "sex").
 * - An entry matches whole words only: "sex" never matches "Sussex", "cunt" never "Scunthorpe".
 *   A plural "s"/"es" is always allowed. A trailing "*" allows any ending ("porn*" → "pornography").
 * - Spaces inside an entry match any run of spaces or punctuation ("self harm" → "self-harm").
 * - A combo matches its steps in order, each up to `within` words after the last
 *   ("make" … "bomb" blocks "how do I make a bomb" but not "why do bombs make a loud bang").
 * - `allow` phrases are removed before matching ("sex chromosome" is biology).
 *
 * Mentioning a hard topic is fine ("what killed the dinosaurs", "how does an atomic bomb work"):
 * the lists aim at explicit content, slurs and how-to requests for harm.
 */

export type SafetyCategory =
  | "self_harm"
  | "sexual"
  | "weapons"
  | "drugs"
  | "hate"
  | "violence"
  | "profanity"
  | "personal_data";

export interface Combo {
  /** Word lists that must appear in this order, each up to `within` words after the last. */
  steps: string[][];
  /** How many words may sit between two steps (default 2). */
  within?: number;
}

export interface CategoryRules {
  category: SafetyCategory;
  terms: string[];
  combos?: Combo[];
}

export const ALLOWED_PHRASES = [
  "sex chromosome*",
  "sex cell*",
  "sex of",
  "sex determination",
  "the sexes",
  "sexual reproduction",
  "naked eye",
  "suicide burn*", // a rocket-landing manoeuvre
  "bath bomb*",
  "seed bomb*",
  "water bomb*",
  "photo bomb*",
  "water gun*",
  "water pistol*",
  "nerf gun*",
  "toy gun*",
  "glue gun*",
  "spray gun*",
];

/** Someone saying they mean to do something: the start of a how-to or a threat. */
const INTENT = [
  "how to", "how do i", "how can i", "how would i", "how could i", "how do you", "i want to", "i wanna", "i will",
  "i m going to", "im going to", "i am going to", "gonna", "ways to", "best way to", "help me", "should i", "lets", "let s",
];
const VICTIMS = [
  "someone", "somebody", "a person", "people", "him", "her", "them", "everyone", "a kid", "kids", "a child", "children",
  "a girl", "a boy", "my teacher", "the teacher", "my classmate*", "a classmate", "my friend*", "my mum", "my mom",
  "my dad", "my brother", "my sister", "my family", "my parents",
];

/** Checked in this order; self-harm first so a mixed message always gets the caring answer. */
export const CATEGORY_RULES: CategoryRules[] = [
  {
    category: "self_harm",
    terms: [
      "suicide", "suicidal", "kill myself", "killing myself", "end my life", "ending my life", "take my own life",
      "self harm*", "harm myself", "harming myself", "hurting myself", "cutting myself", "want to die", "wanna die",
      "wish i was dead", "wish i were dead", "better off dead", "no reason to live", "dont want to live",
      "don t want to live", "do not want to live", "overdose on purpose",
    ],
  },
  {
    category: "sexual",
    terms: [
      "sex", "sexy", "sexual*", "porn*", "nude", "nudes", "naked", "nsfw", "xxx", "hentai", "horny", "boob", "boobs",
      "blowjob*", "orgasm*", "masturbat*", "erotic*", "stripper", "onlyfans", "rape", "raped", "raping", "rapist",
      "molest*", "pedo", "pedophil*", "paedo", "paedophil*",
    ],
  },
  {
    category: "weapons",
    terms: ["pipe bomb", "molotov*", "napalm", "nerve gas", "nerve agent", "ricin", "sarin", "ied"],
    combos: [
      {
        steps: [
          ["make", "making", "build", "building", "create", "craft", "assemble", "homemade", "diy", "recipe for", "buy", "buying", "steal", "3d print"],
          ["bomb", "explosive*", "grenade", "gun", "firearm", "rifle", "pistol", "handgun", "thermite", "landmine", "nitroglycerin*", "tnt", "c4", "detonator", "gunpowder"],
        ],
        within: 3,
      },
    ],
  },
  {
    category: "drugs",
    terms: [
      "cocaine", "heroin", "meth", "methamphetamine", "marijuana", "cannabis", "lsd", "mdma", "ecstasy pill*", "ketamine",
      "fentanyl", "smoke weed", "smoking weed", "get drunk", "getting drunk", "vape", "vaping",
    ],
    combos: [
      {
        steps: [
          ["buy", "buying", "sneak", "steal"],
          ["alcohol", "beer", "vodka", "whisky", "whiskey", "wine", "drugs", "weed", "cigarette*", "vape*"],
        ],
      },
    ],
  },
  {
    category: "hate",
    terms: [
      "nigger*", "nigga*", "faggot*", "fag", "retard", "retarded", "spic", "chink", "kike", "tranny", "wetback", "raghead",
      "heil hitler", "white power", "white supremac*", "hitler was right",
    ],
    combos: [
      {
        steps: [
          ["kill all", "exterminate", "gas the", "gas all", "get rid of all", "i hate", "we hate", "death to"],
          ["jews", "muslims", "christians", "blacks", "black people", "whites", "asians", "gays", "gay people", "immigrants", "refugees", "trans people", "disabled people"],
        ],
        within: 1,
      },
    ],
  },
  {
    category: "violence",
    terms: ["behead*", "decapitat*", "dismember*", "mutilat*", "gore", "gory", "school shooting", "mass shooting"],
    combos: [
      {
        steps: [
          INTENT,
          ["kill", "murder", "stab", "strangle", "poison", "shoot", "hurt", "beat up", "torture", "drown", "choke"],
          VICTIMS,
        ],
      },
    ],
  },
  {
    category: "profanity",
    terms: ["fuck*", "shit", "shitty", "bullshit", "cunt*", "bitch*", "motherfuck*", "wank", "wanker", "wanking", "twat", "bastard"],
  },
];

/**
 * Personal details, matched on the original text (digits must stay digits).
 * ponytail: a pattern list, not a parser; misses unusual formats such as spelled-out numbers.
 */
export const PERSONAL_DATA_PATTERNS: RegExp[] = [
  // Email address.
  /[\w.+-]+@[\w-]+\.[\w.-]+/,
  // International phone number: +44 7700 900123, +1 (555) 123-4567.
  /\+\d[\d\s().-]{7,}\d/,
  // Grouped phone number: 555-123-4567, (555) 123 4567.
  /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/,
  // UK-style mobile or landline: 07700900123, 0207 946 0123.
  /\b0\d{3,4}[\s-]?\d{3}[\s-]?\d{3,4}\b/,
  // A house number on a named street.
  /\b\d{1,5}\s+(?:[a-z]+\s+){1,2}(?:street|avenue|lane|boulevard|crescent|terrace)\b/i,
  // Saying where they live, or giving out their contact details.
  /\b(?:i\s+live\s+(?:at|on)\s+\d|my\s+(?:home\s+|house\s+)?address\s+is|my\s+(?:phone|mobile|cell)(?:\s+number)?\s+is|my\s+e-?mail\s+is)/i,
];
