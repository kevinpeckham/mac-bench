import { describe, expect, test } from "bun:test";
import {
	frontNote,
	judgeFront,
	lsappinfoFront,
	parseLsappinfo,
	type Run,
	readFront,
} from "../src/helper/front.js";

/**
 * `ASN` and `LOGINWINDOW` are what `lsappinfo front` and `lsappinfo info
 * -only name -only bundleid <asn>` printed on the cloud Mac on 2026-12-08;
 * `DORICO_NULL` is a real reading of Dorico in front (its bundle ID came
 * back NULL). `DORICO_INFO` is constructed: the same form with a bundle ID.
 */
const ASN = "ASN:0x0-0x2002:\n";
const LOGINWINDOW = `"loginwindow" ASN:0x0-0x2002: (in front)
    bundleID="com.apple.loginwindow"
    bundle path=[ NULL ]
    executable path=[ NULL ]
 !cgsConnection !signalled type=[ NULL ]  flavor=[ NULL ]  Version=[ NULL ]  Arch=!!none
`;
const DORICO_NULL = `"Dorico" ASN:0x0-0xe00e: (in front)
    bundleID=[ NULL ]
`;
const DORICO_INFO = `"Dorico" ASN:0x0-0x5f05f: (in front)
    bundleID="com.steinberg.dorico6"
`;

/** A runner answering `lsappinfo front` with `front` and `lsappinfo info …` with `info`. */
const runner =
	(front: string, info: string, code = 0): Run =>
	async (cmd) => ({ code, stdout: cmd[1] === "front" ? front : info });

describe("parseLsappinfo", () => {
	test("reads the name and bundle ID from the header form", () => {
		expect(parseLsappinfo(ASN, LOGINWINDOW)).toEqual({
			name: "loginwindow",
			bundleId: "com.apple.loginwindow",
		});
	});
	test("reads the key-value form too", () => {
		expect(
			parseLsappinfo(ASN, `"LSDisplayName"="Finder"\n"CFBundleIdentifier"="com.apple.finder"\n`),
		).toEqual({ name: "Finder", bundleId: "com.apple.finder" });
	});
	test("a missing bundle ID is null", () => {
		expect(parseLsappinfo(ASN, `"tool" ASN:0x0-0x1: (in front)\n    bundleID=[ NULL ]\n`)).toEqual({
			name: "tool",
			bundleId: null,
		});
	});
	test("Dorico with a NULL bundle ID (a real reading)", () => {
		expect(parseLsappinfo("ASN:0x0-0xe00e:", DORICO_NULL)).toEqual({
			name: "Dorico",
			bundleId: null,
		});
		expect(judgeFront({ name: "Dorico", bundleId: null }).ok).toBe(true);
	});
	test("control characters are stripped from the name, and it is capped at 80", () => {
		const app = parseLsappinfo(ASN, `"Evil\x1b[2J\x07app" ASN:0x0-0x1: (in front)\n`);
		expect(app?.name).toBe("Evil[2Japp");
		const long = parseLsappinfo(ASN, `"${"x".repeat(200)}" ASN:0x0-0x1: (in front)\n`);
		expect(long?.name).toHaveLength(80);
	});
	test("no ASN (nothing in front) or no name: null", () => {
		expect(parseLsappinfo("[ NULL ]\n", LOGINWINDOW)).toBeNull();
		expect(parseLsappinfo(ASN, "")).toBeNull();
	});
});

describe("judgeFront", () => {
	test("Dorico in front is ok", () => {
		expect(judgeFront({ name: "Dorico", bundleId: "com.steinberg.dorico6" })).toEqual({
			name: "Dorico",
			bundleId: "com.steinberg.dorico6",
			ok: true,
		});
	});
	test("an ordinary app (Finder, Terminal) is ok: Dorico can come in front of it", () => {
		expect(judgeFront({ name: "Finder", bundleId: "com.apple.finder" }).ok).toBe(true);
		expect(judgeFront({ name: "Terminal", bundleId: "com.apple.Terminal" }).ok).toBe(true);
	});
	test("loginwindow is not ok, with a hint naming it and what it owns", () => {
		const f = judgeFront({ name: "loginwindow", bundleId: "com.apple.loginwindow" });
		expect(f.ok).toBe(false);
		expect(f.hint).toContain("loginwindow");
		expect(f.hint).toContain("connect to its screen, which stops a screen saver");
		expect(f.hint).toContain("may fail");
		expect(f.hint).not.toContain("will fail");
		// The screen saver is loginwindow's, and is gone the moment anyone looks (FINDINGS 2026-12-09).
		expect(f.hint).toContain("screen saver");
	});
	test("each system-window owner is not ok, by bundle ID or by name", () => {
		for (const name of [
			"SecurityAgent",
			"UserNotificationCenter",
			"CoreServicesUIAgent",
			"universalAccessAuthWarn",
			"ScreenSaverEngine",
			"coreautha",
		])
			expect(judgeFront({ name, bundleId: null }).ok).toBe(false);
		expect(judgeFront({ name: "x", bundleId: "com.apple.SecurityAgent" }).ok).toBe(false);
	});
});

describe("lsappinfoFront", () => {
	test("runs lsappinfo front, then info on its ASN", async () => {
		const seen: string[][] = [];
		const read = lsappinfoFront({
			run: async (cmd) => {
				seen.push(cmd);
				return runner(ASN, LOGINWINDOW)(cmd, 0);
			},
		});
		expect(await read()).toEqual({ name: "loginwindow", bundleId: "com.apple.loginwindow" });
		expect(seen).toEqual([
			["lsappinfo", "front"],
			["lsappinfo", "info", "-only", "name", "-only", "bundleid", "ASN:0x0-0x2002:"],
		]);
	});
	test("Dorico in front", async () => {
		expect(await lsappinfoFront({ run: runner(ASN, DORICO_INFO) })()).toEqual({
			name: "Dorico",
			bundleId: "com.steinberg.dorico6",
		});
	});
	test("a failing lsappinfo is null", async () => {
		expect(await lsappinfoFront({ run: runner(ASN, LOGINWINDOW, 1) })()).toBeNull();
	});
	test("a runner that throws is null", async () => {
		const read = lsappinfoFront({
			run: async () => {
				throw new Error("ENOENT");
			},
		});
		expect(await read()).toBeNull();
	});
	test("the real runner where there is no lsappinfo (Linux) is null, not a crash", async () => {
		if (process.platform === "darwin") return;
		expect(await lsappinfoFront()()).toBeNull();
	});
	test("a hung lsappinfo is given up on", async () => {
		const read = lsappinfoFront({ command: ["sh", "-c", "sleep 5", "--"], timeoutMs: 100 });
		const t = Date.now();
		expect(await read()).toBeNull();
		expect(Date.now() - t).toBeLessThan(2000);
	});
});

describe("readFront", () => {
	test("a reader that throws synchronously is null, not a throw", async () => {
		const read = (() => {
			throw new Error("sync");
		}) as unknown as () => Promise<null>;
		expect(await readFront(read)).toBeNull();
	});
	test("a name from an injected reader is cleaned: no newline, no escape, at most 80", async () => {
		const f = await readFront(async () => ({
			name: `loginwindow\n\x1b[31m${"y".repeat(100)}`,
			bundleId: "com.apple.loginwindow",
		}));
		expect(f?.ok).toBe(false);
		expect(f?.name).toBe(`loginwindow[31m${"y".repeat(65)}`);
		expect(f?.hint).not.toContain("\n");
		expect(f?.hint).not.toContain("\x1b");
	});
});

describe("frontNote", () => {
	test("names a system-window owner, with the hint", async () => {
		const note = await frontNote(async () => ({
			name: "loginwindow",
			bundleId: "com.apple.loginwindow",
		}));
		expect(note).toContain("loginwindow was in front on the Mac, not Dorico: the screen saver,");
		expect(note).toContain("connect to its screen, which stops a screen saver");
	});
	test("names an ordinary app as information only, not as a cause", async () => {
		expect(await frontNote(async () => ({ name: "Finder", bundleId: "com.apple.finder" }))).toBe(
			"Finder was in front on the Mac",
		);
	});
	test("Dorico with a NULL bundle ID adds no note", async () => {
		expect(await frontNote(async () => ({ name: "Dorico", bundleId: null }))).toBeNull();
	});
	test("a name with a newline and an escape goes into the note cleaned", async () => {
		const note = await frontNote(async () => ({ name: "Bad\nApp\x1b[0m", bundleId: null }));
		expect(note).toBe("BadApp[0m was in front on the Mac");
	});
	test("nothing when Dorico is in front, nothing known, or no reader", async () => {
		expect(
			await frontNote(async () => ({ name: "Dorico", bundleId: "com.steinberg.dorico6" })),
		).toBeNull();
		expect(await frontNote(async () => null)).toBeNull();
		expect(
			await frontNote(async () => {
				throw new Error("boom");
			}),
		).toBeNull();
		expect(await frontNote(undefined)).toBeNull();
	});
});
