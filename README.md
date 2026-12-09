# mac-bench

Tests that need a Mac and its apps, driven from the bench VM. First:
**Dorico checks** — send MusicXML from the VM, get back the PDF Dorico
engraves from it, with no one at the Mac.

```
bin/mac-bench dorico horns.musicxml piano-lines.musicxml
ok dorico-runs/20261105-170000/horns.pdf
ok dorico-runs/20261105-170000/piano-lines.pdf
```

**MusicXML round trips** — the same, but Dorico exports the MusicXML
again (what Dorico made of it), as `.musicxml` or `.mxl`:

```
bin/mac-bench dorico --export musicxml horns.musicxml
ok dorico-runs/20261107-190000/horns.dorico.musicxml
```

**MIDI imports** — Dorico imports a Standard MIDI File (accepting its
MIDI Import Options window as it comes) and exports MusicXML. When Dorico
shows that window as a readable dialog (with no project open), what it
showed (each track's instrument and destination) is written beside it,
with the window's whole Accessibility tree as `raw`: compare that with
the dialog `tests/fake-ax.ts` draws, which is partly a guess (FINDINGS).
Don't open or click a project while a MIDI job runs:

```
bin/mac-bench dorico --midi peaceful-dreams.mid
ok dorico-runs/20261108-120000/peaceful-dreams.dorico.musicxml
import dorico-runs/20261108-120000/peaceful-dreams.midi-import.json
```

With a project window open, Dorico's MIDI Import Options window can't be
seen through Accessibility (FINDINGS): the job then accepts it with
Return, and one that fails at the import may leave it open on the Mac.
Cancel it there (by screen sharing), or every later job's `File.Open`
times out behind it.

Design: [docs/superpowers/specs/2026-11-05-dorico-checks-design.md](docs/superpowers/specs/2026-11-05-dorico-checks-design.md).

## Setting up a Mac

What the first install (Kevin's MacBook, macOS 15.7, Dorico Elements
6.2.31) took:

1. **Dorico:** Preferences → General → Remote Control on, port 4560.
2. **Tailscale** on the Mac, signed in to the tailnet. The helper listens
   only on the Mac's tailnet address, port 7420.
3. **Bun** (`curl -fsSL https://bun.sh/install | bash`; `bun upgrade` if
   it's old). If `bunx --version` disagrees with `bun --version`, use
   `bun x` (or `ln -sf bun ~/.bun/bin/bunx`): see FINDINGS.
4. **Clone and install:** `git clone …/mac-bench ~/projects/mac-bench`,
   then `bun install`.
5. **`.env.local`** in the clone: `OP_ENV_ID` and `OP_TOKEN` for
   mac-bench's 1Password environment, which holds `MAC_BENCH_TOKEN`.
   Paste the token whole and nothing more: a stray character gives
   "invalid service account token". `bun x varlock load` checks it.
6. **The agent:** `bun scripts/install-launchd.ts` installs
   `dev.lj.mac-bench`, which starts at login and restarts if it stops.
   Log: `~/Library/Logs/mac-bench.log`, whose first line names the address.
7. **Allow:** the first time the helper connects, Dorico asks whether to
   allow mac-bench; click Allow. Its token is kept in
   `~/Library/Application Support/mac-bench/dorico-token`.
8. **From the VM:** `bin/mac-bench dorico --health` should say
   `"dorico": "connected"`.

### Accessibility, for MusicXML export

Remote Control can't export MusicXML (FINDINGS), so export jobs answer
Dorico's own Export MusicXML dialog through macOS Accessibility, via
**MacBenchAX** (`ax/main.swift`), the only program on the Mac granted it.

1. **Build it** on the Mac, from the clone: `bun scripts/build-ax.ts`
   (needs the Xcode command line tools for `swiftc`). It writes
   `~/Library/Application Support/mac-bench/ax/MacBenchAX.app`, signed ad
   hoc with the hardened runtime, and prints the next two steps.
2. **Ask for the grant:**
   `open -a "$HOME/Library/Application Support/mac-bench/ax/MacBenchAX.app" --args request --out "$HOME/Library/Application Support/mac-bench/ax/answers/request.json"`
   (`--out` is required: a `.json` file directly in `mac-bench/ax/answers/`,
   which `build-ax.ts` creates).
3. **Grant it:** System Settings > Privacy & Security > Device Control and
   Data Access (macOS 27; Accessibility on older macOS) > Accessibility:
   switch MacBenchAX on.
4. **From the VM:** `bin/mac-bench dorico --health` should say
   `"ax": { "trusted": true }`.

**Never rebuild MacBenchAX without re-granting it.** An ad-hoc signed
app's grant is tied to the build that asked for it: a new build shows as
switched on but isn't trusted. `build-ax.ts` refuses to replace a built
app; with `--rebuild` it does, and then you must run
`tccutil reset Accessibility dev.lj.mac-bench.ax` and steps 2–3 again.

What it may do is kept narrow: it acts only on Dorico (bundle ID
`com.steinberg.dorico6`, not a name), posts keys only while Dorico is
frontmost, and writes its answers only inside
`~/Library/Application Support/mac-bench/`, owner-only. It is signed with
the hardened runtime (no entitlements), so `DYLD_*` injection can't borrow
its grant. Any program running
as the Mac's user can still launch it; that is accepted on a single-user
Mac, with the grant limited to Dorico.

While building, the VM reached the Mac over SSH (Remote Login on, a key
limited by `from="<VM tailnet IP>",no-agent-forwarding,no-port-forwarding,no-X11-forwarding`).
The checks themselves need none of that: turn Remote Login off when done.

## Health

`bin/mac-bench dorico --health` asks the helper what a job needs:

```
{
  "helper": "0.1.0",
  "dorico": "connected",
  "variant": "Elements",
  "version": "6.2.31",
  "queue": 0,
  "ax": { "trusted": true },
  "front": { "name": "Dorico", "bundleId": "com.steinberg.dorico6", "ok": true },
  "awake": { "held": true }
}
```

`front` is the app in front on the Mac, read with `lsappinfo` (no
Accessibility needed). Dorico or an ordinary app such as Finder is fine:
a PDF job doesn't need Dorico in front, and the export and MIDI jobs
bring it forward themselves. When the owner of a system
window is in front (`loginwindow`, `SecurityAgent`,
`UserNotificationCenter`, `CoreServicesUIAgent` and the like), `ok` is
false, `hint` says jobs may fail and to look at the Mac's screen, and
`--health` exits 1 with that hint on stderr. Only `loginwindow` has been
observed blocking jobs (every job failed behind it while Dorico said
connected, FINDINGS); the others are the usual owners of macOS prompts,
listed unverified. `front` is `null` when it can't be read. A job whose
file Dorico never opens, or whose MIDI import window MacBenchAX was
refused, names the app in front when it isn't Dorico (as a possible
cause only for those owners).

`awake` says whether the helper is holding the Mac's display awake
(`caffeinate -d`, for as long as the helper runs), which is meant to keep
the screen saver from starting. The screen saver starts after 20 minutes
with no input, `loginwindow` is then the app
in front, and every job fails until someone connects to the screen, which
stops the screen saver before they can see it (FINDINGS). `--health` warns
on stderr when it is not held. No setting on the Mac is changed; a screen
saver already running when the helper starts stays until someone connects.
While it is held the display never sleeps, so a Mac with a battery gets no
hold and reports `"awake": null`: a laptop must still sleep. If caffeinate
ends, the helper says so once in its log and tries again every 30 seconds.

## Working beside it

The helper shares Dorico with whoever is using it. Each job opens a copy of
its file, exports it and closes it without saving, and never touches
anything else: if you click into your own project mid-job, the job stops
and says so, leaving its own project open for you to close (Don't Save).

An export job also brings Dorico to the front and works its Export
MusicXML dialog for a few seconds (a MIDI job first accepts its MIDI
Import Options window): keep your hands off the keyboard and mouse
meanwhile (a key typed into the folder sheet would go into the path, and
a click could make another window the one Return goes to). The OKs it
presses are the Export MusicXML dialog's and, when the MIDI Import Options
window is a readable dialog, that one's, each scoped to dialogs; Return
goes only to the Go to Folder sheet once it holds the path, and, only when
the import window is opaque, to it once, when Dorico's window count rose
by one after opening the `.mid` and no project appeared. Whatever happens, it cancels any dialog it leaves open
and closes its project unsaved; a dialog it couldn't close is named in the
result ("dismiss it by screen sharing").
