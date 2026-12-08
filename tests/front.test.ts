import { describe, expect, test } from "bun:test";
import {
	frontNote,
	judgeFront,
	lsappinfoFront,
	parseLsappinfo,
	type Run,
} from "../src/helper/front.js";

/** What `lsappinfo front` and `lsappinfo info -only name -only bundleid <asn>` printed on the cloud Mac, 2026-12-08. */
const ASN = "ASN:0x0-0x2002:\n";
const LOGINWINDOW = `"loginwindow" ASN:0x0-0x2002: (in front)
    bundleID="com.apple.loginwindow"
    bundle path=[ NULL ]
    executable path=[ NULL ]
 !cgsConnection !signalled type=[ NULL ]  flavor=[ NULL ]  Version=[ NULL ]  Arch=!!none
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
	test("loginwindow is not ok, with a hint naming it and nothing more", () => {
		const f = judgeFront({ name: "loginwindow", bundleId: "com.apple.loginwindow" });
		expect(f.ok).toBe(false);
		expect(f.hint).toContain("loginwindow");
		expect(f.hint).toContain("look at its screen");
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

describe("frontNote", () => {
	test("names a system-window owner, with the hint", async () => {
		const note = await frontNote(async () => ({
			name: "loginwindow",
			bundleId: "com.apple.loginwindow",
		}));
		expect(note).toContain("loginwindow was in front on the Mac, not Dorico");
		expect(note).toContain("look at its screen");
	});
	test("names an ordinary app, without the hint", async () => {
		expect(await frontNote(async () => ({ name: "Finder", bundleId: "com.apple.finder" }))).toBe(
			"Finder was in front on the Mac, not Dorico",
		);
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
