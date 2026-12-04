// Single source of truth for everything GiftMe sells. The site, /catalog.json, /llms.txt,
// the OpenAPI file, the MCP server and the on-site agent all read from here.
// Prices are whole MDL. Never name third-party brands in any text below.

export type Locale = "ro" | "en";
export type Text = Record<Locale, string>;

export type BoxId =
  | "GM-01"
  | "GM-02"
  | "GM-03"
  | "GM-04"
  | "GM-05"
  | "GM-06"
  | "GM-07"
  | "GM-08"
  | "GM-09"
  | "GM-10"
  | "GM-11";

export type Motif =
  | "friends"
  | "romance"
  | "corporate"
  | "creative"
  | "beauty"
  | "self"
  | "teacher"
  | "special"
  | "custom"
  | "newyear"
  | "mystery";

export type Box = {
  id: BoxId;
  /** URL segment, e.g. /cutii/gm-01/ */
  slug: string;
  name: string;
  /** Fixed price for GM-01…GM-08; for GM-09 the service fee (the gift is quoted separately). */
  price: number;
  /** GM-09 only: the gift itself is bought on request and quoted by a human. */
  custom?: true;
  tagline: Text;
  contents: Text[];
  occasions: Text[];
  /** Tags used by search_boxes and the on-site agent. */
  tags: string[];
  motif: Motif;
  /** Box photo under /public. GM-09 has none on purpose (the customer picks the gift): it keeps the illustration. */
  photo?: BoxPhoto;
  /** More photos, shown under the main one on the box page (e.g. the box open). */
  gallery?: BoxPhoto[];
  /** A longer description for the box page, under the tagline. */
  description?: Text;
  /** Accent colour of the box page (badge, button); everything else stays GiftMe red/ink. */
  accent?: string;
  /** Numbered limited edition: stock and numbers live in the database (see LimitedEdition). */
  limited?: LimitedEdition;
  /** Shown and orderable only between these Chișinău dates, inclusive (the Advent "Cutia mister"). */
  sellOn?: { from: string; until: string };
  /** A mystery box: the team picks one of these boxes for the order (shown in the admin). */
  mystery?: { choices: BoxId[] };
};

export type LimitedEdition = {
  /** How many numbered boxes exist (Nr. 01/50 … 50/50). The database holds the live stock. */
  total: number;
  /** Last day to order, inclusive, Chișinău time (until 23:59), or until the stock runs out. */
  ordersUntil: string;
  /** Latest delivery date (inclusive): an order with this box must be delivered by then. */
  deliverBy?: string;
};

export type BoxPhoto = {
  /** Path under /public. */
  src: string;
  /** Pixel size of the file: next/image needs it and catalog.json publishes it. */
  width: number;
  height: number;
  /** Describes what is in the photo. No third-party brand names, even if a label shows one. */
  alt: Text;
  /** CSS object-position when the photo is cropped into a frame (cards), e.g. "50% 60%". */
  focus?: string;
};

export const SITE = {
  url: "https://www.giftme.site",
  name: "GiftMe!",
  legalName: "FE GiftMe SRL",
  slogan: { ro: "Gândit pentru tine", en: "Made with you in mind" } satisfies Text,
  email: "fe.giftme@gmail.com",
  phoneDisplay: "068 951 000",
  phoneIntl: "+37368951000",
  currency: "MDL",
  /** Shown as icon + @handle only; platform names never appear in the copy. */
  social: [
    { id: "instagram", handle: "@giftme.md", url: "https://www.instagram.com/giftme.md/" },
    { id: "tiktok", handle: "@fe.giftme.md", url: "https://www.tiktok.com/@fe.giftme.md" },
    { id: "facebook", handle: "@FE.giftme.SRL.md", url: "https://www.facebook.com/FE.giftme.SRL.md" },
  ],
} as const;

/** Included in every box, GM-01…GM-09. */
export const EVERY_BOX_INCLUDES: Text[] = [
  { ro: "Cutie personalizată", en: "Personalized box" },
  { ro: "Felicitare scrisă de mână", en: "Handwritten postcard" },
  {
    ro: "Etichete „De ce am ales asta pentru tine”",
    en: "“Why I chose this for you” labels",
  },
  {
    ro: "Cod QR spre mesajul tău audio/video (gratuit)",
    en: "QR code linking to your audio/video message (free)",
  },
];

export const BOXES: Box[] = [
  {
    id: "GM-01",
    slug: "gm-01",
    name: "BOX F-R-I-E-N-D-S",
    price: 440,
    tagline: {
      ro: "Pentru prietenii cu care ai râs până la lacrimi.",
      en: "For the friends you've laughed with until you cried.",
    },
    contents: [
      { ro: "Ciocolată artizanală (100 g)", en: "Artisan chocolate (100 g)" },
      { ro: "Gustări", en: "Snacks" },
      { ro: "Album foto", en: "Photo album" },
      { ro: "Joc de cărți „Adevăr sau provocare”", en: "Truth-or-Dare card game" },
      { ro: "Capsula FE GiftMe", en: "FE GiftMe capsule" },
    ],
    occasions: [
      { ro: "Prieteni", en: "Friends" },
      { ro: "Absolvire", en: "Graduation" },
      { ro: "Zi de naștere", en: "Birthday" },
    ],
    tags: ["friends", "graduation", "birthday", "fun", "memories"],
    motif: "friends",
    photo: {
      src: "/img/cutii/gm-01.jpg",
      width: 595,
      height: 358,
      alt: {
        ro: "Cutia roșie BOX F-R-I-E-N-D-S deschisă, cu ciocolată cu alune, gustări, albume, o clachetă de film „Senior Year” și jocul de cărți „Adevăr sau provocare”.",
        en: "The red BOX F-R-I-E-N-D-S open, with hazelnut chocolate, snacks, albums, a “Senior Year” film clapperboard and the Truth-or-Dare card game.",
      },
    },
  },
  {
    id: "GM-02",
    slug: "gm-02",
    name: "BOX ROMANCE",
    price: 580,
    tagline: {
      ro: "O seară doar a voastră: pictați, ascultați, aprindeți o lumânare făcută de voi.",
      en: "An evening just for you two: paint, listen, light a candle you made yourselves.",
    },
    contents: [
      { ro: "Kit de pictat un tablou împreună", en: "Paint-a-picture-together kit" },
      { ro: "Cutie muzicală cu playlist", en: "Music box with a playlist" },
      { ro: "Kit de făcut lumânări", en: "Candle-making kit" },
    ],
    occasions: [
      { ro: "Aniversare de cuplu", en: "Couple anniversary" },
      { ro: "Ziua îndrăgostiților", en: "Valentine's Day" },
      { ro: "Surpriză romantică", en: "Romantic surprise" },
    ],
    tags: ["romance", "couple", "anniversary", "valentine", "love", "experience"],
    motif: "romance",
    photo: {
      src: "/img/cutii/gm-02.jpg",
      width: 592,
      height: 396,
      alt: {
        ro: "Cutia roșie BOX ROMANCE deschisă, cu kitul de făcut lumânări, tuburi de vopsea și pensule, o plachetă muzicală cu fotografia unui cuplu și două lumânări în formă de inimă.",
        en: "The red BOX ROMANCE open, with the candle-making kit, paint tubes and brushes, a music plaque with a couple's photo and two heart-shaped candles.",
      },
    },
  },
  {
    id: "GM-03",
    slug: "gm-03",
    name: "BOX CORPORATE",
    price: 500,
    tagline: {
      ro: "Un „mulțumim” elegant pentru colegi, parteneri și echipă.",
      en: "An elegant “thank you” for colleagues, partners and teams.",
    },
    contents: [
      { ro: "Ceai premium", en: "Premium tea" },
      { ro: "Gustări", en: "Snacks" },
      { ro: "Cană personalizată", en: "Personalized mug" },
      { ro: "Joc anti-stres", en: "Anti-stress game" },
      { ro: "Pix metalic personalizat", en: "Personalized metal pen" },
    ],
    occasions: [
      { ro: "Colegi", en: "Colleagues" },
      { ro: "Parteneri de afaceri", en: "Business partners" },
      { ro: "Evenimente de echipă", en: "Team events" },
    ],
    tags: ["corporate", "colleagues", "business", "team", "thank-you", "office"],
    motif: "corporate",
    photo: {
      src: "/img/cutii/gm-03.jpg",
      width: 1024,
      height: 1024,
      alt: {
        ro: "Cutia roșie BOX CORPORATE pe un birou, cu o cană albă, ceai într-o cutie metalică, un infuzor, un pix metalic, trei pungi cu nuci și semințe, bile anti-stres și un puzzle din lemn.",
        en: "The red BOX CORPORATE on a desk, with a white mug, tea in a metal tin, an infuser, a metal pen, three bags of nuts and seeds, stress balls and a wooden puzzle.",
      },
    },
  },
  {
    id: "GM-04",
    slug: "gm-04",
    name: "BOX CREATIVE",
    price: 560,
    tagline: {
      ro: "Pentru mâinile care nu stau locului și mintea plină de idei.",
      en: "For restless hands and a head full of ideas.",
    },
    contents: [
      { ro: "Set de construcție cu flori de sakura", en: "Sakura building blocks" },
      { ro: "Kit de croșetat", en: "Crochet kit" },
      { ro: "Carte de desenat (doodle)", en: "Doodle book" },
      { ro: "Markere acrilice", en: "Acrylic markers" },
    ],
    occasions: [
      { ro: "Zi de naștere", en: "Birthday" },
      { ro: "Pentru oameni creativi", en: "For creative people" },
      { ro: "Hobby nou", en: "A new hobby" },
    ],
    tags: ["creative", "art", "hobby", "crafts", "birthday", "teen"],
    motif: "creative",
    photo: {
      src: "/img/cutii/gm-04.jpg",
      width: 594,
      height: 364,
      alt: {
        ro: "Cutia roșie BOX CREATIVE deschisă, cu un copac de sakura din piese de construcție, o carte de desenat, un set de markere acrilice și figurine croșetate.",
        en: "The red BOX CREATIVE open, with a sakura tree made of building blocks, a doodle book, a set of acrylic markers and crocheted figures.",
      },
    },
  },
  {
    id: "GM-05",
    slug: "gm-05",
    name: "BOX BEAUTY",
    price: 450,
    tagline: {
      ro: "Un mic ritual de răsfăț, cu numele ei pe el.",
      en: "A small pampering ritual, with her name on it.",
    },
    contents: [
      { ro: "Măști de față cu gel", en: "Gel face masks" },
      { ro: "Trusă de machiaj și oglindă personalizate", en: "Personalized makeup bag and mirror" },
      { ro: "Săpun natural", en: "Natural soap" },
    ],
    occasions: [
      { ro: "Zi de naștere", en: "Birthday" },
      { ro: "8 Martie", en: "Women's Day (8 March)" },
      { ro: "Răsfăț", en: "Pampering" },
    ],
    tags: ["beauty", "self-care", "pampering", "birthday", "women's day"],
    motif: "beauty",
    photo: {
      src: "/img/cutii/gm-05.jpg",
      width: 809,
      height: 503,
      alt: {
        ro: "Cutia roșie BOX BEAUTY deschisă, cu două genți de machiaj cu monogramă, o oglindă compactă gravată, măști de față, gel de duș, o bombă de baie, un scrub, un ruj și un parfum.",
        en: "The red BOX BEAUTY open, with two monogrammed makeup bags, an engraved compact mirror, face masks, shower gel, a bath bomb, a scrub, a lipstick and a perfume.",
      },
    },
  },
  {
    id: "GM-06",
    slug: "gm-06",
    name: "BOX PENTRU TINE",
    price: 570,
    tagline: {
      ro: "Pentru cineva care are nevoie de o pauză și de un „ești minunat(ă)”.",
      en: "For someone who needs a pause and a “you are wonderful”.",
    },
    contents: [
      { ro: "Ceai", en: "Tea" },
      { ro: "Bombă de baie cu lavandă", en: "Lavender bath bomb" },
      { ro: "Jurnal de self-care", en: "Self-care journal" },
      { ro: "Cărți cu afirmații", en: "Affirmation cards" },
      { ro: "Ciocolată artizanală", en: "Artisan chocolate" },
    ],
    occasions: [
      { ro: "Self-care", en: "Self-care" },
      { ro: "Încurajare", en: "Encouragement" },
      { ro: "Pentru tine însuți", en: "For yourself" },
    ],
    tags: ["self-care", "relax", "encouragement", "wellbeing", "for-me"],
    motif: "self",
    photo: {
      src: "/img/cutii/gm-06.jpg",
      width: 593,
      height: 370,
      alt: {
        ro: "Cutia roșie BOX PENTRU TINE deschisă, cu cinci cutii de ceai, ciocolată artizanală, un jurnal de self-care și cărți cu afirmații.",
        en: "The red BOX PENTRU TINE open, with five tins of tea, artisan chocolate, a self-care journal and affirmation cards.",
      },
    },
  },
  {
    id: "GM-07",
    slug: "gm-07",
    name: "BOX PROFESOR",
    price: 530,
    tagline: {
      ro: "Pentru profesorul care a crezut în tine.",
      en: "For the teacher who believed in you.",
    },
    contents: [
      { ro: "Ceai personalizat", en: "Personalized tea" },
      { ro: "Gustări", en: "Snacks" },
      { ro: "Agendă personalizată", en: "Personalized planner" },
      { ro: "Suculentă în ghiveci", en: "Potted succulent" },
      { ro: "Jurnal cu mesaj", en: "Journal with a message" },
    ],
    occasions: [
      { ro: "Ziua profesorului", en: "Teachers' Day" },
      { ro: "Sfârșit de an școlar", en: "End of the school year" },
      { ro: "Mulțumire", en: "Thank you" },
    ],
    tags: ["teacher", "school", "thank-you", "graduation", "class"],
    motif: "teacher",
    photo: {
      src: "/img/cutii/gm-07.jpg",
      width: 595,
      height: 389,
      alt: {
        ro: "Cutia roșie BOX PROFESOR deschisă, cu o agendă personalizată și pixuri, un jurnal pentru profesor, o suculentă în ghiveci cu text personalizat, gustări și pliculețe de ceai.",
        en: "The red BOX PROFESOR open, with a personalized planner and pens, a teacher's journal, a potted succulent with custom text, snacks and tea bags.",
      },
    },
  },
  {
    id: "GM-08",
    slug: "gm-08",
    name: "BOX SPECIAL",
    price: 550,
    tagline: {
      ro: "Cinci zile de numărătoare inversă, câte o surpriză pe zi.",
      en: "A five-day countdown, one surprise a day.",
    },
    contents: [
      { ro: "Numărătoare inversă de 5 zile, 5 compartimente", en: "5-day countdown, 5 compartments" },
      { ro: "Ciocolată caldă", en: "Hot chocolate" },
      { ro: "Lumânare mini", en: "Mini candle" },
      { ro: "Ciocolată artizanală", en: "Artisan chocolate" },
      { ro: "Felicitare", en: "Postcard" },
      { ro: "Ornament gravat", en: "Engraved ornament" },
    ],
    occasions: [
      { ro: "Numărătoare până la o zi importantă", en: "Countdown to a big day" },
      { ro: "Sărbători de iarnă", en: "Winter holidays" },
      { ro: "Zi de naștere", en: "Birthday" },
    ],
    tags: ["countdown", "holidays", "winter", "birthday", "surprise"],
    motif: "special",
    photo: {
      src: "/img/cutii/gm-08.jpg",
      width: 595,
      height: 381,
      alt: {
        ro: "Cutia roșie BOX SPECIAL cu cinci compartimente, „Ziua 1” până la „Ziua 5”: ciocolată caldă, o lumânare mini, ciocolată artizanală, o felicitare și un ornament gravat din lemn.",
        en: "The red BOX SPECIAL with five compartments, “Day 1” to “Day 5”: hot chocolate, a mini candle, artisan chocolate, a postcard and an engraved wooden ornament.",
      },
    },
  },
  {
    id: "GM-09",
    slug: "gm-09",
    name: "YOUR BOX",
    price: 360,
    custom: true,
    tagline: {
      ro: "Tu ne spui cadoul visat, noi îl cumpărăm, îl ambalăm și îl livrăm surpriză.",
      en: "You name the dream gift, we buy it, wrap it and deliver it as a surprise.",
    },
    contents: [
      { ro: "Cutie gravată", en: "Engraved box" },
      { ro: "Felicitare și etichete scrise de mână", en: "Handwritten postcard and labels" },
      { ro: "Mesaj audio/video prin cod QR", en: "Audio/video message via QR code" },
      {
        ro: "Livrare surpriză acasă în Chișinău (confetti inclus)",
        en: "Surprise home delivery in Chișinău (confetti included)",
      },
      {
        ro: "Cadoul ales de tine (ex. un telefon, o cheie de mașină, o bijuterie), cotat separat",
        en: "The gift you choose (e.g. a phone, a car key, jewelry), quoted separately",
      },
    ],
    occasions: [
      { ro: "Cerere în căsătorie", en: "Proposal" },
      { ro: "Cadou mare, surpriză", en: "Big surprise gift" },
      { ro: "Orice ocazie", en: "Any occasion" },
    ],
    tags: ["custom", "surprise", "own-gift", "proposal", "premium"],
    motif: "custom",
  },
  {
    id: "GM-10",
    slug: "gm-10",
    name: "BOX 2027 · AQUA EDITION",
    price: 650,
    tagline: {
      ro: "Primul tău cadou din 2027, în culoarea anului.",
      en: "Your first gift of 2027, in the colour of the year.",
    },
    description: {
      ro: "Un box pentru un început nou: tot ce-ți trebuie ca să-ți desenezi anul 2027 și să-l întâmpini cum se cuvine. Cutie aqua (culoarea anului 2027), fundă neagră GiftMe și număr unic pe capac.",
      en: "A box for a fresh start: everything you need to sketch out your 2027 and welcome it in style. An aqua box (the colour of the year 2027), a black GiftMe ribbon and a unique number on the lid.",
    },
    contents: [
      {
        ro: "Set Vision Board 2027: cartonașe cu imagini și cuvinte, stickere „2027”, washi tape, marker și ghid cu 30 de întrebări",
        en: "2027 Vision Board set: picture and word cards, “2027” stickers, washi tape, a marker and a 30-question guide",
      },
      { ro: "2 pahare de șampanie gravate „2027”", en: "2 champagne glasses engraved “2027”" },
      { ro: "Lumânare parfumată „Fresh Start”", en: "“Fresh Start” scented candle" },
      {
        ro: "Capsula timpului: plic sigilat cu ceară și cartonașe „Rezoluții 2027”, de deschis pe 31.12.2027",
        en: "Time capsule: a wax-sealed envelope and “2027 Resolutions” cards, to open on 31.12.2027",
      },
      { ro: "Bețișoare scânteietoare pentru miezul nopții", en: "Sparklers for midnight" },
      { ro: "Felicitare scrisă de mână", en: "Handwritten postcard" },
    ],
    occasions: [
      { ro: "Revelion", en: "New Year's Eve" },
      { ro: "Un început nou", en: "A fresh start" },
      { ro: "Cadou de sărbători", en: "Holiday gift" },
    ],
    tags: ["new-year", "2027", "limited-edition", "celebration", "goals", "couple", "friends", "holidays"],
    motif: "newyear",
    accent: "#85CED1",
    // Orders close on 29.12 at 23:59 so the box still arrives before New Year's Eve (by 31.12).
    limited: { total: 50, ordersUntil: "2026-12-29", deliverBy: "2026-12-31" },
    photo: {
      src: "/img/cutii/gm-10.jpg",
      width: 1200,
      height: 1607,
      focus: "50% 60%",
      alt: {
        ro: "Cutia aqua BOX 2027 · AQUA EDITION, închisă, cu fundă neagră din satin, o etichetă „2027”, inscripția „Limited Edition · Nr. 07/50” și logoul GiftMe!, lângă două pahare de șampanie și confetti argintii.",
        en: "The aqua BOX 2027 · AQUA EDITION, closed, with a black satin ribbon, a “2027” tag, the words “Limited Edition · Nr. 07/50” and the GiftMe! logo, next to two champagne glasses and silver confetti.",
      },
    },
    gallery: [
      {
        src: "/img/cutii/gm-10-deschis.jpg",
        width: 1200,
        height: 1607,
        alt: {
          ro: "BOX 2027 deschis: două pahare de șampanie gravate „2027”, lumânarea „Fresh Start”, un caiet aqua „2027”, plicul capsulei timpului sigilat cu ceară neagră, cartonașele „2027 Resolutions”, bețișoare scânteietoare legate cu fundă și o felicitare scrisă de mână.",
          en: "BOX 2027 open: two champagne glasses engraved “2027”, the “Fresh Start” candle, an aqua “2027” notebook, the time-capsule envelope sealed with black wax, the “2027 Resolutions” cards, sparklers tied with a ribbon and a handwritten postcard.",
        },
      },
    ],
  },
  {
    id: "GM-11",
    slug: "gm-11",
    name: "CUTIA MISTER",
    price: 449,
    tagline: {
      ro: "Un box întreg, ales de noi. Afli care e abia când îl deschizi.",
      en: "A whole box, picked by us. You find out which one only when you open it.",
    },
    description: {
      ro: "Doar pe 12 decembrie, în Calendarul de Advent: unul dintre boxurile ROMANCE, CREATIVE, BEAUTY sau SPECIAL (450–580 MDL), la 449 MDL. Noi alegem boxul, tu te bucuri de surpriză.",
      en: "Only on 12 December, in the Advent calendar: one of our ROMANCE, CREATIVE, BEAUTY or SPECIAL boxes (450–580 MDL), for 449 MDL. We pick the box, you enjoy the surprise.",
    },
    contents: [
      {
        ro: "Unul dintre boxurile BOX ROMANCE, BOX CREATIVE, BOX BEAUTY sau BOX SPECIAL, ales de echipa GiftMe",
        en: "One of BOX ROMANCE, BOX CREATIVE, BOX BEAUTY or BOX SPECIAL, picked by the GiftMe team",
      },
      { ro: "Ambalaj-surpriză: afli care box e abia când îl deschizi", en: "Surprise wrapping: you find out which box it is only when you open it" },
    ],
    occasions: [
      { ro: "Surpriză", en: "Surprise" },
      { ro: "Cadou de sărbători", en: "Holiday gift" },
      { ro: "Schimb de cadouri", en: "Gift exchange" },
    ],
    tags: ["mystery", "surprise", "holidays", "advent", "gift-exchange"],
    motif: "mystery",
    sellOn: { from: "2026-12-12", until: "2026-12-12" },
    mystery: { choices: ["GM-02", "GM-04", "GM-05", "GM-08"] },
  },
];

export const CUSTOM_BOX_ID: BoxId = "GM-09";

/** Earliest delivery, in days from today, for one box. */
export const boxMinLeadDays = (box: Box): number =>
  box.custom ? RULES.custom.minLeadDays : RULES.delivery.minLeadDays;

/** A YYYY-MM-DD rule date in words: "27 iunie 2027" / "27 June 2027". */
export const ruleDate = (iso: string, lang: Locale) =>
  new Intl.DateTimeFormat(lang === "ro" ? "ro-RO" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

export function getBox(id: string): Box | undefined {
  const norm = id.trim().toUpperCase();
  return BOXES.find((b) => b.id === norm || b.slug.toUpperCase() === norm);
}

/** Limited-edition boxes (numbered, stock in the database). */
export const LIMITED_BOXES = (): Box[] => BOXES.filter((b) => b.limited);

/** True until box.limited.ordersUntil, inclusive (date = YYYY-MM-DD, Chișinău time). Boxes that
 *  aren't limited editions are always orderable. */
export const editionOpenOn = (box: Box, date: string) => !box.limited || date <= box.limited.ordersUntil;

/** False outside box.sellOn (the Advent "Cutia mister" exists only on its day); true for every other box. */
export const boxOnSaleOn = (box: Box, date: string) => !box.sellOn || (date >= box.sellOn.from && date <= box.sellOn.until);

/** Boxes that can still be ordered today (limited editions drop out after their last day, a box with
 *  sellOn exists only on its days). Sold-out stock is not known here: it is in the database and
 *  checked when the order is placed. */
export const orderableBoxes = (now = new Date()): Box[] =>
  BOXES.filter((b) => editionOpenOn(b, chisinauDate(now)) && boxOnSaleOn(b, chisinauDate(now)));

/** Boxes listed on the site, the catalog and for agents on this date: every box except one with
 *  sellOn outside its days (closed limited editions stay listed, shown as closed). */
export const listedBoxes = (now = new Date()): Box[] => BOXES.filter((b) => boxOnSaleOn(b, chisinauDate(now)));

/** The number printed on the box: "Nr. 07/50". */
export const editionLabel = (n: number, total: number) =>
  `Nr. ${String(n).padStart(String(total).length, "0")}/${total}`;

/** Absolute URL of the box photo for catalog.json, llms-full.txt and JSON-LD; null while there is none. */
export function boxPhotoUrl(box: Box): string | null {
  return box.photo ? `${SITE.url}${box.photo.src}` : null;
}

/** YYYY-MM-DD in Chișinău time (Europe/Chisinau). Pure, so client components can use it too. */
export function chisinauDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: RULES.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** "YYYY-MM-DDTHH:MM" in Chișinău time (24 h): compares as a string, like the Advent time windows. */
export function chisinauDateTime(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: RULES.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}`;
}

/** The next calendar day of a YYYY-MM-DD date. */
export function nextDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Business rules used by the pricing engine. Kept as data so catalog.json can publish them verbatim. */
export const RULES = {
  /** Offers valid through this date (inclusive, Chișinău time). */
  offersValidUntil: "2027-05-28",
  timeZone: "Europe/Chisinau",
  delivery: {
    fee: 60,
    /** Free delivery in Chișinău only when the subtotal AFTER discount is STRICTLY MORE than this
     *  (exactly 800 MDL still pays the fee). */
    freeOverChisinau: 800,
    /** Decision 3: 60 MDL anywhere in Moldova, never free outside Chișinău. */
    deliversOutsideChisinau: true,
    /** Delivery date window, in days from today (Chișinău time). GM-09 has its own minimum. */
    minLeadDays: 2,
    maxLeadDays: 180,
  },
  custom: {
    /** GM-09 surprise delivery (with confetti) is Chișinău only. */
    deliversOutsideChisinau: false,
    /** No handling fee on top of the human-quoted gift price. */
    handlingFee: 0,
    /** Gifts quoted above this need written approval from the coordinator. */
    maxGiftValueWithoutApproval: 5000,
    /** GM-09 needs time to quote, get paid and buy the gift: earliest delivery date. */
    minLeadDays: 5,
  },
  /** Every order is a practice-company order: no real payment or delivery. */
  simulatedOrders: true,
  /** QR messages are deleted this many days after the PASS-IT-ON code is revealed. */
  dataRetentionDaysAfterReveal: 30,
  /** Messages whose PASS-IT-ON code was never revealed are deleted on this date (Chișinău time). */
  unrevealedMessagesDeleteOn: "2027-06-27",
  /** Sanity cap per order; larger team/class orders are handled by email. */
  maxBoxesPerOrder: 100,
} as const;

export type OfferId = "DUO" | "TRIO" | "ECHIPA" | "PASS_IT_ON" | "REFERRAL" | "ADVENT" | "VOUCHER";

export type Offer = {
  id: OfferId;
  name: string;
  summary: Text;
  /** Percent off box prices, or a fixed MDL amount. */
  percent?: number;
  amount?: number;
};

export const OFFERS: Offer[] = [
  {
    id: "DUO",
    name: "DUO",
    percent: 10,
    summary: { ro: "−10% când comanzi 2 cutii.", en: "−10% when you order 2 boxes." },
  },
  {
    id: "TRIO",
    name: "TRIO",
    percent: 15,
    summary: { ro: "−15% pentru 3–9 cutii.", en: "−15% for 3–9 boxes." },
  },
  {
    id: "ECHIPA",
    name: "ECHIPĂ / CLASĂ",
    percent: 20,
    summary: {
      ro: "−20% de la 10 cutii, iar numele sau logo-ul vostru pe cutii e gratuit.",
      en: "−20% from 10 boxes, and your name or logo on the boxes is free.",
    },
  },
  {
    id: "PASS_IT_ON",
    name: "PASS-IT-ON",
    percent: 15,
    summary: {
      ro: "Cine primește cutia scanează codul QR și primește un cod unic de −15% la propria cutie, valabil 30 de zile.",
      en: "The recipient scans the QR code and gets a unique −15% code for their own box, valid for 30 days.",
    },
  },
  {
    id: "REFERRAL",
    name: "REFER A FRIEND",
    amount: 50,
    summary: {
      ro: "−50 MDL pentru tine și −50 MDL pentru prietenul tău la prima lui comandă.",
      en: "−50 MDL for you and −50 MDL for your friend on their first order.",
    },
  },
];

export const OFFER_NOTES: Text[] = [
  {
    ro: "Ofertele nu se cumulează: aplicăm automat oferta cea mai avantajoasă pentru tine.",
    en: "Offers don't stack: we automatically apply the one that saves you the most.",
  },
  {
    ro: "Livrare gratuită în Chișinău pentru comenzi de peste 800 MDL (după reducere); se combină cu orice ofertă.",
    en: "Free delivery in Chișinău for orders over 800 MDL (after discount); combines with any offer.",
  },
  {
    ro: "Ofertele sunt valabile până pe 28 mai 2027.",
    en: "Offers are valid until 28 May 2027.",
  },
];

// ---------------------------------------------------------------------------
// December Advent calendar. Each December day (Chișinău date) can have its own kind of offer; a
// date that isn't listed has no offer. To add or change a day, edit its line in ADVENT.days and
// deploy. Everything is computed on the server, in pricing.ts:
// - the day's DISCOUNT is one more "best single offer" candidate: it never stacks with DUO, TRIO,
//   ECHIPĂ, codes, credits or another Advent discount; the biggest saving wins;
// - free delivery, a gift note, a voucher or a fixed delivery date are not discounts: like free
//   delivery over 800 MDL, they come with any offer, as long as the order meets the day's
//   conditions (its boxes, requiresBox, requiresOtherBox, minBoxes, new_customer, the time window).
// The day's offer runs from 00:00 to 23:59 of its date unless `window` says otherwise.
// ---------------------------------------------------------------------------

/** The kinds of Advent offers, as the director names them. */
export type AdventType =
  | "percent"
  | "nth_item_percent"
  | "bundle_percent"
  | "free_delivery"
  | "fixed_price"
  | "gift_note"
  | "promo_code"
  | "first_orders"
  | "time_window"
  | "new_customer"
  | "issue_voucher"
  | "referral_pair"
  | "mystery_box"
  | "delivery_date_fixed";

/** The day's price offer. Percents are whole numbers; MDL amounts are whole MDL. */
export type AdventDiscount =
  /** −percent on every eligible box. */
  | { type: "percent"; percent: number }
  /** The order's n-th eligible box, the cheapest of them, gets −percent (one box per order). */
  | { type: "nth_item_percent"; n: number; percent: number }
  /** −percent on every eligible box when the order has at least minBoxes eligible boxes. */
  | { type: "bundle_percent"; minBoxes: number; percent: number }
  /** Every eligible box costs `price` (never more than its list price). */
  | { type: "fixed_price"; price: number }
  /** −percent on the eligible boxes with a code made in the admin (Advent page), valid only on the
   *  day. maxUses is the default use limit of each new code (null = no limit). */
  | { type: "promo_code"; percent: number; maxUses: number | null }
  /** Two orders of the day that name each other get −percent each, once the team confirms the pair
   *  in the admin (Advent page). */
  | { type: "referral_pair"; percent: number }
  /** −percent, and the whole day's offer, only on a customer's first order (by email and phone). */
  | { type: "new_customer"; percent: number };

/** Extra information the customer gives for a gift note (stored on the order, shown to the team). */
export type AdventFieldId = "childName" | "editionNumber" | "engravingNames";

export type AdventDay = {
  /** YYYY-MM-DD, a December date of ADVENT.year (the calendar door). */
  date: string;
  /** Shown on the door, the top bar, the box badges and to agents. */
  title: Text;
  /** The boxes the day is about ("all" = any box). Never GM-09 by name. */
  boxIds: readonly BoxId[] | "all";
  /** The order must also contain this box (20.12: the second box counts only next to a BOX ROMANCE). */
  requiresBox?: BoxId;
  /** The order must also contain a box that isn't one of boxIds (25.12). */
  requiresOtherBox?: true;
  /** At least this many eligible boxes, for everything the day gives (17.12, 22.12). */
  minBoxes?: number;
  discount?: AdventDiscount;
  /** time_window: Chișinău time "YYYY-MM-DDTHH:MM", `from` included, `until` excluded. */
  window?: { from: string; until: string };
  /** first_orders: only the first N orders of the day get the discount (a counter in the database). */
  firstOrders?: number;
  /** free_delivery, in Chișinău (ADVENT.freeDeliveryZones). secondAddress: the order may send one of
   *  its boxes to a second address in Chișinău, also free. */
  freeDelivery?: { secondAddress?: true };
  /** gift_note: no price change; the site, the confirmation email and the admin say what's added. */
  gift?: { text: Text; fields?: AdventFieldId[] };
  /** issue_voucher: after the order is confirmed, the customer gets a single-use code by email. */
  voucher?: {
    percent: number;
    boxIds: readonly BoxId[];
    /** Order dates (Chișinău) when the code works, inclusive. */
    validFrom: string;
    validUntil: string;
    /** Only for orders delivered between these dates, inclusive. */
    deliveryFrom?: string;
    deliveryUntil?: string;
  };
  /** delivery_date_fixed: orders with the day's boxes can be delivered only on this date. */
  deliveryDate?: string;
  /** mystery_box: a box sold only on this day (see Box.sellOn). */
  product?: BoxId;
  /** No offer on the site: the door shows the title and points to Instagram (24.12). */
  instagramOnly?: true;
};

/** "Din ofertă" in the director's calendar. */
const FEATURED: readonly BoxId[] = ["GM-02", "GM-04", "GM-05", "GM-06", "GM-08", "GM-10"];

export const ADVENT: {
  year: number;
  /** Advent free delivery follows the general rule: never free outside Chișinău. */
  freeDeliveryZones: readonly ("chisinau" | "moldova")[];
  days: AdventDay[];
} = {
  year: 2026,
  freeDeliveryZones: ["chisinau"],
  days: [
    { date: "2026-12-01", title: { ro: "BOX SPECIAL −20%", en: "BOX SPECIAL −20%" }, boxIds: ["GM-08"], discount: { type: "percent", percent: 20 } },
    { date: "2026-12-02", title: { ro: "BOX ROMANCE −15%", en: "BOX ROMANCE −15%" }, boxIds: ["GM-02"], discount: { type: "percent", percent: 15 } },
    { date: "2026-12-03", title: { ro: "BOX CREATIVE −10%", en: "BOX CREATIVE −10%" }, boxIds: ["GM-04"], discount: { type: "percent", percent: 10 } },
    { date: "2026-12-04", title: { ro: "BOX BEAUTY −10%", en: "BOX BEAUTY −10%" }, boxIds: ["GM-05"], discount: { type: "percent", percent: 10 } },
    {
      date: "2026-12-05",
      title: { ro: "Livrare gratuită la boxurile din ofertă", en: "Free delivery on the featured boxes" },
      boxIds: FEATURED,
      freeDelivery: {},
    },
    {
      date: "2026-12-06",
      title: { ro: "Scrisoare de la Moș Nicolae + ciocolată caldă, cadou", en: "A letter from St Nicholas + hot chocolate, on us" },
      boxIds: FEATURED,
      gift: { text: { ro: "Scrisoare de la Moș Nicolae + ciocolată caldă", en: "A letter from St Nicholas + hot chocolate" }, fields: ["childName"] },
    },
    {
      date: "2026-12-07",
      title: { ro: "Al doilea box la −40%", en: "Second box −40%" },
      boxIds: ["GM-02", "GM-04", "GM-08", "GM-10"],
      discount: { type: "nth_item_percent", n: 2, percent: 40 },
    },
    {
      date: "2026-12-08",
      title: { ro: "Comandați în pereche: −15% fiecare", en: "Order as a pair: −15% each" },
      boxIds: FEATURED,
      discount: { type: "referral_pair", percent: 15 },
    },
    {
      date: "2026-12-09",
      title: { ro: "−20% cu codul zilei", en: "−20% with today's code" },
      boxIds: ["GM-02", "GM-08", "GM-10"],
      discount: { type: "promo_code", percent: 20, maxUses: 10 },
    },
    {
      date: "2026-12-10",
      title: { ro: "BOX ROMANCE −20%, între 18:00 și 21:00", en: "BOX ROMANCE −20%, from 6 to 9 pm" },
      boxIds: ["GM-02"],
      discount: { type: "percent", percent: 20 },
      window: { from: "2026-12-10T18:00", until: "2026-12-10T21:00" },
    },
    {
      date: "2026-12-11",
      title: { ro: "Lumânare parfumată cadou la BOX BEAUTY", en: "A scented candle with BOX BEAUTY, on us" },
      boxIds: ["GM-05"],
      gift: { text: { ro: "Lumânare parfumată cadou", en: "A scented candle, on us" } },
    },
    {
      date: "2026-12-12",
      title: { ro: "Cutia mister: 449 MDL, doar azi", en: "The mystery box: 449 MDL, today only" },
      boxIds: ["GM-11"],
      product: "GM-11",
    },
    {
      date: "2026-12-13",
      title: { ro: "Al treilea box la jumătate de preț", en: "Third box at half price" },
      boxIds: FEATURED,
      discount: { type: "nth_item_percent", n: 3, percent: 50 },
    },
    {
      date: "2026-12-14",
      title: { ro: "−25% pentru primele 5 comenzi", en: "−25% for the first 5 orders" },
      boxIds: ["GM-02", "GM-08"],
      discount: { type: "percent", percent: 25 },
      firstOrders: 5,
    },
    {
      date: "2026-12-15",
      title: { ro: "−15% cu codul tău Advent", en: "−15% with your Advent code" },
      boxIds: FEATURED,
      discount: { type: "promo_code", percent: 15, maxUses: null },
    },
    {
      date: "2026-12-16",
      title: { ro: "BOX 2027: alegi numărul + gravăm numele pe pahare", en: "BOX 2027: pick your number + names engraved on the glasses" },
      boxIds: ["GM-10"],
      gift: {
        text: { ro: "Alegi numărul de pe cutie + gravura numelor pe pahare", en: "You pick the number on the box + names engraved on the glasses" },
        fields: ["editionNumber", "engravingNames"],
      },
    },
    {
      date: "2026-12-17",
      title: { ro: "2 boxuri, 2 adrese, livrare gratuită", en: "2 boxes, 2 addresses, free delivery" },
      boxIds: FEATURED,
      minBoxes: 2,
      freeDelivery: { secondAddress: true },
    },
    {
      date: "2026-12-18",
      title: { ro: "Ambalăm gratuit și un cadou adus de tine", en: "We also wrap a gift you bring, for free" },
      boxIds: "all",
      gift: { text: { ro: "Ambalăm gratuit și un cadou adus de tine", en: "We also wrap, for free, a gift you bring us" } },
    },
    { date: "2026-12-19", title: { ro: "BOX SPECIAL −19%", en: "BOX SPECIAL −19%" }, boxIds: ["GM-08"], discount: { type: "percent", percent: 19 } },
    {
      date: "2026-12-20",
      title: { ro: "BOX ROMANCE + al doilea box la −50%", en: "BOX ROMANCE + second box −50%" },
      boxIds: ["GM-02", "GM-08"],
      requiresBox: "GM-02",
      discount: { type: "nth_item_percent", n: 2, percent: 50 },
    },
    {
      date: "2026-12-21",
      title: { ro: "Lumânare cadou la BOX PENTRU TINE, 36 de ore", en: "A candle with BOX PENTRU TINE, on us, for 36 hours" },
      boxIds: ["GM-06"],
      window: { from: "2026-12-21T00:00", until: "2026-12-22T12:00" },
      gift: { text: { ro: "Lumânare cadou", en: "A candle, on us" } },
    },
    {
      date: "2026-12-22",
      title: { ro: "−10% de la 2 boxuri + felicitare comună de la familie", en: "−10% from 2 boxes + one card from the whole family" },
      boxIds: FEATURED,
      minBoxes: 2,
      discount: { type: "bundle_percent", minBoxes: 2, percent: 10 },
      gift: { text: { ro: "Felicitare comună de la familie", en: "One card from the whole family" } },
    },
    {
      date: "2026-12-23",
      title: { ro: "Comanzi azi, primești −15% pentru ianuarie", en: "Order today, get −15% for January" },
      boxIds: FEATURED,
      voucher: { percent: 15, boxIds: FEATURED, validFrom: "2027-01-01", validUntil: "2027-01-31" },
    },
    {
      date: "2026-12-24",
      title: { ro: "Giveaway pe Instagram", en: "Giveaway on Instagram" },
      boxIds: [],
      instagramOnly: true,
    },
    {
      date: "2026-12-25",
      title: { ro: "BOX 2027 −20% lângă alt box", en: "BOX 2027 −20% next to another box" },
      boxIds: ["GM-10"],
      requiresOtherBox: true,
      discount: { type: "percent", percent: 20 },
    },
    {
      date: "2026-12-26",
      title: { ro: "Orice box din ofertă la 499 MDL", en: "Any featured box for 499 MDL" },
      boxIds: ["GM-02", "GM-04", "GM-06", "GM-08", "GM-10"],
      discount: { type: "fixed_price", price: 499 },
    },
    {
      date: "2026-12-27",
      title: { ro: "Prima ta comandă: −10% + livrare gratuită", en: "Your first order: −10% + free delivery" },
      boxIds: ["GM-02", "GM-04", "GM-08", "GM-10"],
      discount: { type: "new_customer", percent: 10 },
      freeDelivery: {},
    },
    {
      date: "2026-12-28",
      title: { ro: "2 × BOX 2027: −15% la fiecare", en: "2 × BOX 2027: −15% each" },
      boxIds: ["GM-10"],
      discount: { type: "bundle_percent", minBoxes: 2, percent: 15 },
    },
    {
      date: "2026-12-29",
      title: { ro: "BOX 2027 −10% + bețișoare scânteietoare în plus", en: "BOX 2027 −10% + extra sparklers" },
      boxIds: ["GM-10"],
      discount: { type: "percent", percent: 10 },
      gift: { text: { ro: "Bețișoare scânteietoare în plus", en: "Extra sparklers" } },
    },
    {
      date: "2026-12-30",
      title: { ro: "BOX ROMANCE −10%, livrat pe 6 ianuarie", en: "BOX ROMANCE −10%, delivered on 6 January" },
      boxIds: ["GM-02"],
      discount: { type: "percent", percent: 10 },
      deliveryDate: "2027-01-06",
    },
    {
      date: "2026-12-31",
      title: { ro: "Un cod de −20% pentru Ziua Îndrăgostiților", en: "A −20% code for Valentine's Day" },
      boxIds: "all",
      voucher: { percent: 20, boxIds: ["GM-02"], validFrom: "2027-01-01", validUntil: "2027-02-14", deliveryFrom: "2027-02-10", deliveryUntil: "2027-02-14" },
    },
  ],
};

/** The day's door for this Chișinău date, if any. */
export function adventDayOn(date: string): AdventDay | undefined {
  return ADVENT.days.find((d) => d.date === date);
}

/** When the day's offer runs, Chișinău time: its `window`, or the whole day (00:00 to 24:00). */
export const adventWindow = (d: AdventDay) => d.window ?? { from: `${d.date}T00:00`, until: `${nextDate(d.date)}T00:00` };

/** The days whose offer runs at this moment (21.12's 36 hours overlap the morning of 22.12). */
export function activeAdventDays(now: Date): AdventDay[] {
  const t = chisinauDateTime(now);
  return ADVENT.days.filter((d) => {
    const w = adventWindow(d);
    return w.from <= t && t < w.until;
  });
}

/** Whether a box is one of the day's boxes. */
export const adventCovers = (d: AdventDay, boxId: string) => d.boxIds === "all" || (d.boxIds as readonly string[]).includes(boxId);

/** The kinds of offer the day combines, in the director's words (used by the site, agents and tests). */
export function adventTypes(d: AdventDay): AdventType[] {
  const t: AdventType[] = [];
  if (d.discount) t.push(d.discount.type);
  if (d.firstOrders) t.push("first_orders");
  if (d.window) t.push("time_window");
  if (d.freeDelivery) t.push("free_delivery");
  if (d.gift) t.push("gift_note");
  if (d.voucher) t.push("issue_voucher");
  if (d.deliveryDate) t.push("delivery_date_fixed");
  if (d.product) t.push("mystery_box");
  return t;
}

/** Day of the month (1–31) if this Chișinău date is in the advent December, else null. */
export function adventDayNumber(date: string | null): number | null {
  if (!date || !date.startsWith(`${ADVENT.year}-12-`)) return null;
  return Number(date.slice(8, 10));
}

/** Offer name shown in the cart, emails, admin and exports: "ADVENT 2.12". */
export const adventOfferName = (date: string) => `ADVENT ${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}`;

/** The phone key used to recognise a returning customer: its last 8 digits (068 951 000 and
 *  +373 68 951 000 are the same customer). The database computes the same key (buyer_phone_key). */
export const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-8);

// ---------------------------------------------------------------------------
// "Box Caritabil" (Christmas 2026), with CEEF. The customer pays the box at its normal price and
// ticks "Box Caritabil": the box is not delivered to them, GiftMe donates it through CEEF's
// «Cutia Speranței» campaign and adds giftMePercent of the box price from its own money (the
// customer pays nothing extra). The customer always pays the full price: no offer of any kind
// (quantity, Advent, codes, credits) applies to a donation, and delivery is free. The whole order is either a donation or not,
// so every box in a charity order must be in boxIds. After endsOn the option disappears by itself.
// ---------------------------------------------------------------------------

export const CHARITY = {
  /** Last day, inclusive, Chișinău time: the option ends on 24 December 2026 at 23:59. */
  endsOn: "2026-12-24",
  boxIds: ["GM-02", "GM-04", "GM-05", "GM-06", "GM-08"] as readonly BoxId[],
  /** GiftMe adds round(box price × quantity × percent / 100), on the boxes' list price. */
  giftMePercent: 10,
  partner: {
    id: "CEEF",
    /** A proper name: the same in both languages. */
    name: "Centrul de Excelență în Economie și Finanțe",
    logo: { src: "/partners/ceef.png", width: 1835, height: 864, alt: { ro: "Logoul CEEF", en: "CEEF logo" } },
  },
  campaign: "Cutia Speranței",
  /** The anonymous postcard when the customer leaves the message empty (in Romanian: it goes to someone here). */
  defaultCard: "De la cineva care s-a gândit la tine ❤",
  name: { ro: "Box Caritabil", en: "Charity Box" } satisfies Text,
  text: {
    checkbox: {
      ro: "Box Caritabil ❤ – donez acest box prin «Cutia Speranței» (CEEF). GiftMe adaugă +10%.",
      en: "Charity Box ❤ – I donate this box through «Cutia Speranței» (CEEF). GiftMe adds +10%.",
    },
    how: {
      ro: "Plătești boxul la prețul întreg (fără reduceri sau coduri) și nu ți se livrează ție: GiftMe îl donează prin campania «Cutia Speranței» a CEEF, celor care au nevoie, și adaugă din banii noștri încă 10% din prețul lui. Tu nu plătești nimic în plus. Livrarea e gratuită.",
      en: "You pay the box's full price (no discounts or codes) and it isn't delivered to you: GiftMe donates it through CEEF's «Cutia Speranței» campaign to people in need, and adds another 10% of its price from our own money. You pay nothing extra. Delivery is free.",
    },
    bannerTitle: { ro: "Moș Crăciun există.", en: "Santa Claus is real." },
    bannerAccent: { ro: "Moș Crăciun ești tu!", en: "Santa Claus is you!" },
    bannerText: {
      ro: "Alege un box, bifează «Box Caritabil» și noi îl donăm prin campania «Cutia Speranței» de la CEEF. GiftMe adaugă +10%.",
      en: "Pick a box, tick «Charity Box» and we donate it through CEEF's «Cutia Speranței» campaign. GiftMe adds +10%.",
    },
    bannerCta: { ro: "Vreau să donez un box", en: "I want to donate a box" },
    until: { ro: "Până pe 24 decembrie, inclusiv.", en: "Until 24 December, inclusive." },
    /** Confirmation email and thank-you page: "Mulțumim, Moș Crăciun! 🎅 Boxul tău ajunge…". */
    thanksTitle: { ro: "Mulțumim, Moș Crăciun! 🎅", en: "Thank you, Santa! 🎅" },
    thanksText: {
      ro: "Boxul tău ajunge la cineva care are nevoie, prin campania «Cutia Speranței» de la CEEF.",
      en: "Your box goes to someone in need, through CEEF's «Cutia Speranței» campaign.",
    },
  } satisfies Record<string, Text>,
} as const;

/** True until CHARITY.endsOn, inclusive (date = YYYY-MM-DD, Chișinău time). */
export const charityOpenOn = (date: string) => date <= CHARITY.endsOn;

export const isCharityBox = (boxId: string) => (CHARITY.boxIds as readonly string[]).includes(boxId.trim().toUpperCase());

/** Whether the "Box Caritabil" checkbox shows for these boxes on this Chișinău date (null = not
 *  known yet, before hydration): at least one eligible box, and the campaign still running. */
export function charityOffered(boxIds: string[], date: string | null): boolean {
  return date !== null && charityOpenOn(date) && boxIds.some(isCharityBox);
}

/** Whether an order with these boxes can be a charity order on this date: every box eligible. */
export function charityAllowed(boxIds: string[], date: string | null): boolean {
  return date !== null && charityOpenOn(date) && boxIds.length > 0 && boxIds.every(isCharityBox);
}
