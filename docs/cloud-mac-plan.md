# Cloud Mac: decisions and next steps

Moving mac-bench from Kevin's MacBook to a hosted Mac, which will also run
Stem Shovel's DAW tests (Ableton Live, Logic Pro) beside Dorico. Research:
[docs/research/2026-11-05-cloud-mac.md](research/2026-11-05-cloud-mac.md)
(prices and claims as researched on 2026-11-05; not all re-checked).

## Decided (Kevin, 2026-11-05)

- **Hosted bare metal at MacStadium**, month to month, over buying a Mac
  mini. Logic Pro rules out macOS VMs (the App Store won't sign in there).
  Suggested size: **M4.L** (M4 Pro, 48 GB, 1 TB, about $349 a month):
  Logic's sound library and the packs need the storage, and clean-install
  VMs for a future native app need the memory beside the DAWs.
- **No personal iCloud on the cloud Mac.** Lightning Jar enrols in
  **Apple Business Manager**, the Mac is enrolled in a device-management
  service (MDM), and Logic is bought through Apps and Books. The MDM
  also stops macOS 15's monthly screen-recording prompt. (How the Mac is
  enrolled changed on 2026-11-20: see below.)
- **Rebuildable, not backed up.** The Mac can be cancelled and rented
  again later: everything comes from a setup script, GitHub and
  1Password, and nothing important lives only on the Mac.
- **A future Stem Shovel native app** (e.g. a project-sync helper) is
  built, signed and notarised in GitHub Actions; signing keys never go on
  the test Mac. Clean-install and upgrade tests run in macOS VMs on it
  (two per Mac under Apple's licence); integration tests with the DAWs
  run on the Mac itself.

## Decided (Kevin, 2026-11-20): a managed account on the Mac, and Apple Developer

This replaces "no Apple ID is signed in" and the SimpleMDM choice below.

- **A Managed Apple Account is the Mac's Apple ID.** Signing it in
  enrols the Mac in Apple Business's own free device management
  (account-driven Device Enrollment: no wipe, macOS 14.1 or later, and
  the Mac becomes supervised), so no SimpleMDM. Apps come from the Apple
  Business app, assigned to the user. Still no personal Apple ID or
  personal iCloud on the Mac.
- **Managed accounts live on `lj.dev`,** not `lightningjar.com`.
  `lightningjar.com` has 18 personal Apple IDs on it, and Domain Capture
  (which can't be undone) would make each of them move or rename;
  `lj.dev` has none and has working mail (Proton). `lj.dev`'s DNS is at
  Vercel; only `bench.lj.dev` is at DigitalOcean. Domain Capture is on
  for `lj.dev` (Kevin, 2026-11-20; it cannot be undone): the domain is
  locked, so no new personal Apple ID can be made on it, and any that
  existed had 30 days to move or rename. Never turn it on for
  `lightningjar.com`.
- **Two managed accounts.** Kevin's own is the organisation's
  administrator and the Apple Developer Program's Account Holder. A
  second, for the machine, is the Apple ID on mac-bench and joins the
  developer team with a limited role. The machine account is never an
  administrator or the Account Holder.
- **The Apple Developer Program membership already exists,** under
  Kevin's personal Apple ID, and it is an **organisation** membership
  (confirmed 2026-11-21): no second enrolment and nothing to convert.
  The managed accounts are invited to its team, where a role can carry
  access to certificates (an individual membership could not give that).
  The Account Holder role can stay on the personal Apple ID; moving it to
  Kevin's managed account is optional and can wait.
- **mac-bench builds, tests, signs and uploads the iOS app** (Kevin,
  2026-11-20). This replaces "signing keys never go on the test Mac" for
  this app. To keep the exposure small, signing is cloud-managed: Apple
  holds the distribution certificate's private key, and the Mac holds
  only a credential that can be revoked at once. First choice: the
  machine's managed account signed in to Xcode, with a limited role and
  "Access to Cloud Managed Distribution Certificate". Fallback, if that
  cannot run unattended (Xcode's sign-in expires and asks for a code): an
  App Store Connect API key, which must be an **Admin** key for cloud
  signing, kept in 1Password and fetched for the job through varlock,
  never in this repo. No exported `.p12` on the Mac either way. A spike
  decides between the two. (The Mac's disk is not encrypted, FileVault
  being off for auto-login, so whatever it can reach is only as safe as
  MacStadium's room: the reason for revocable credentials.)

What Apple's pages say, checked 2026-11-20 (links in the 2026-11-20
section of the research notes are the Apple Business guide's "service
access", "enrollment methods" and "access management" pages):

- A Managed Apple Account can sign up for the Developer Program or join
  a team, and can use App Store Connect, Xcode Cloud and TestFlight, but
  only once an administrator allows it: Settings > Access Management >
  Apple Services > Developer. It is off by default.
- The App Store is browse-only for a managed account (no purchases, free
  apps included): Xcode comes through Apps and Books or from
  developer.apple.com.
- TestFlight needs an address that can receive email, so not the
  reserved domain (`…appleaccount.com`).
- Each service can be limited to "managed devices only".
- A hand-enrolled Mac takes Blueprints assigned to the **user**; device
  Blueprints need Automated Device Enrollment.

## Found 2026-11-21: Apple Business cannot enrol this Mac

Signing the machine account in on the Mac (Device Management > Sign In
to Work or School Account) failed: "This device is assigned to a device
management service other than Apple Business." MacStadium keeps its
hardware in **its own** Apple Business Manager, so Apple's built-in
service refuses the Mac. MacStadium's documented route is a token
exchange with an **external** MDM (send them the MDM server's public
key; they add the Mac to that server record and it enrols by Automated
Device Enrollment). So, for this Mac:

- **The managed account stays the developer identity** (Xcode > Settings
  > Accounts), which needs no enrolment. The iOS work is not blocked.
  Its sign-in must stay allowed on any device, not "managed devices
  only", while the Mac is unmanaged.
- **Device management goes back to an external MDM** (SimpleMDM, as first
  researched), for the screen-recording setting and for Logic Pro
  assigned to the device. Either hand enrolment by SimpleMDM's link, or
  MacStadium's token exchange. Which of the two was decided on
  2026-12-07: see below.
- The custom configuration and the Blueprint made in Apple Business are
  unused for this Mac; the same `.mobileconfig` uploads to SimpleMDM.

## Decided (Kevin, 2026-12-07): enrol by hand in SimpleMDM

Research:
[docs/research/2026-12-07-managed-account-and-enrolment.md](research/2026-12-07-managed-account-and-enrolment.md).

- **The Mac is enrolled by hand in SimpleMDM**, by its enrolment link,
  approved on the Mac's screen. Nothing is needed from MacStadium. Per
  Apple, a Mac on macOS 11 or later enrolled this way is **supervised**
  (the 2026-11-05 research said it was not), so the screen-recording
  setting and apps assigned to the device both work.
- **No Apple account is signed in on the Mac itself** (System Settings >
  Apple Account, or the App Store). MacStadium's documentation says not
  to: Find My brings Activation Lock, and a Mac returned locked is
  charged for. A managed account could not fetch apps there anyway (the
  App Store is browse-only for it). The machine's managed account stays
  the developer identity inside Xcode, allowed on "Any device".
- **Logic Pro is assigned to the device**, not to an account, through
  SimpleMDM and a content token from Apple Business. Because Apple
  Business's built-in device management is on (since 2026-11-21), the
  token for that organisational unit cannot be downloaded: either turn
  the built-in service off (nothing is enrolled in it), or add a second
  organisational unit, download its token and buy Logic there.
- **MacStadium's token exchange is the fallback**, if hand enrolment is
  refused on this Mac: their account team assigns the Mac to our
  SimpleMDM server in their Apple Business Manager, then
  `sudo profiles renew -type enrollment` on the Mac (or a reimage, by
  ticket, which erases it).
- **A VM on the Mac (Tart or similar) is not a way round**: a VM cannot
  sign in to the App Store, so no Logic Pro, and its audio is partial.
  VMs stay for the clean-install tests above.
- **The SimpleMDM sign-in can lock or erase the Mac.** It gets a strong
  password and two-factor sign-in, kept in 1Password. Nothing is ever
  sent to the Mac but the screen-recording profile and the apps named
  here: no FileVault, passcode or software-update setting, which would
  end auto-login or move macOS under Dorico.

## Status

- [x] Apple Business Manager application submitted (Kevin, 2026-11-05).
  **Skip domain verification** for now: verifying `lightningjar.com`
  asks every personal Apple ID on that domain to change its address.
- [x] Apple approved the application (2026-11-05).
- [x] Ordered from MacStadium (2026-11-05): **M2.XL** (M2 Pro, 32 GB,
  2 TB, $349 a month) in **Dublin**, the only region with stock; no
  M4.L was offered. It came with **macOS 27.2** (no choice at order).
  Dorico 6.2.31 and Ableton Live 12 are listed as supported on macOS 27
  on Apple silicon (Steinberg's and Ableton's compatibility pages); some
  forum reports of crashes on 27.0/27.0.1. User `administrator`.
  Still to ask MacStadium: whether updates can be held; a pause that
  keeps the disk; a move to a US
  M4.L when one is free (model changes carry no penalty, they say).
- [x] Checked: `forceBypassScreenCaptureAlert` (Restrictions,
  `com.apple.applicationaccess`) is macOS 15.1+, not supervised-only,
  MDM-only (`allowmanualinstall: false`) and refused under User
  Enrollment, per Apple's device-management schema. So a whole-Mac
  enrollment approved by hand works: no wipe, nothing needed from
  MacStadium.
- [x] First access (2026-11-05): password changed (1Password), Homebrew,
  Tailscale as a system daemon (hostname `mac-bench`, 100.77.135.13),
  mosh (`brew shellenv` in `~/.zshenv`, so non-interactive shells find
  `mosh-server`; the firewall is off), Kevin's and the VM's keys. SSH is
  keys only (`/etc/ssh/sshd_config.d/100-keys-only.conf`), still open on
  the public address as the way back in if Tailscale fails.
- [x] Checked on the Mac: FileVault off, screen sharing on (reach it as
  `vnc://mac-bench` over Tailscale), sleep off, and a real audio device
  ("Mac mini Speakers").
- [x] Auto-login as `administrator`; a fresh login keychain ("Keychain
  Not Found" → Restore to Defaults); a restart came back logged in with
  Dorico reopened.
- [x] Dorico Elements 6.2.31 installed and activated (second Steinberg
  activation); Local Network allowed for Dorico, VSTAudioEngine6 and
  MediaBay, refused for the Download Assistant; no passwords saved in
  the keychain; Remote Control on, port 4560.
- [x] Bun 1.4.4, mac-bench cloned (tests 40/40 there), `.env.local`
  (mode 600), the launchd agent; Kevin clicked Allow. Dorico checks run
  from the VM against it (`MAC_BENCH_URL` default now `mac-bench`).
  Its PDFs are A4 (the Mac's region is Ireland); set Dorico's default
  paper size to Letter to match the MacBook if wanted.
- [x] Domain (2026-11-20): `lj.dev` added to Apple Business and verified
  (a TXT record at Vercel). The unverified website address Apple had on
  file from the application had no accounts on it; Apple's notice about
  it (update by 2026-12-03) needs nothing more, and that domain can be
  removed. Kevin's administrator account now signs in on `lj.dev`.
- [x] MDM chosen (2026-11-20): Apple Business's built-in device
  management, with the machine's managed account signed in. That choice
  failed on 2026-11-21 and SimpleMDM was chosen on 2026-12-07 (above).
  Superseded at the time:
  research ([docs/research/2026-11-05-mdm.md](research/2026-11-05-mdm.md))
  had recommended **SimpleMDM** (about $3 a month for one Mac, 30-day trial):
  custom profiles, Apps and Books assigned to the device, enrollment by
  link; confirm those in the trial. Runner-up Jamf Now. Apple's own MDM in
  the merged "Apple Business" (April 2026) needs a Managed Apple Account
  signed in on a hand-enrolled Mac, which we chose to avoid. Logic Pro
  ($199.99) needs macOS 26.1 or later; check that US-bought licences
  install on the Mac in Ireland.
- [x] Route chosen (2026-12-07): hand enrolment in SimpleMDM, above.
  The Mac before enrolment, read over SSH that day: not enrolled
  (`Enrolled via DEP: No`, `MDM enrollment: No`), FileVault off,
  auto-login as `administrator`, the helper healthy (Dorico connected,
  `ax.trusted` true). The one profile on it, "ManagedSettings User
  Settings" (installed 2026-11-04, before we had the Mac, not by MDM),
  is macOS's own and stays.
- [ ] Enrolled in SimpleMDM, the screen-recording profile installed
  (steps 6 to 10 below).
- [ ] Write the setup script in this repo: Homebrew bundle (Tailscale as
  a system daemon, BlackHole, Bun, git), clone, `.env.local` from
  1Password, the launchd agent; plus the settings that can't be scripted
  (auto-login with FileVault off, Dorico's Remote Control, the MDM
  profile).
- [ ] Write the "before you cancel" checklist: deactivate Dorico in
  Steinberg's Activation Manager, deauthorize Ableton, sign the machine
  account out and remove the Mac from Apple Business's device
  management, then cancel. As of 2026-12-07 the last part reads: sign the machine
  account out of Xcode, remove the Mac from SimpleMDM (releasing its app
  licences), confirm no Apple account is signed in and Find My is off
  (MacStadium charges for a Mac returned locked), then cancel.

## Next: pick up here

Dorico is done (above). In order; **K** is Kevin's, in Apple's consoles
or on the Mac's screen, **C** is Claude's, over SSH or in this repo.

### Accounts and Apple Developer

Done (2026-11-21): the machine's managed account exists on `lj.dev`,
accepted its invitation to the developer team with the Developer role
and the two permissions in step 5, and is signed in to Xcode on the Mac.
It stays on "Any device" (step 4's "managed devices only" does not
apply while no service of ours manages its sign-in). The steps are kept
as the record of what was done.

1. **K** Mail: make sure every managed account's sign-in name receives
   mail on `lj.dev` (an alias in Proton is enough), the administrator's
   included.
2. **K** Apple Business > Settings > Access Management > Apple Services
   > Developer: allow the Apple Developer Program.
3. Done (2026-11-21): the existing Developer Program membership, under
   the personal Apple ID, is an organisation's. Nothing to convert.
4. **K** Create the machine's managed account on `lj.dev` (a mailbox or
   alias first), with a plain staff role and a trusted phone number
   Kevin controls for its sign-in codes. Limit it to managed devices
   only and turn off the services it does not need (Access Management).
5. **K** In App Store Connect > Users and Access (the membership being
   an organisation's): invite Kevin's managed account as Admin, and the
   machine account as **Developer**, with "Access to Certificates,
   Identifiers & Profiles" and then "Access to Cloud Managed
   Distribution Certificate" (the second can be ticked only once the
   first is; seen in the console 2026-11-21). "Access to Cloud Managed
   Developer ID Certificate" stays grey for a Developer and is not
   needed: Developer ID is for Mac software sold outside the App Store.
   The machine account does not create app records: Kevin creates the
   app once. Each accepts the invitation from its `lj.dev` mailbox.

### Enrolling the Mac

Steps 6 to 10 as first written (Apple Business's built-in service, the
machine account signed in under Device Management) failed on 2026-11-21:
see "Found 2026-11-21". They are replaced by these.

6. **K** SimpleMDM: start the 30-day trial (no card needed), with a
   Lightning Jar address, a strong password and two-factor sign-in, all
   in 1Password. Kevin signs up as himself: this is the administrator's
   sign-in to SimpleMDM's console, and the Mac never uses it (the Mac
   holds only the enrolment profile). More people can be invited later
   (Settings > Users), each with a role that limits what they may do.
7. **K** The push certificate, which SimpleMDM asks for first: download
   its request file, upload it at Apple's Push Certificates Portal
   (identity.apple.com/pushcert) signed in with Kevin's managed
   administrator account, and upload the certificate Apple returns. It
   is renewed every year **with the same Apple account**: note the
   account and the date in 1Password.
8. **K** In SimpleMDM, before any Mac is enrolled: look at what the
   default group would send to a new Mac (profiles, apps, an agent,
   update or security settings) and switch off anything that is not
   ours. Make a group for the Mac, upload
   `profiles/screen-capture.mobileconfig` as a custom configuration
   profile, **as a device profile** (the macOS option on the upload
   form), and assign it to that group. Create an enrolment for the
   group; it gives a link.
9. **K** On the Mac, over screen sharing: open the link in Safari,
   download the profile, and approve it in System Settings > General >
   Device Management (the administrator's password). Do not restart
   until step 10 has passed.
10. **C** Check over SSH: `profiles status -type enrollment` says
    "MDM enrollment: Yes (User Approved)"; the screen-recording profile
    is installed; FileVault is still off (`fdesetup status`); auto-login
    and the helper still work (`bin/mac-bench dorico --health`, then one
    real Dorico check). Then a restart, and the same checks again. The
    monthly prompt itself can only be seen not to come back. If the
    enrolment is refused, stop and take the fallback (MacStadium's token
    exchange, above).

### Apps

11. **K** Xcode: assign it through Apps and Books (free), or download it
    from developer.apple.com. **C** then installs the simulators and
    sets up the iOS project's checks, as the Dorico checks were.
12. Logic Pro ($199.99, macOS 26.1 or later), after step 10.
    **K** In Apple Business, make the content token downloadable: turn
    the built-in device management off, or add a second organisational
    unit (see the 2026-12-07 decision). Download the token (Settings >
    Organizational Units) and upload it to SimpleMDM. Buy one Logic Pro
    licence in Apps and Books, in the same organisational unit as the
    token. In SimpleMDM, assign Logic Pro to the Mac's group **by
    device**. **C** checks over SSH that it installed with no Apple
    account signed in. To confirm then: that a US-bought licence
    installs on the Mac in Ireland. **K** opens it once over screen
    sharing for its sounds and first-run prompts. The token lasts a
    year and dies if the password of the account that downloaded it
    changes: note the date in 1Password.
13. Seen on the Mac on 2026-12-07: `Ableton Live 12 Standard.app` is
    in `/Applications`. Nothing here records who installed it, on which
    account it was bought or whether it is authorized: **K** to say, and
    this step is then rewritten. As first written:
    **Ableton Live: buy a licence.** Kevin has only ever had a trial, so
    nothing is authorized anywhere yet. To decide: which edition (Intro,
    Standard or Suite: the converter tests may need Suite's devices to
    open real-world projects), and whose account it's bought on (a
    Lightning Jar account). Then install from ableton.com, authorize it
    on the cloud Mac (one of the licence's two authorizations), and open
    it once to clear first-run prompts.
14. **First DAW automation spike:** what Stem Shovel's converter tests
    need from each DAW (open a project, export or bounce, read results),
    and how to drive them. Plan it like the Dorico checks: spike,
    design, then build.

### The iOS app: build, test, sign and upload on mac-bench

15. Done (2026-11-21): Xcode 27.2 downloaded from developer.apple.com
    and installed by hand (it was not in Apple Business's app
    catalogue), with the iOS 27.2 SDK and simulator; the machine account
    is signed in under Settings > Accounts; "External Agent Access" set
    to "While Xcode is Open". `xcode-select` still points at the Command
    Line Tools (changing it needs root), so jobs set
    `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`.
    First check from the VM, over SSH: a throwaway app generated with
    XcodeGen (Homebrew) built and its unit test passed in the iPhone 17
    simulator, unsigned, in 55 seconds.
    Signing, first findings (2026-11-21, FINDINGS): `xcodebuild` cannot
    sign over SSH ("User interaction is not allowed"); inside the
    logged-in session it reaches the account. The SSH attempt left an
    Apple Development certificate with no key, to be removed and made
    again in Xcode's Manage Certificates (**K**). Signing jobs will run
    through the helper.
    **It works end to end (2026-11-21).** The first real app (a private
    repository, an XcodeGen project) was archived, exported and uploaded
    to App Store Connect from the VM, each signed step run inside the
    Mac's logged-in session by a one-shot launch agent. The archive is
    signed with the machine account's Apple Development certificate; the
    export is signed by Apple's cloud-managed "Apple Distribution"
    certificate (Xcode's remote signing), so no distribution key is on
    the Mac. What it took beyond the plan: Kevin registers the app's
    bundle ID (a Developer may not: "You aren't authorized to register a
    new AppID") and creates the app record; the machine account must be
    given access to that app under Users and Access, or Xcode's lookup of
    the app comes back empty ("Error Downloading App Information"); the
    team ID goes on the command line (`DEVELOPMENT_TEAM=…`), not in the
    repository. Kevin registered the Mac as a test device of the team
    on 2026-11-23 (a Developer may not), which a build that runs on the
    Mac itself needs.
16. **C** Spike, signing and upload (build and simulator tests are
    proven, above); needs the team ID and an app record from Kevin: an archive with automatic, cloud-managed signing
    (`-allowProvisioningUpdates`); an upload to App Store Connect. Find
    out how long Xcode's sign-in lasts unattended, and whether the
    machine account's role is enough. If it is not workable, the
    fallback is an Admin App Store Connect API key from 1Password
    (`-authenticationKeyPath`, `-authenticationKeyID`,
    `-authenticationKeyIssuerID`), which Kevin creates.
17. **C** Next: design and build the job as the Dorico checks were: a
    `mac-bench` command the VM calls, one job at a time, logs back to
    the VM, nothing secret in this repo.

## Later
- [ ] Install DaVinci Resolve on the Mac under the managed account
  (Kevin, 2026-12-07). A managed account cannot fetch apps from the App
  Store, so "under the managed account" means one of: the App Store
  edition assigned to the device through SimpleMDM, as Logic Pro is
  (after step 10; to check that it is in Apple Business's catalogue), or
  Blackmagic's own download, registered with a Lightning Jar address.
  The purpose is generating motion-graphics videos by automation.
  Looked up 2026-12-07: scripting and automation are Studio features
  (Blackmagic's Studio page lists "Python and LUA scripting, along with
  developer APIs" under Studio; the README shipped with the app is "the
  Scripting API for DaVinci Resolve Studio", and gives `-nogui` for
  running with no interface); several third-party guides say the free
  edition refuses scripts started from outside the app. So: **Studio**
  ($295, current version 21), recommended as Blackmagic's own download
  with its activation key rather than the App Store edition, which is
  sandboxed and reported to lack features (not confirmed for
  scripting). Kevin to decide. Still to check: that it runs on macOS
  27.2, and how many activations a key carries.
- [ ] Rebuild it once from the script early, before anything depends on it.
- [ ] Free the MacBook: Remote Login off; the helper can stay or be
  removed (`launchctl bootout gui/$UID/dev.lj.mac-bench`); deactivate
  Dorico there only if the three Steinberg activations run short.

## Licences on the cloud Mac

- Dorico: one of three Steinberg activations.
- Ableton Live: Live 12 Standard is installed (seen 2026-12-07); its
  licence and authorization are not recorded here yet. As planned: the
  cloud Mac takes one of the licence's two authorizations.
- Logic Pro: the organisation's own copy, assigned to the device
  through SimpleMDM (not yet bought).
