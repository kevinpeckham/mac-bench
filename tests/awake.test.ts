import { afterEach, describe, expect, test } from "bun:test";
import {
	type Awake,
	type Child,
	hasBattery,
	holdDisplayAwake,
	holdUnlessLaptop,
} from "../src/helper/awake.js";

/** A spawn that records each command and hands back a child the test can end. */
function fakeSpawn() {
	const calls: string[][] = [];
	const children: { end(): void; killed: boolean }[] = [];
	const spawn = (cmd: string[]): Child => {
		calls.push(cmd);
		let end = () => {};
		const child = { end: () => end(), killed: false };
		children.push(child);
		return {
			exited: new Promise<void>((resolve) => {
				end = resolve;
			}),
			kill: () => {
				child.killed = true;
				end();
			},
		};
	};
	return { calls, children, spawn };
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const held: Awake[] = [];
const hold = (opts: Parameters<typeof holdDisplayAwake>[0] = {}) => {
	const awake = holdDisplayAwake({ warn: () => {}, ...opts });
	held.push(awake);
	return awake;
};
afterEach(() => {
	for (const a of held.splice(0)) a.stop();
});

describe("holdDisplayAwake", () => {
	test("holds the display awake for as long as the helper's process lives", () => {
		const { calls, spawn } = fakeSpawn();
		const awake = hold({ spawn, pid: 4242 });
		expect(calls).toEqual([["caffeinate", "-d", "-w", "4242"]]);
		expect(awake.held()).toBe(true);
	});

	test("takes the hold again when caffeinate ends", async () => {
		const { calls, children, spawn } = fakeSpawn();
		const awake = hold({ spawn, pid: 1, retryMs: 10 });
		children[0]?.end();
		await tick();
		expect(awake.held()).toBe(false);
		await tick(40);
		expect(calls.length).toBe(2);
		expect(awake.held()).toBe(true);
	});

	test("a Mac without caffeinate is not held, and nothing throws", async () => {
		let tries = 0;
		const awake = hold({
			pid: 1,
			retryMs: 10,
			spawn: () => {
				tries++;
				throw new Error("ENOENT: caffeinate");
			},
		});
		expect(awake.held()).toBe(false);
		await tick(40);
		expect(tries).toBeGreaterThan(1);
		expect(awake.held()).toBe(false);
	});

	test("a child whose exit rejects counts as ended", async () => {
		const awake = hold({
			pid: 1,
			retryMs: 1_000,
			spawn: () => ({ exited: Promise.reject(new Error("gone")), kill: () => {} }),
		});
		await tick();
		expect(awake.held()).toBe(false);
	});

	test("follows the helper's own process when no pid is given", () => {
		const { calls, spawn } = fakeSpawn();
		hold({ spawn });
		expect(calls).toEqual([["caffeinate", "-d", "-w", String(process.pid)]]);
	});

	test("stop while a retry is waiting does not take the hold again", async () => {
		const { calls, children, spawn } = fakeSpawn();
		const awake = hold({ spawn, pid: 1, retryMs: 10 });
		children[0]?.end();
		await tick();
		awake.stop();
		await tick(40);
		expect(calls.length).toBe(1);
		expect(awake.held()).toBe(false);
	});

	test("says once that the hold is lost, not at every retry", async () => {
		const said: string[] = [];
		hold({
			pid: 1,
			retryMs: 5,
			warn: (line) => said.push(line),
			spawn: () => {
				throw new Error("ENOENT: caffeinate");
			},
		});
		await tick(40);
		expect(said.length).toBe(1);
		expect(said[0]).toContain("isn't holding the display awake");
	});

	test("stop lets go and does not take the hold again", async () => {
		const { calls, children, spawn } = fakeSpawn();
		const awake = hold({ spawn, pid: 1, retryMs: 10 });
		awake.stop();
		expect(children[0]?.killed).toBe(true);
		expect(awake.held()).toBe(false);
		await tick(40);
		expect(calls.length).toBe(1);
	});
});

/** `pmset -g batt` on the cloud Mac (a Mac mini) on 2026-12-09; the laptop reading is constructed in pmset's form. */
const DESKTOP = "Now drawing from 'AC Power'\n";
const LAPTOP =
	"Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1234567)\t85%; discharging; 4:12 remaining present: true\n";

describe("holdUnlessLaptop", () => {
	test("a battery in pmset's report means a laptop", () => {
		expect(hasBattery(DESKTOP)).toBe(false);
		expect(hasBattery(LAPTOP)).toBe(true);
	});

	test("holds on a Mac with no battery", () => {
		const { calls, spawn } = fakeSpawn();
		const awake = holdUnlessLaptop({ spawn, pid: 7, warn: () => {}, battery: () => DESKTOP });
		if (awake) held.push(awake);
		expect(calls).toEqual([["caffeinate", "-d", "-w", "7"]]);
		expect(awake?.held()).toBe(true);
	});

	test("takes no hold on a laptop, which must still sleep", () => {
		const { calls, spawn } = fakeSpawn();
		expect(holdUnlessLaptop({ spawn, pid: 7, battery: () => LAPTOP })).toBeNull();
		expect(calls).toEqual([]);
	});

	test("takes no hold when the battery cannot be read", () => {
		const { calls, spawn } = fakeSpawn();
		expect(holdUnlessLaptop({ spawn, pid: 7, battery: () => null })).toBeNull();
		expect(calls).toEqual([]);
	});
});
