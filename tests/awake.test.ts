import { afterEach, describe, expect, test } from "bun:test";
import { type Awake, type Child, holdDisplayAwake } from "../src/helper/awake.js";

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
const hold = (...args: Parameters<typeof holdDisplayAwake>) => {
	const awake = holdDisplayAwake(...args);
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
