/**
 * Meant to keep the Mac's screen saver from starting while the helper runs
 * (not yet seen to on the cloud Mac: FINDINGS, 2026-12-09). The
 * screen saver starts after 20 minutes without input, and from then on
 * every job fails though Dorico says connected: loginwindow, which owns it,
 * is the app in front. Before starting it,
 * loginwindow asks whether display sleep is blocked, so the helper holds
 * that block: `caffeinate -d -w <pid>` keeps the display awake until the
 * helper's own process ends. No setting on the Mac is changed, and the hold
 * goes when the helper does. It cannot stop a screen saver already running.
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
};

const spawnChild = (cmd: string[]): Child =>
	Bun.spawn(cmd, { stdin: "ignore", stdout: "ignore", stderr: "ignore" });

/** Holds the display awake until `stop`, taking the hold again whenever caffeinate ends. Never throws. */
export function holdDisplayAwake(opts: AwakeOptions = {}): Awake {
	const spawn = opts.spawn ?? spawnChild;
	const retryMs = opts.retryMs ?? 30_000;
	const cmd = ["caffeinate", "-d", "-w", String(opts.pid ?? process.pid)];
	let child: Child | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;

	const later = () => {
		if (stopped) return;
		timer = setTimeout(take, retryMs);
		timer.unref?.(); // never the reason the helper stays up
	};
	const ended = (mine: Child) => () => {
		if (child !== mine) return;
		child = null;
		later();
	};
	function take() {
		try {
			const mine = spawn(cmd);
			child = mine;
			mine.exited.then(ended(mine), ended(mine));
		} catch {
			child = null;
			later();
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
