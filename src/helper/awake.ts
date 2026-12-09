/**
 * Keeps the Mac's screen saver from starting while the helper runs. The
 * screen saver starts after 20 minutes without input, and from then on
 * every job fails though Dorico says connected: loginwindow, which owns it,
 * is the app in front. Every 20 minutes loginwindow checks whether display
 * sleep is blocked, and logs "do not launch screen saver" when it is
 * (FINDINGS, 2026-12-09), so the helper holds that block: `caffeinate -d -w <pid>` keeps the display awake until the
 * helper's own process ends. No setting on the Mac is changed, and the hold
 * goes when the helper does. It cannot stop a screen saver already running.
 * A laptop gets no hold (`holdUnlessLaptop`): it must still sleep.
 */

/** A started command: `exited` settles when it ends. */
export type Child = { exited: Promise<unknown>; kill(): void };

export type Awake = {
	/** Whether caffeinate is running now. */
	held(): boolean;
	/** Lets go, for good. */
	stop(): void;
};

export type AwakeOptions = {
	/** The process whose life the hold follows (default: this one). */
	pid?: number;
	/** Starts a command (may throw: no caffeinate off a Mac). */
	spawn?: (cmd: string[]) => Child;
	/** How long after caffeinate ends, or fails to start, before trying again (default 30 s). */
	retryMs?: number;
	/** Where the one line about a lost hold goes (default stderr, so launchd's log). */
	warn?: (line: string) => void;
};

const spawnChild = (cmd: string[]): Child => {
	const child = Bun.spawn(cmd, { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
	child.unref(); // caffeinate waits for the helper: the helper must not wait for caffeinate
	return child;
};

/** Holds the display awake until `stop`, taking the hold again whenever caffeinate ends. Never throws. */
export function holdDisplayAwake(opts: AwakeOptions = {}): Awake {
	const spawn = opts.spawn ?? spawnChild;
	const retryMs = opts.retryMs ?? 30_000;
	const warn = opts.warn ?? ((line: string) => console.error(line));
	const cmd = ["caffeinate", "-d", "-w", String(opts.pid ?? process.pid)];
	let child: Child | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;
	let warned = false;

	/** The hold is gone: say so once in the helper's life, and try again after `retryMs`. */
	const lost = (why: string) => {
		child = null;
		if (stopped) return;
		if (!warned) {
			warned = true;
			warn(
				`mac-bench: the helper isn't holding the display awake (${why}); trying again every ${Math.round(retryMs / 1000)} s`,
			);
		}
		timer = setTimeout(take, retryMs);
		timer.unref?.(); // never the reason the helper stays up
	};
	const ended = (mine: Child) => () => {
		if (child === mine) lost("caffeinate ended");
	};
	function take() {
		if (stopped) return;
		try {
			const mine = spawn(cmd);
			child = mine;
			mine.exited.then(ended(mine), ended(mine));
		} catch {
			lost("caffeinate didn't start");
		}
	}
	take();

	return {
		held: () => child !== null,
		stop: () => {
			stopped = true;
			clearTimeout(timer);
			const mine = child;
			child = null;
			try {
				mine?.kill();
			} catch {
				// already gone
			}
		},
	};
}

/** Whether `pmset -g batt` lists a battery: a laptop. */
export const hasBattery = (pmsetBatt: string) => /InternalBattery/.test(pmsetBatt);

/** What `pmset -g batt` prints, or null when it cannot be run. */
const pmsetBatt = (): string | null => {
	try {
		const run = Bun.spawnSync(["pmset", "-g", "batt"], { stdin: "ignore", stderr: "ignore" });
		return run.exitCode === 0 ? run.stdout.toString() : null;
	} catch {
		return null;
	}
};

/**
 * The hold for this Mac: none on a laptop, whose display and lid must still
 * sleep on battery (Kevin's MacBook runs the helper too), and none when the
 * battery cannot be read. The bench Mac is a desktop.
 */
export function holdUnlessLaptop(
	opts: AwakeOptions & { battery?: () => string | null } = {},
): Awake | null {
	const report = (opts.battery ?? pmsetBatt)();
	return report === null || hasBattery(report) ? null : holdDisplayAwake(opts);
}
