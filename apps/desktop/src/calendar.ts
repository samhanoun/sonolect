/**
 * Reads calendar files (iCalendar, .ics) as Google, Outlook, Apple and others
 * write them, to find the event a call belongs to. Only what that needs:
 * nothing is kept, and what cannot be read is left out.
 *
 * Times of a place ("civil" times) are counted as if they were UTC, so that
 * days can be added without minding summer time. `zoneOf` makes real times
 * of them at the end.
 */
import { WINDOWS_ZONES } from "./windowsZones";

export type CalendarEvent = {
  title: string;
  startMs: number;
  endMs: number;
  /** Who is invited, by name. */
  people: string[];
};

type Property = {
  name: string;
  /** No object: others can write any name into a calendar. */
  params: ReadonlyMap<string, string>;
  value: string;
};
type Component = { properties: Property[]; parts: Component[]; kind: string };
type Moment = { civil: number; zone: string | undefined; day: boolean };

const MINUTE = 60_000;
const DAY = 86_400_000;
/** A call may be recorded a little before it begins. */
const EARLY_MS = 10 * MINUTE;
/** What lasts longer is a holiday or a trip, not a call. */
const LONGEST_MS = 12 * 60 * MINUTE;
const MOST_PEOPLE = 20;
/** As long as the title of a recording and the name of a speaker may be. */
const LONGEST_TITLE = 200;
const LONGEST_NAME = 80;
/** For repeats without an end, and for rules that never match. */
const MOST_STEPS = 20_000;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function parseLine(line: string): Property | undefined {
  // Quotes may hold the signs that end a name. The "tzone://" of Exchange is
  // understood without them too.
  const head =
    /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|(?:[^";:,]|:(?=\/\/))*)(?:,(?:"[^"]*"|[^";:,]*))*)*):/.exec(
      line,
    );
  if (!head) return undefined;
  const params = new Map<string, string>();
  for (const [, name = "", value = ""] of (head[2] ?? "").matchAll(
    /;([\w-]+)=((?:"[^"]*"|[^";])*)/g,
  ))
    params.set(name.toUpperCase(), value.replace(/"/g, ""));
  return {
    name: head[1]!.toUpperCase(),
    params,
    value: line.slice(head[0].length),
  };
}

function parseComponents(text: string): Component {
  const root: Component = { kind: "", properties: [], parts: [] };
  const open = [root];
  // A file of Windows can begin with a mark for its encoding, which counts as
  // a space. A long line goes on in the next one, after a space.
  const lines = text
    .trimStart()
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/);
  for (const line of lines) {
    const property = parseLine(line);
    if (!property) continue;
    const now = open.at(-1)!;
    if (property.name === "BEGIN") {
      const part: Component = {
        kind: property.value.trim().toUpperCase(),
        properties: [],
        parts: [],
      };
      now.parts.push(part);
      open.push(part);
    } else if (property.name === "END") {
      if (open.length > 1) open.pop();
    } else now.properties.push(property);
  }
  return root;
}

const find = ({ properties }: Component, name: string) =>
  properties.find((property) => property.name === name);

const plainText = (value: string) =>
  value
    .replace(/\\([nN,;\\])/g, (_, sign: string) =>
      sign.toLowerCase() === "n" ? " " : sign,
    )
    .replace(/\s+/g, " ")
    .trim();

function parseMoments({ params, value }: Property): Moment[] {
  return value.split(",").flatMap((one) => {
    const parts = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?/.exec(
      one.trim(),
    );
    if (!parts) return [];
    const [year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0] =
      parts.slice(1, 7).map((part) => Number(part ?? 0));
    return [
      {
        civil: Date.UTC(year, month - 1, day, hour, minute, second),
        zone: parts[7] ? "UTC" : params.get("TZID"),
        day: parts[4] === undefined,
      },
    ];
  });
}

/** "PT1H30M" in milliseconds. */
function parseDuration(value: string): number | undefined {
  const parts =
    /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
      value.trim(),
    );
  if (!parts) return undefined;
  const [weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0] = parts
    .slice(1)
    .map((part) => Number(part ?? 0));
  return (
    (weeks * 7 + days) * DAY + (hours * 60 + minutes) * MINUTE + seconds * 1000
  );
}

type Rule = {
  freq: string;
  interval: number;
  count: number;
  /** As written: it is a real time for events, a civil one for days. */
  until: Moment | undefined;
  byDay: { nth: number; weekday: number }[];
  byMonthDay: number[];
  byMonth: number[];
  bySetPos: number[];
  weekStart: number;
};

function parseRule(value: string): Rule | undefined {
  const parts: Record<string, string> = Object.fromEntries(
    value
      .toUpperCase()
      .split(";")
      .map((part) => part.trim().split("=", 2)),
  );
  const numbers = (list = "") =>
    list.split(",").map(Number).filter(Number.isInteger).filter(Boolean);
  const freq = parts.FREQ ?? "";
  // Nobody has a call every hour, or on the 200th day of each year.
  if (
    !["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq) ||
    parts.BYYEARDAY ||
    parts.BYWEEKNO ||
    parts.BYHOUR ||
    parts.BYMINUTE
  )
    return undefined;
  return {
    freq,
    interval: Math.max(1, Number(parts.INTERVAL) || 1),
    count: Number(parts.COUNT) || Infinity,
    until: parts.UNTIL
      ? parseMoments({ name: "", params: new Map(), value: parts.UNTIL })[0]
      : undefined,
    byDay: (parts.BYDAY ?? "").split(",").flatMap((day) => {
      const [, nth = "", name = ""] = /^([+-]?\d*)([A-Z]{2})$/.exec(day) ?? [];
      const weekday = WEEKDAYS.indexOf(name);
      return weekday < 0 ? [] : [{ nth: Number(nth) || 0, weekday }];
    }),
    byMonthDay: numbers(parts.BYMONTHDAY),
    byMonth: numbers(parts.BYMONTH),
    bySetPos: numbers(parts.BYSETPOS),
    weekStart: Math.max(0, WEEKDAYS.indexOf(parts.WKST ?? "MO")),
  };
}

const daysIn = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** The days of a month that `rule` means, `day` if it names none. */
function daysOfMonth(rule: Rule, year: number, month: number, day: number) {
  const length = daysIn(year, month);
  const all = Array.from({ length }, (_, index) => index + 1);
  if (!rule.byDay.length && !rule.byMonthDay.length)
    return all.filter((one) => one === day);
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return all.filter((one) => {
    const weekday = (first + one - 1) % 7;
    const dayFits =
      !rule.byDay.length ||
      rule.byDay.some(
        (by) =>
          by.weekday === weekday &&
          (by.nth === 0 ||
            by.nth === Math.ceil(one / 7) ||
            by.nth === -Math.ceil((length - one + 1) / 7)),
      );
    const numberFits =
      !rule.byMonthDay.length ||
      rule.byMonthDay.some((by) => (by > 0 ? by : length + 1 + by) === one);
    return dayFits && numberFits;
  });
}

/**
 * The civil times at which something that began at `start` repeats, until
 * `last`. Those before `first` can be left out: nobody asks for them.
 */
function* repeats(
  start: number,
  rule: Rule,
  last: number,
  first = start,
): Generator<number> {
  const time = ((start % DAY) + DAY) % DAY;
  const from = new Date(start);
  const [year, month, day] = [
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate(),
  ];
  const fits = (civil: number) =>
    !rule.byMonth.length ||
    rule.byMonth.includes(new Date(civil).getUTCMonth() + 1);
  const onWeekday = (civil: number) =>
    !rule.byDay.length ||
    rule.byDay.some(({ weekday }) => weekday === new Date(civil).getUTCDay());
  const inMonth = (ofYear: number, ofMonth: number) =>
    daysOfMonth(rule, ofYear, ofMonth, day).map(
      (one) => Date.UTC(ofYear, ofMonth, one) + time,
    );
  const period = (index: number): { from: number; times: number[] } => {
    const step = index * rule.interval;
    if (rule.freq === "DAILY") {
      const civil = start + step * DAY;
      const good =
        onWeekday(civil) &&
        (!rule.byMonthDay.length ||
          rule.byMonthDay.includes(new Date(civil).getUTCDate()));
      return { from: civil, times: good ? [civil] : [] };
    }
    if (rule.freq === "WEEKLY") {
      const back = (from.getUTCDay() - rule.weekStart + 7) % 7;
      const week = start + (step * 7 - back) * DAY;
      const days = rule.byDay.length
        ? [0, 1, 2, 3, 4, 5, 6].map((one) => week + one * DAY).filter(onWeekday)
        : [week + back * DAY];
      return { from: week, times: days };
    }
    if (rule.freq === "MONTHLY") {
      const ofMonth = month + step;
      const first = new Date(Date.UTC(year, ofMonth, 1));
      return {
        from: first.getTime(),
        times: inMonth(first.getUTCFullYear(), first.getUTCMonth()),
      };
    }
    const months = rule.byMonth.length
      ? [...rule.byMonth].sort((a, b) => a - b).map((one) => one - 1)
      : [month];
    return {
      from: Date.UTC(year + step, 0, 1),
      times: months.flatMap((one) => inMonth(year + step, one)),
    };
  };
  // No need to walk through the years before, unless they are counted. The
  // longest month and year: this must not go too far.
  const length =
    { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[rule.freq]! * DAY;
  const skipped =
    rule.count === Infinity
      ? Math.max(0, Math.floor((first - start) / length / rule.interval) - 1)
      : 0;
  let given = 0;
  for (let step = 0; step < MOST_STEPS; step++) {
    const { from: begin, times } = period(skipped + step);
    if (begin > last) return;
    const good = times.filter(fits);
    const chosen = rule.bySetPos.length
      ? good.filter(
          (_, at) =>
            rule.bySetPos.includes(at + 1) ||
            rule.bySetPos.includes(at - good.length),
        )
      : good;
    for (const civil of chosen) {
      if (civil < start) continue;
      if (civil > last || ++given > rule.count) return;
      yield civil;
    }
  }
}

/** "+0530" in milliseconds. */
function parseOffset(value = ""): number {
  const [, sign, hours, minutes, seconds] =
    /^([+-])(\d\d)(\d\d)(\d\d)?$/.exec(value.trim()) ?? [];
  if (!sign) return 0;
  const size =
    (Number(hours) * 60 + Number(minutes)) * MINUTE +
    Number(seconds ?? 0) * 1000;
  return sign === "-" ? -size : size;
}

/** Gives the real time of a civil one. */
type Zone = (civil: number) => number;

/** A zone the file describes itself. Outlook gives them names of its own. */
function describedZone(component: Component): Zone {
  const phases = component.parts.map((part) => {
    const start = find(part, "DTSTART");
    return {
      // Some files begin in 1601: the rule is the same since then.
      start: (start && parseMoments(start)[0]?.civil) ?? 0,
      rule: parseRule(find(part, "RRULE")?.value ?? ""),
      dates: part.properties
        .filter(({ name }) => name === "RDATE")
        .flatMap(parseMoments)
        .map(({ civil }) => civil),
      before: parseOffset(find(part, "TZOFFSETFROM")?.value),
      after: parseOffset(find(part, "TZOFFSETTO")?.value),
    };
  });
  return (civil) => {
    let latest = -Infinity;
    let offset = phases[0]?.before ?? 0;
    for (const { start, rule, dates, after } of phases) {
      const last = Math.min(civil, rule?.until?.civil ?? Infinity);
      // Only the last change counts: no need to begin in 1601.
      const near = last - 2 * 366 * DAY;
      for (const begin of [
        start,
        ...dates,
        ...(rule ? repeats(start, rule, last, near) : []),
      ])
        if (begin <= civil && begin > latest) {
          latest = begin;
          offset = after;
        }
    }
    return civil - offset;
  };
}

/** A zone the computer knows, by its name ("Europe/Paris"). */
function knownZone(name: string | undefined): Zone | undefined {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-US", {
      ...(name ? { timeZone: name } : {}),
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
  } catch {
    return undefined;
  }
  const civilAt = (real: number) => {
    const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
    for (const { type, value } of format.formatToParts(real))
      parts[type] = value;
    return Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
  };
  return (civil) => {
    // The second look is for the hours around a change of the clock.
    const guess = civil - (civilAt(civil) - civil);
    return guess - (civilAt(guess) - civil);
  };
}

/** For a name that says nothing. What is no number is no time of an event. */
const UNKNOWN_ZONE: Zone = () => NaN;

const isAddress = (name: string) => name.includes("@") && !/\s/.test(name);

function peopleOf(event: Component): string[] {
  const names = event.properties
    .filter(
      ({ name, params }) =>
        (name === "ATTENDEE" || name === "ORGANIZER") &&
        !["ROOM", "RESOURCE", "GROUP"].includes(
          (params.get("CUTYPE") ?? "").toUpperCase(),
        ) &&
        (params.get("PARTSTAT") ?? "").toUpperCase() !== "DECLINED",
    )
    .map(({ params }) =>
      plainText(params.get("CN") ?? "").slice(0, LONGEST_NAME),
    )
    .filter((name) => name && !isAddress(name));
  return [...new Set(names)].slice(0, MOST_PEOPLE);
}

/**
 * The events of a calendar that a call at `nowMs` can belong to: those going
 * on, and those that begin within ten minutes. The closest beginning first.
 * An event without a title gives none: nothing is invented for it. Whoever
 * writes the calendar decides how long this takes: see `calendarReader.ts`.
 */
export function eventsAt(text: string, nowMs: number): CalendarEvent[] {
  const calendars = parseComponents(text).parts.filter(
    ({ kind }) => kind === "VCALENDAR",
  );
  const here = knownZone(undefined)!;
  // A civil time is at most some hours away from the real one. What is further
  // away changes nothing, and years of it take their time.
  const isNear = ({ civil }: Moment) =>
    Math.abs(civil - nowMs) < LONGEST_MS + 2 * DAY;
  const found = new Map<string, CalendarEvent>();
  for (const { parts } of calendars) {
    const zones = new Map<string, Zone>();
    for (const part of parts)
      if (part.kind === "VTIMEZONE" && part.parts.length)
        zones.set(
          plainText(find(part, "TZID")?.value ?? ""),
          describedZone(part),
        );
    const zoneOf = (written: string | undefined): Zone => {
      const name = plainText(written ?? "");
      if (!name) return here;
      const zone =
        zones.get(name) ??
        knownZone(WINDOWS_ZONES.get(name) ?? name) ??
        UNKNOWN_ZONE;
      zones.set(name, zone);
      return zone;
    };
    const real = ({ civil, zone }: Moment) => zoneOf(zone)(civil);

    const events = parts.filter(({ kind }) => kind === "VEVENT");
    const id = (event: Component) => find(event, "UID")?.value ?? "";
    // One date of a series that was moved or cancelled is an event of its own.
    const changed = new Map<string, Set<number>>();
    for (const event of events) {
      const which = find(event, "RECURRENCE-ID");
      if (!which) continue;
      const dates = changed.get(id(event)) ?? new Set();
      for (const moment of parseMoments(which).filter(isNear))
        dates.add(real(moment));
      changed.set(id(event), dates);
    }

    for (const event of events) {
      const startsAt = find(event, "DTSTART");
      const start = startsAt && parseMoments(startsAt)[0];
      const status = find(event, "STATUS")?.value.trim().toUpperCase();
      const title = plainText(find(event, "SUMMARY")?.value ?? "")
        .slice(0, LONGEST_TITLE)
        .trim();
      if (!title || !start || start.day || status === "CANCELLED") continue;
      // Most events of a calendar are long over: no need to look closer.
      const again = ["RRULE", "RDATE"].some((name) => find(event, name));
      if (!again && !isNear(start)) continue;
      const endsAt = find(event, "DTEND");
      const end = endsAt && parseMoments(endsAt)[0];
      const length = end
        ? real(end) - real(start)
        : parseDuration(find(event, "DURATION")?.value ?? "");
      if (!length || length < 0 || length > LONGEST_MS) continue;

      const single = Boolean(find(event, "RECURRENCE-ID"));
      const rule = single
        ? undefined
        : parseRule(find(event, "RRULE")?.value ?? "");
      const left = new Set(
        event.properties
          .filter(({ name }) => name === "EXDATE")
          .flatMap(parseMoments)
          .filter(isNear)
          .map(real),
      );
      if (!single)
        for (const date of changed.get(id(event)) ?? []) left.add(date);
      const until = rule?.until;
      const lastReal =
        until === undefined
          ? Infinity
          : until.day
            ? zoneOf(start.zone)(until.civil + DAY - 1)
            : real({ ...until, zone: until.zone ?? start.zone });
      const civils = rule
        ? repeats(start.civil, rule, nowMs + DAY, nowMs - LONGEST_MS - DAY)
        : [start.civil];
      const extra = event.properties
        .filter(({ name }) => name === "RDATE")
        .flatMap(parseMoments)
        .filter(isNear);
      const starts = new Set(extra.map(real));
      for (const civil of civils)
        if (civil > nowMs - LONGEST_MS - DAY)
          starts.add(zoneOf(start.zone)(civil));
      for (const startMs of starts) {
        const endMs = startMs + length;
        // A time that nobody knows does not fit either: no title is better
        // than the one of another meeting.
        const fits = startMs <= nowMs + EARLY_MS && endMs > nowMs;
        if (!fits) continue;
        if (startMs > lastReal || left.has(startMs)) continue;
        // Some calendars hold the same event twice.
        const key = `${startMs} ${endMs} ${title}`;
        if (!found.has(key))
          found.set(key, { title, startMs, endMs, people: peopleOf(event) });
      }
    }
  }
  const away = ({ startMs }: CalendarEvent) => Math.abs(startMs - nowMs);
  return [...found.values()].sort((a, b) => away(a) - away(b));
}
