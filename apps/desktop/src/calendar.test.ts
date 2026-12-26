import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { eventsAt } from "./calendar";
import { WINDOWS_ZONES } from "./windowsZones";

const at = (iso: string) => Date.parse(iso);
const file = (...lines: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...lines, "END:VCALENDAR", ""].join(
    "\r\n",
  );
const event = (...lines: string[]) => [
  "BEGIN:VEVENT",
  "UID:1@example.com",
  ...lines,
  "END:VEVENT",
];
const titles = (text: string, iso: string) =>
  eventsAt(text, at(iso)).map(({ title }) => title);
const PARIS = "TZID=Europe/Paris";

describe("the event of a calendar that a call belongs to", () => {
  it("is found shortly before it begins and until it ends", () => {
    const text = file(
      ...event(
        "DTSTART:20261119T090000Z",
        "DTEND:20261119T093000Z",
        "SUMMARY:Plan of the week",
      ),
    );
    assert.deepEqual(titles(text, "2026-11-19T08:49:00Z"), []);
    assert.deepEqual(titles(text, "2026-11-19T08:51:00Z"), [
      "Plan of the week",
    ]);
    assert.deepEqual(titles(text, "2026-11-19T09:29:00Z"), [
      "Plan of the week",
    ]);
    assert.deepEqual(titles(text, "2026-11-19T09:30:00Z"), []);
    assert.deepEqual(eventsAt(text, at("2026-11-19T09:00:00Z")), [
      {
        title: "Plan of the week",
        startMs: at("2026-11-19T09:00:00Z"),
        endMs: at("2026-11-19T09:30:00Z"),
        people: [],
      },
    ]);
  });

  it("keeps its time of the day over summer time, week after week", () => {
    // As Google writes it.
    const text = file(
      ...event(
        `DTSTART;${PARIS}:20260914T100000`,
        `DTEND;${PARIS}:20260914T103000`,
        "RRULE:FREQ=WEEKLY;BYDAY=MO,TH",
        "SUMMARY:Stand-up",
      ),
    );
    assert.deepEqual(titles(text, "2026-10-22T08:05:00Z"), ["Stand-up"]);
    assert.deepEqual(titles(text, "2026-10-26T08:05:00Z"), []);
    assert.deepEqual(titles(text, "2026-10-26T09:05:00Z"), ["Stand-up"]);
    assert.deepEqual(titles(text, "2026-10-27T09:05:00Z"), [], "a Tuesday");
    assert.deepEqual(titles(text, "2026-09-10T08:05:00Z"), [], "before it all");
  });

  it("understands the zones that Outlook describes itself", () => {
    const text = file(
      "BEGIN:VTIMEZONE",
      "TZID:Romance Standard Time",
      "BEGIN:STANDARD",
      "DTSTART:16010101T030000",
      "TZOFFSETFROM:+0200",
      "TZOFFSETTO:+0100",
      "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10",
      "END:STANDARD",
      "BEGIN:DAYLIGHT",
      "DTSTART:16010101T020000",
      "TZOFFSETFROM:+0100",
      "TZOFFSETTO:+0200",
      "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3",
      "END:DAYLIGHT",
      "END:VTIMEZONE",
      ...event(
        'DTSTART;TZID="Romance Standard Time":20260105T140000',
        "DTEND;TZID=Romance Standard Time:20260105T150000",
        "RRULE:FREQ=DAILY",
        "SUMMARY;LANGUAGE=fr:Point du jour",
      ),
    );
    assert.deepEqual(titles(text, "2026-02-10T13:10:00Z"), ["Point du jour"]);
    assert.deepEqual(titles(text, "2026-02-10T12:10:00Z"), []);
    assert.deepEqual(titles(text, "2026-07-10T12:10:00Z"), ["Point du jour"]);
    assert.deepEqual(titles(text, "2026-07-10T13:10:00Z"), []);
    assert.deepEqual(titles(text, "2026-11-10T13:10:00Z"), ["Point du jour"]);
  });

  /** At nine, in a zone that is written like this. */
  const inZone = (tzid: string, end = `DTEND;TZID=${tzid}:20261119T093000`) =>
    event(`DTSTART;TZID=${tzid}:20261119T090000`, end, "SUMMARY:Plan");

  it("knows the zones of Windows, also when the file does not describe them", () => {
    // Two of them: this computer is in one of the zones at most.
    const tokyo = file(...inZone("Tokyo Standard Time"));
    assert.deepEqual(titles(tokyo, "2026-11-19T00:02:00Z"), ["Plan"]);
    const pacific = file(...inZone('"Pacific Standard Time"'));
    assert.deepEqual(titles(pacific, "2026-11-19T17:02:00Z"), ["Plan"]);
    for (const name of ["tzone://Microsoft/Utc", '"tzone://Microsoft/Utc"'])
      assert.deepEqual(
        titles(file(...inZone(name)), "2026-11-19T09:02:00Z"),
        ["Plan"],
        name,
      );
    for (const place of WINDOWS_ZONES.values())
      assert.doesNotThrow(
        () => new Intl.DateTimeFormat("en", { timeZone: place }),
        place,
      );
  });

  it("finds a described zone whose name has commas", () => {
    const text = file(
      "BEGIN:VTIMEZONE",
      "TZID:(UTC+09:00) Osaka\\, Sapporo\\, Tokyo",
      "BEGIN:STANDARD",
      "DTSTART:16010101T000000",
      "TZOFFSETFROM:+0900",
      "TZOFFSETTO:+0900",
      "END:STANDARD",
      "END:VTIMEZONE",
      ...inZone('"(UTC+09:00) Osaka, Sapporo, Tokyo"'),
    );
    assert.deepEqual(titles(text, "2026-11-19T00:02:00Z"), ["Plan"]);
  });

  it("leaves out an event whose zone nobody knows", () => {
    // It is not taken for one of this computer.
    const here = new Date(2026, 10, 19, 9, 5).getTime();
    for (const text of [
      file(...inZone("Customized Time Zone")),
      file(...inZone("Customized Time Zone", "DURATION:PT30M")),
      file(...inZone("Customized Time Zone", "DTEND:20261119T093000")),
      // Names that every object of JavaScript has.
      file(...inZone("constructor")),
      file(...inZone("__proto__")),
    ])
      assert.deepEqual(eventsAt(text, here), []);
  });

  it("knows about moved, cancelled and left out dates of a series", () => {
    const text = file(
      ...event(
        `DTSTART;${PARIS}:20261102T090000`,
        `DTEND;${PARIS}:20261102T093000`,
        "RRULE:FREQ=DAILY",
        `EXDATE;${PARIS}:20261103T090000,20261104T090000`,
        "SUMMARY:Daily",
      ),
      ...event(
        `RECURRENCE-ID;${PARIS}:20261105T090000`,
        `DTSTART;${PARIS}:20261105T140000`,
        `DTEND;${PARIS}:20261105T143000`,
        "SUMMARY:Daily\\, later",
      ),
      ...event(
        `RECURRENCE-ID;${PARIS}:20261106T090000`,
        `DTSTART;${PARIS}:20261106T090000`,
        `DTEND;${PARIS}:20261106T093000`,
        "STATUS:CANCELLED",
        "SUMMARY:Daily",
      ),
    );
    const morning = (day: number) => titles(text, `2026-11-0${day}T08:05:00Z`);
    assert.deepEqual([2, 3, 4, 5, 6, 7].map(morning), [
      ["Daily"],
      [],
      [],
      [],
      [],
      ["Daily"],
    ]);
    assert.deepEqual(titles(text, "2026-11-05T13:05:00Z"), ["Daily, later"]);
  });

  it("follows the rules of months and years, and their ends", () => {
    const on = (rule: string, days: string[]) => {
      const text = file(
        ...event(
          "DTSTART:20260130T100000Z",
          "DURATION:PT45M",
          `RRULE:${rule}`,
          "SUMMARY:x",
        ),
      );
      return days.filter((day) => titles(text, `${day}T10:40:00Z`).length);
    };
    const check = (rule: string, yes: string[], no: string[]) =>
      assert.deepEqual(on(rule, [...yes, ...no]), yes, rule);
    // The 30th: not in February.
    check(
      "FREQ=MONTHLY",
      ["2026-01-30", "2026-03-30"],
      ["2026-02-28", "2026-03-02"],
    );
    check(
      "FREQ=MONTHLY;BYDAY=2TU",
      ["2026-02-10", "2026-03-10"],
      ["2026-02-17", "2026-02-03"],
    );
    check(
      "FREQ=MONTHLY;BYDAY=-1FR",
      ["2026-02-27", "2026-05-29"],
      ["2026-02-20"],
    );
    check(
      "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
      ["2026-02-27", "2026-03-31"],
      ["2026-02-26", "2026-03-30"],
    );
    check(
      "FREQ=MONTHLY;BYMONTHDAY=-1;INTERVAL=2",
      ["2026-03-31", "2026-05-31"],
      ["2026-02-28", "2026-04-30"],
    );
    check("FREQ=YEARLY", ["2027-01-30"], ["2026-02-28"]);
    check(
      "FREQ=WEEKLY;INTERVAL=2",
      ["2026-02-13", "2026-02-27"],
      ["2026-02-06"],
    );
    check("FREQ=DAILY;COUNT=3", ["2026-02-01"], ["2026-02-02"]);
    check("FREQ=DAILY;UNTIL=20260203T100000Z", ["2026-02-03"], ["2026-02-04"]);
    check("FREQ=DAILY;UNTIL=20260203", ["2026-02-03"], ["2026-02-04"]);
  });

  it("keeps the rhythm of a series that began long ago", () => {
    const on = (start: string, rule: string, day: string) =>
      titles(
        file(
          ...event(
            `DTSTART:${start}T100000Z`,
            "DURATION:PT45M",
            `RRULE:FREQ=${rule}`,
            "SUMMARY:x",
          ),
        ),
        `${day}T10:40:00Z`,
      ).length === 1;
    // Every fifth month: January and June of 2026, which has no 31st.
    assert.ok(on("20010131", "MONTHLY;INTERVAL=5", "2026-01-31"));
    assert.ok(!on("20010131", "MONTHLY;INTERVAL=5", "2026-03-31"));
    assert.ok(on("20010130", "MONTHLY;INTERVAL=5", "2026-06-30"));
    assert.ok(on("20000229", "YEARLY;INTERVAL=4", "2028-02-29"));
    assert.ok(!on("20000229", "YEARLY;INTERVAL=4", "2027-02-28"));
    assert.ok(on("16010105", "YEARLY;BYMONTH=11;BYDAY=3TH", "2026-11-19"));
  });

  it("names the people who are invited, without rooms and addresses", () => {
    const text = file(
      ...event(
        "DTSTART:20261119T090000Z",
        "DTEND:20261119T100000Z",
        "SUMMARY:Review",
        "ORGANIZER;CN=Ada Lovelace:mailto:ada@example.com",
        "ATTENDEE;CN=Ada Lovelace;PARTSTAT=ACCEPTED:mailto:ada@example.com",
        'ATTENDEE;ROLE=REQ-PARTICIPANT;CN="Hopper, Gra',
        ' ce";RSVP=TRUE:mailto:grace@example.com',
        "ATTENDEE;PARTSTAT=DECLINED;CN=Alan Turing:mailto:alan@example.com",
        "ATTENDEE;CUTYPE=ROOM;CN=Room 4:mailto:room4@example.com",
        "ATTENDEE;CN=kay@example.com:mailto:kay@example.com",
      ),
    );
    assert.deepEqual(eventsAt(text, at("2026-11-19T09:00:00Z"))[0]?.people, [
      "Ada Lovelace",
      "Hopper, Grace",
    ]);
  });

  it("puts the closest beginning first, and leaves out whole days", () => {
    const text = file(
      ...event(
        "DTSTART:20261119T080000Z",
        "DTEND:20261119T110000Z",
        "SUMMARY:Workshop",
      ),
      ...event(
        "DTSTART:20261119T090000Z",
        "DTEND:20261119T093000Z",
        "SUMMARY:Call",
      ),
      ...event(
        "DTSTART;VALUE=DATE:20261119",
        "DTEND;VALUE=DATE:20261120",
        "SUMMARY:Birthday",
      ),
      ...event(
        "DTSTART:20261116T080000Z",
        "DTEND:20261121T170000Z",
        "SUMMARY:Trip",
      ),
    );
    assert.deepEqual(titles(text, "2026-11-19T08:55:00Z"), [
      "Call",
      "Workshop",
    ]);
  });

  it("invents no title, and names an event once", () => {
    const now = at("2026-11-19T09:00:00Z");
    const time = ["DTSTART:20261119T090000Z", "DTEND:20261119T093000Z"];
    const named = event(...time, "SUMMARY:Plan", "ATTENDEE;CN=Ada:mailto:a@b");
    const text = file(
      ...event(...time),
      ...event(...time, "SUMMARY: \\n "),
      ...named,
      ...named,
      ...event(...time, `SUMMARY:${"long ".repeat(100)}`),
    );
    const found = eventsAt(text, now);
    assert.deepEqual(found.map(({ title }) => title).sort(), [
      "Plan",
      "long ".repeat(40).trim(),
    ]);
  });

  it("takes a time without a zone as one of this computer", () => {
    const now = new Date(2026, 10, 19, 9, 5).getTime();
    const text = file(
      ...event(
        "DTSTART:20261119T090000",
        "DTEND:20261119T100000",
        "SUMMARY:Here",
      ),
    );
    assert.equal(eventsAt(text, now)[0]?.title, "Here");
  });

  it("reads a file that begins with a mark for its encoding", () => {
    const text = file(
      ...event("DTSTART:20261119T090000Z", "DURATION:PT30M", "SUMMARY:Plan"),
    );
    for (const start of ["\ufeff", "\r\n", "\ufeff \n"])
      assert.deepEqual(titles(start + text, "2026-11-19T09:00:00Z"), ["Plan"]);
  });

  it("finds nothing in what is no calendar, or a damaged one", () => {
    const now = at("2026-11-19T09:00:00Z");
    for (const text of [
      "",
      "<html>Sign in</html>",
      "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:",
      file("END:VEVENT", "END:VEVENT", "DTSTART:20261119T090000Z"),
      file(...event("DTSTART:nonsense", "DURATION:PT1H", "SUMMARY:x")),
      file(
        ...event(
          "DTSTART:20261119T090000Z",
          "DTEND:20261119T080000Z",
          "SUMMARY:ends before it begins",
        ),
      ),
    ])
      assert.deepEqual(eventsAt(text, now), []);
    // A rule that never matches ends all the same.
    const never = "RRULE:FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30";
    const text = file(
      ...event("DTSTART:20200101T090000Z", "DURATION:PT1H", never),
    );
    assert.deepEqual(eventsAt(text, now), []);
  });

  it("reads a large calendar in a moment", () => {
    const many = Array.from({ length: 5000 }, (_, index) =>
      event(
        `DTSTART;${PARIS}:20${10 + (index % 16)}0302T090000`,
        `DTEND;${PARIS}:20${10 + (index % 16)}0302T093000`,
        ...(index % 20 ? [] : ["RRULE:FREQ=WEEKLY;BYDAY=TH"]),
        `SUMMARY:Event ${index}`,
      ),
    ).flat();
    const begin = performance.now();
    assert.equal(titles(file(...many), "2026-11-19T08:10:00Z").length, 250);
    const took = performance.now() - begin;
    assert.ok(took < 3000, `${took} ms`);
  });

  it("does not walk through a thousand years", () => {
    const old = ["MONTHLY", "YEARLY"].flatMap((freq) =>
      Array.from({ length: 100 }, (_, index) =>
        event(
          "DTSTART:10000101T090000Z",
          "DURATION:PT1H",
          `RRULE:FREQ=${freq};BYDAY=MO,TU,WE,TH,FR`,
          `SUMMARY:Event ${freq} ${index}`,
        ),
      ),
    );
    const begin = performance.now();
    const found = titles(file(...old.flat()), "2026-01-01T09:10:00Z");
    assert.equal(found.length, 200);
    const took = performance.now() - begin;
    assert.ok(took < 2000, `${took} ms`);
  });
});
