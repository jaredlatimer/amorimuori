// Private event packages, all priced per guest. The public /events page, the
// inquiry email and the admin Events inbox all read these, so a price change
// here shows up everywhere at once.

export type EventPackageId = "classico" | "amori" | "gran_festa" | "celebrazione";

export interface EventPackage {
  id: EventPackageId;
  name: string;
  perGuest: number; // dollars
  minimum: number; // dollars, for the whole event
  pizzasPerGuest: number; // drives the pizza count, and so the time on site
  tag?: string; // small badge on the card
  priceNote?: string; // line under the price
  includes: string[];
}

export const EVENT_PACKAGES: EventPackage[] = [
  {
    id: "classico",
    name: "Classico",
    perGuest: 22,
    minimum: 600,
    pizzasPerGuest: 1,
    includes: ["1 pizza per guest", "Choose 2 pizzas from the menu"],
  },
  {
    id: "amori",
    name: "Amori",
    perGuest: 28,
    minimum: 1000,
    pizzasPerGuest: 1.5,
    tag: "Most popular",
    includes: ["1.5 pizzas per guest", "Italian sodas (non-alcoholic)", "Choose 3, including specials"],
  },
  {
    id: "gran_festa",
    name: "Gran Festa",
    perGuest: 36,
    minimum: 1000,
    pizzasPerGuest: 1.5,
    includes: [
      "1.5 pizzas per guest",
      "Italian sodas (non-alcoholic)",
      "A simple salad",
      "Choose 4, including specials",
    ],
  },
  {
    id: "celebrazione",
    name: "Celebrazione",
    perGuest: 55,
    minimum: 1500,
    pizzasPerGuest: 1.5,
    tag: "Weddings",
    priceNote: "Tax and service included",
    includes: [
      "1.5 pizzas per guest",
      "Italian sodas (non-alcoholic)",
      "Two side salads",
      "Dessert",
      "A tasting for the couple",
      "Choose 4, including specials",
    ],
  },
];

/** Half the total holds the date. */
export const DEPOSIT_SHARE = 0.5;

/** Gluten free pizzas bake in their own separate oven, so they cost a little more at events. */
export const GLUTEN_FREE_EXTRA = 3;

/** The lowest minimum of any package, for "minimums start at" copy. */
export const LOWEST_MINIMUM = Math.min(...EVENT_PACKAGES.map((p) => p.minimum));

export function findPackage(id: string | null | undefined): EventPackage | undefined {
  return EVENT_PACKAGES.find((p) => p.id === id);
}

export function money(dollars: number): string {
  return `$${Math.round(dollars).toLocaleString("en-US")}`;
}

export interface EventEstimate {
  guests: number;
  raw: number; // guests × per-guest price
  total: number; // raw, or the minimum if that is higher
  deposit: number;
  underMinimum: boolean;
}

export function estimateEvent(pkg: EventPackage, guests: number): EventEstimate {
  const raw = guests * pkg.perGuest;
  const underMinimum = raw < pkg.minimum;
  const total = underMinimum ? pkg.minimum : raw;
  return { guests, raw, total, deposit: Math.round(total * DEPOSIT_SHARE), underMinimum };
}

/**
 * The math as one plain sentence, e.g.
 * "50 guests × $28 = $1,400. Deposit to hold the date: half, so $700."
 */
export function explainEstimate(pkg: EventPackage, guests: number): string {
  const e = estimateEvent(pkg, guests);
  const product = `${guests} guests × ${money(pkg.perGuest)} = ${money(e.raw)}`;
  const deposit = `Deposit to hold the date: half, so ${money(e.deposit)}.`;
  return e.underMinimum
    ? `${product}, which is under the ${money(pkg.minimum)} minimum, so the event is ${money(e.total)}. ${deposit}`
    : `${product}. ${deposit}`;
}

/** The short form for admin, e.g. "50 × $28 = $1,400, deposit $700". */
export function shortEstimate(pkg: EventPackage, guests: number): string {
  const e = estimateEvent(pkg, guests);
  const product = `${guests} × ${money(pkg.perGuest)} = ${money(e.raw)}`;
  return e.underMinimum
    ? `${product}, under the ${money(pkg.minimum)} minimum, so ${money(e.total)}, deposit ${money(e.deposit)}`
    : `${product}, deposit ${money(e.deposit)}`;
}

// ── Time on site ─────────────────────────────────────────────
// Service time grows with the guest count instead of being fixed per package.
// Two people (Jared at the bench, a cook at the oven) make and bake one pizza
// about every 4 minutes. Prep (dough, sauce, toppings) happens beforehand at
// the commissary and is counted separately, below.

/** Making and baking one pizza, with two people working. */
export const MINUTES_PER_PIZZA = 4;
/** Arrive, put up the canopy, heat the oven. A guess: change it here. */
export const SETUP_MINUTES = 60;
/** Take it all down and leave it clean. A guess: change it here. */
export const PACKUP_MINUTES = 30;

/** Prep before the event, per pizza: weighing and balling dough, prepping all toppings. A guess: change it here. */
export const PREP_MINUTES_PER_PIZZA = 3;

export interface EventTime {
  pizzas: number; // guests × pizzas per guest, rounded up
  serviceMinutes: number; // pizzas × 4
  onSiteMinutes: number; // setup + service + pack-up
  prepMinutes: number; // pizzas × prep per pizza, done before, not on site
}

export function eventTime(pkg: EventPackage, guests: number): EventTime {
  const pizzas = Math.ceil(guests * pkg.pizzasPerGuest);
  const serviceMinutes = pizzas * MINUTES_PER_PIZZA;
  return {
    pizzas,
    serviceMinutes,
    onSiteMinutes: SETUP_MINUTES + serviceMinutes + PACKUP_MINUTES,
    prepMinutes: pizzas * PREP_MINUTES_PER_PIZZA,
  };
}

/** 225 → "3 hrs 45 min", 120 → "2 hrs", 45 → "45 min". */
export function hoursAndMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  const hrs = h === 0 ? "" : h === 1 ? "1 hr" : `${h} hrs`;
  if (!m) return hrs || "0 min";
  return hrs ? `${hrs} ${m} min` : `${m} min`;
}

/** For guests, e.g. "50 guests × 1.5 pizzas = 75 pizzas. At about 4 minutes each, that's about 5 hrs of pizza service." */
export function explainServiceTime(pkg: EventPackage, guests: number): string {
  const t = eventTime(pkg, guests);
  const each = pkg.pizzasPerGuest === 1 ? "1 pizza" : `${pkg.pizzasPerGuest} pizzas`;
  return `${guests} guests × ${each} = ${t.pizzas} pizzas. At about ${MINUTES_PER_PIZZA} minutes each, that's about ${hoursAndMinutes(t.serviceMinutes)} of pizza service.`;
}

/** For admin, e.g. "75 pizzas × 4 min = 5 hrs cooking, + 1 hr setup + 30 min pack-up = 6 hrs 30 min on site". */
export function shortEventTime(pkg: EventPackage, guests: number): string {
  const t = eventTime(pkg, guests);
  return `${t.pizzas} pizzas × ${MINUTES_PER_PIZZA} min = ${hoursAndMinutes(t.serviceMinutes)} cooking, + ${hoursAndMinutes(SETUP_MINUTES)} setup + ${hoursAndMinutes(PACKUP_MINUTES)} pack-up = ${hoursAndMinutes(t.onSiteMinutes)} on site`;
}

/** For admin, e.g. "75 pizzas × 3 min = 3 hrs 45 min of prep before the event". */
export function shortPrepTime(pkg: EventPackage, guests: number): string {
  const t = eventTime(pkg, guests);
  return `${t.pizzas} pizzas × ${PREP_MINUTES_PER_PIZZA} min = ${hoursAndMinutes(t.prepMinutes)} of prep before the event`;
}

// ── Booking form choices ─────────────────────────────────────

export const EVENT_KINDS = [
  "Birthday or backyard party",
  "Office or holiday party",
  "Wedding or rehearsal dinner",
  "School or team event",
  "Something else",
] as const;

/** Stored as null in catering_inquiries.package. */
export const PACKAGE_NOT_SURE = "not_sure";

// ── Admin inbox status ───────────────────────────────────────

export type InquiryStatus = "new" | "proposal_sent" | "booked" | "lost";

// Keep in sync with the check constraint in supabase/migrations/011_events.sql
export const INQUIRY_STATUSES: { id: InquiryStatus; label: string }[] = [
  { id: "new", label: "New" },
  { id: "proposal_sent", label: "Proposal sent" },
  { id: "booked", label: "Booked" },
  { id: "lost", label: "Lost" },
];
