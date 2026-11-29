import { describe, expect, it } from "vitest";
import { meetingListParams } from "./meetings";

const now = new Date("2030-03-10T12:00:00.000Z");

describe("meetingListParams", () => {
  it("upcoming starts now, soonest first", () => {
    expect(meetingListParams("upcoming", {}, now)).toMatchObject({ date_from: now.toISOString(), date_to: undefined, order: "asc" });
  });

  it("upcoming keeps a later From date and the To date", () => {
    expect(meetingListParams("upcoming", { from: "2030-04-01", to: "2030-04-30" }, now)).toMatchObject({ date_from: "2030-04-01", date_to: "2030-04-30" });
  });

  it("upcoming ignores a From date already passed", () => {
    expect(meetingListParams("upcoming", { from: "2030-01-01" }, now).date_from).toBe(now.toISOString());
  });

  it("past ends now, latest first, unless To is earlier", () => {
    expect(meetingListParams("past", {}, now)).toMatchObject({ date_to: now.toISOString(), order: "desc" });
    expect(meetingListParams("past", { to: "2030-02-01" }, now).date_to).toBe("2030-02-01");
    // Today's To still runs past now, so now is the end.
    expect(meetingListParams("past", { to: "2030-03-10" }, now).date_to).toBe(now.toISOString());
  });

  it("all takes the dates as given and the table's sort wins", () => {
    expect(meetingListParams("all", { from: "2030-01-01", q: "jane", status: "" }, now, "asc")).toEqual({
      q: "jane",
      status: undefined,
      meeting_type: undefined,
      date_from: "2030-01-01",
      date_to: undefined,
      order: "asc",
    });
  });
});
