/**
 * The app in front on the Mac, for `/health` and for a job's "didn't open
 * the file" failure. Read with `lsappinfo`, a plain system command: no
 * Accessibility and no MacBenchAX (whose frontmost check is for typing, not
 * for this). A system window (a dialog, the lock screen) can be up while
 * Dorico runs and Remote Control stays connected, and every job then fails
 * (FINDINGS, 2026-12-08): its owner in front is what gives it away. Never
 * throws: anything that can't be read is null.
 */

export type FrontApp = { name: string; bundleId: string | null };

/** The app in front, judged: `ok` false when a system window's owner is in front. */
export type Front = FrontApp & { ok: boolean; hint?: string };

/** Reads the app in front; null when it can't be told. */
export type FrontReader = () => Promise<FrontApp | null>;

/** Runs a command and resolves with its exit code and output (may throw). */
export type Run = (cmd: string[], timeoutMs: number) => Promise<{ code: number; stdout: string }>;

const DORICO_BUNDLE = "com.steinberg.dorico6";

/**
 * Processes that own system windows: when one is in front, something of
 * macOS's sits over every app and `open -a` can't bring Dorico above it.
 * Matched by bundle ID or by name. Only loginwindow has been seen (it owns
 * the lock screen and some system dialogs); the others are the usual
 * owners of system prompts.
 */
export const SYSTEM_WINDOW_OWNERS: readonly { name: string; bundleId: string }[] = [
	{ name: "loginwindow", bundleId: "com.apple.loginwindow" },
	{ name: "SecurityAgent", bundleId: "com.apple.SecurityAgent" },
	{ name: "UserNotificationCenter", bundleId: "com.apple.UserNotificationCenter" },
	{ name: "CoreServicesUIAgent", bundleId: "com.apple.coreservices.uiagent" },
	{
		name: "universalAccessAuthWarn",
		bundleId: "com.apple.accessibility.universalAccessAuthWarn",
	},
	{ name: "ScreenSaverEngine", bundleId: "com.apple.ScreenSaver.Engine" },
	{ name: "coreautha", bundleId: "com.apple.coreautha" },
];

const isSystemWindowOwner = (app: FrontApp) =>
	SYSTEM_WINDOW_OWNERS.some(
		(o) =>
			o.name.toLowerCase() === app.name.toLowerCase() ||
			(app.bundleId !== null && o.bundleId.toLowerCase() === app.bundleId.toLowerCase()),
	);

const isDorico = (app: FrontApp) =>
	app.bundleId === DORICO_BUNDLE || (app.bundleId === null && /^Dorico\b/.test(app.name));

const hint = (name: string) =>
	`${name} is in front on the Mac, not Dorico: something of macOS's may be in the way and jobs will fail until it is gone; look at its screen`;

/**
 * Dorico, or an ordinary app it can come in front of (Finder, Terminal: the
 * PDF job never brings Dorico forward, the export and MIDI jobs do), is
 * ok; a system window's owner is not.
 */
export function judgeFront(app: FrontApp): Front {
	if (isDorico(app) || !isSystemWindowOwner(app)) return { ...app, ok: true };
	return { ...app, ok: false, hint: hint(app.name) };
}

/**
 * From `lsappinfo front` (`ASN:0x0-0x2002:`) and `lsappinfo info -only
 * name -only bundleid <asn>`: macOS 27.2 prints a header line (`"loginwindow"
 * ASN:…`) and `bundleID="…"`; the `"LSDisplayName"="…"` and
 * `"CFBundleIdentifier"="…"` form is read too.
 */
export function parseLsappinfo(front: string, info: string): FrontApp | null {
	if (!/^ASN:0x[0-9a-f]+-0x[0-9a-f]+:?$/i.test(front.trim())) return null;
	const name =
		/^\s*"([^"]+)"\s+ASN:/m.exec(info)?.[1] ??
		/"(?:LSDisplayName|name)"\s*=\s*"([^"]+)"/.exec(info)?.[1];
	if (!name) return null;
	const bundleId =
		/\bbundleID\s*=\s*"([^"]+)"/.exec(info)?.[1] ??
		/"CFBundleIdentifier"\s*=\s*"([^"]+)"/.exec(info)?.[1] ??
		null;
	return { name, bundleId };
}

/**
 * Bun.spawn with a time limit; throws if the command can't start (no
 * lsappinfo on Linux) or outlives the limit. The limit doesn't wait for the
 * output to close: a child the command left behind could hold it open.
 */
const spawnRun: Run = async (cmd, timeoutMs) => {
	const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore", stdin: "ignore" });
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			proc.kill(9);
			reject(new Error(`${cmd[0]} took longer than ${timeoutMs} ms`));
		}, timeoutMs);
	});
	try {
		const done = Promise.all([new Response(proc.stdout).text(), proc.exited]);
		const [stdout, code] = await Promise.race([done, late]);
		return { code, stdout };
	} finally {
		clearTimeout(timer);
	}
};

export type LsappinfoOptions = {
	run?: Run;
	/** The command, `lsappinfo` by default (a test may swap it). */
	command?: string[];
	/** Per call (default 2 s): health must answer even if lsappinfo hangs. */
	timeoutMs?: number;
};

/** A FrontReader using `lsappinfo`; null when it is missing, fails or says nothing readable. */
export function lsappinfoFront(opts: LsappinfoOptions = {}): FrontReader {
	const run = opts.run ?? spawnRun;
	const command = opts.command ?? ["lsappinfo"];
	const timeoutMs = opts.timeoutMs ?? 2_000;
	return async () => {
		try {
			const front = await run([...command, "front"], timeoutMs);
			if (front.code !== 0) return null;
			const asn = front.stdout.trim();
			if (!/^ASN:/.test(asn)) return null;
			const info = await run(
				[...command, "info", "-only", "name", "-only", "bundleid", asn],
				timeoutMs,
			);
			return info.code === 0 ? parseLsappinfo(asn, info.stdout) : null;
		} catch {
			return null;
		}
	};
}

/** The app in front, judged; null when it can't be read. Never throws. */
export async function readFront(read?: FrontReader): Promise<Front | null> {
	const app = await read?.().catch(() => null);
	return app ? judgeFront(app) : null;
}

/**
 * For a failure's message: the app in front when it isn't Dorico (with the
 * hint when it owns a system window), or null.
 */
export async function frontNote(read?: FrontReader): Promise<string | null> {
	const front = await readFront(read);
	if (!front || isDorico(front)) return null;
	const note = `${front.name} was in front on the Mac, not Dorico`;
	return front.ok ? note : `${note}: something of macOS's may be in the way; look at its screen`;
}
