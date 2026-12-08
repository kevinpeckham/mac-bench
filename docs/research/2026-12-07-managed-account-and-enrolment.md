# A company-managed Apple account on a rented MacStadium Mac, researched 2026-12-07

The question: how the cloud Mac gets its own company-managed Apple
account, Logic Pro without a personal Apple ID, and no monthly
screen-recording prompt, given that Apple Business's built-in device
management refused to enrol it on 2026-11-21 (FINDINGS). Also asked:
whether a macOS VM on the Mac (Tart or similar) is a way round.

Legend, as in the 2026-11-05 notes: **[V]** read on the vendor's or
Apple's own page today. **[3P]** a third party's page. **[U]** unverified
or inferred.

## The answer in short

- Enrol the Mac **by hand in a third-party device-management service**
  (SimpleMDM). It needs nothing from MacStadium, the Mac ends up
  supervised, and both things we want (the screen-recording setting and
  Logic Pro assigned to the device) work that way.
- **No Apple account is signed in on the Mac itself.** MacStadium says
  not to, and a managed account could not fetch apps there anyway. The
  machine's managed account stays where it is: inside Xcode.
- **A VM does not solve it**: no App Store apps in a VM, so no Logic Pro.

## 1. What MacStadium's documentation says

- **MacStadium owns the registration.** "On MacStadium, MacStadium owns
  the ABM registration for your hardware, and you connect your MDM server
  to it through a token exchange." **[V]**
  https://docs.macstadium.com/remote-desktop-vdi/configuration/apple-business-manager-and-mobile-device-management-with-macstadium
- **The token exchange**, for bare metal Macs and Orka hosts: MacStadium
  creates a server entry for the customer in its own Apple Business
  Manager; the customer sends the public key of their service to "your
  MacStadium account team"; MacStadium returns a server token; the
  customer uploads it to their service; MacStadium adds the hardware to
  that entry; "devices auto-enroll". Named services: Jamf Pro, Iru
  (formerly Kandji), Workspace ONE, Microsoft Intune. SimpleMDM is not
  named; the token is Apple's standard one, so it should work **[U]**.
  The page says nothing about a single Mac, a price or a minimum. **[V]**
  (same page)
- **Nothing about releasing a Mac** from MacStadium's Apple Business
  Manager, or letting a customer add it to their own. **[V]** (absent
  from every page read)
- **Do not sign an Apple account into the Mac itself.** "Don't sign the
  Mac itself into an Apple ID through System Settings > Apple Account or
  the App Store. Signing in there can enable iCloud and Find My, which
  triggers Activation Lock on the hardware." Sign in "only from inside a
  tool that needs an Apple ID (such as Xcodes.app or Apple's Developer
  Portal)". "Machines returned with Find My Mac enabled are subject to
  recovery fees." Before returning the Mac: sign out and confirm Find My
  is off. The page does not distinguish a Managed Apple Account from a
  personal one. **[V]**
  https://docs.macstadium.com/iaas/bare-metal-macs/common-tools ,
  https://docs.macstadium.com/iaas/bare-metal-macs/2018-mac-mini-deactivation-process.md
- **A reimage is by ticket**: it erases the Mac and installs a clean
  macOS, about an hour offline once started. **[V]**
  https://docs.macstadium.com/iaas/iaas-faqs/how-do-i-request-a-reimage.md
- **Tickets** are opened in the portal (Support Center > Create Ticket,
  with the Mac's subscription selected). **[V]**
  https://docs.macstadium.com/macstadium/support/service-desk-guide.md
- **MacStadium expects customers to manage these Macs.** Its helpdesk
  guide has a step "Check your MDM configuration: If the Mac is enrolled
  in your mobile device management (MDM) solution…". **[V]** (same page)

## 2. What Apple's pages say

- **A hand-enrolled Mac is supervised.** "Mac computers are also
  supervised if they: Have macOS 11 or later and enroll in a device
  management service using account-driven Device Enrollment or
  profile-based Device Enrollment." **[V]**
  https://support.apple.com/guide/deployment/about-device-supervision-dep1d89f0bff/web
  This corrects the 2026-11-05 note, which said a hand-enrolled Mac is
  "not supervised".
- **The screen-recording setting.** Apple's schema gives
  `forceBypassScreenCaptureAlert` as macOS 15.1 or later, not installable
  by hand, forbidden under User Enrollment, with no supervision flag
  **[V]**
  https://github.com/apple/device-management/blob/release/mdm/profiles/com.apple.applicationaccess.yaml
  ; Apple's deployment guide lists it as supervised **[V]**
  https://support.apple.com/guide/deployment/restrictions-for-mac-depba790e53/web
  . The two disagree, and it does not matter: a hand-enrolled Mac is
  supervised.
- **A managed account cannot get apps from the App Store.** "Users can
  browse, but not purchase, paid or free apps and content", and "Use
  Managed Distribution to deploy content in a scalable way to managed
  devices." So Logic Pro reaches a Mac only through device management,
  or through a personal Apple ID. **[V]**
  https://support.apple.com/guide/business/axm171b3ee95/web
- **A managed account cannot use Find My** ("The app appears, but the
  user can't use it") **[V]** (same page). So Activation Lock should not
  arise from one **[U]**: MacStadium's rule makes no such exception.
- **Where a managed account may sign in** is an organisation setting:
  "Any device (default)", "Managed devices only" or "Supervised devices
  only", the last two meaning a device "managed by a device management
  service that supports the Get Token endpoint". **[V]**
  https://support.apple.com/guide/business/axm53xk34bq/web
  Not every service supports that endpoint (Fleet added it in 2026
  **[3P]** https://github.com/fleetdm/fleet/issues/45829 ), so the
  machine account stays on "Any device" unless SimpleMDM is shown to
  support it.
- **Apple's fix for our error** is on the other organisation's side: "If
  the device was purchased for your organization and is associated with
  another MDM, an administrator can change it to either Unassigned or
  Apple Business Essentials in the MDM server before you enroll the
  device". **[V]** https://support.apple.com/en-us/101998
- **A Mac already in use can enrol by Automated Device Enrollment
  without an erase**: for a Mac whose serial number appears in Apple
  Business and is assigned to a service, `sudo profiles renew -type
  enrollment`. **[V]** (the supervision page above) This is the command
  the token-exchange route would use.
- **The content token and the built-in service exclude each other.** A
  third-party service assigns app licences through a content token from
  Apple Business. "If you have the built-in device management service
  turned on, the option to download the token for that organizational
  unit won't appear." The way round Apple gives: an additional
  organisational unit, with the licences bought in or transferred to it.
  A token lasts one year, and dies when the password of the account that
  downloaded it changes. **[V]**
  https://support.apple.com/guide/business/manage-content-tokens-axme0f8659ec/web
  We turned the built-in service on on 2026-11-21, so this applies.

## 3. Enrolling a rented Mac by hand: what others do

- **AWS publishes a script** that enrols its rented Macs (EC2 Mac) in a
  customer's service by profile, with no Apple Business Manager
  involved. **[V]**
  https://github.com/aws-samples/amazon-ec2-mac-mdm-enrollment-automation
- **MacStadium's own guide for its virtual desktops** enrols by profile
  and notes that "Macs enrolled via profile-based Device Enrollment …
  are supervised. ABM is not required for supervision on macOS 11+."
  **[V]** https://docs.macstadium.com/remote-desktop-vdi/configuration/mdm-enrollment
- **Not found:** anyone reporting that a third-party service refuses a
  hand enrolment because the serial number is assigned in another
  organisation's Apple Business Manager. Apple's built-in service
  checked; nothing says others do. **[U]** until tried on this Mac.

## 4. SimpleMDM

- **$3.00 a device a month** billed monthly, $2.50 billed annually, no
  contract; a 30-day trial with every feature and unlimited devices.
  **[V]** https://simplemdm.com/pricing/
- Setting up starts with a push certificate, then enrolments, groups and
  profiles. **[V]** https://simplemdm.com/getting-started/
- Whether it supports the Get Token endpoint, and what its default group
  sends to a new Mac, were not found: check both in the console before
  enrolling. **[U]**

## 5. A macOS VM on the Mac (Tart and others)

- **No App Store in a VM.** "Any that check their App Store credentials
  will fail, as a VM can't be signed into the App Store." **[3P]**
  https://eclecticlight.co/2026/04/29/virtualisation-on-apple-silicon-macs-is-different/
  Parallels says the same and attributes it to Apple's framework **[3P]**
  https://kb.parallels.com/en/128867 . So no Logic Pro.
- **Audio "appears to be only partially supported"** in macOS VMs
  **[3P]** (the first article), which is poor for testing DAWs.
- **Signing in to an Apple account in a VM** needs macOS 15 or later on
  both host and guest, in a VM created on 15 or later **[3P]** (same
  article). A search result described a sign-in failing in a current
  Tart VM (https://developer.apple.com/forums/thread/838382); the thread
  itself could not be read **[U]**.
- **Automated Device Enrollment is not available for VMs**: "Apple
  identifies VM hardware identifiers as virtual and blocks
  auto-enrollment. This cannot be worked around." A VM enrols by profile,
  like the host. **[V]**
  https://docs.macstadium.com/remote-desktop-vdi/configuration/customer-environment-tips
- **A VM's identity is not in MacStadium's registration**, so Apple's
  built-in service might accept one. No report of anyone doing it. **[U]**
- **Tart** has been maintained by OpenAI since 2026-06-05 and is
  licensed FSL-1.1-ALv2; the old usage limits and prices no longer apply
  **[V]** https://tart.run/ . Apple's licence allows two macOS VMs
  running on a Mac, for development and testing. **[3P]** (the first
  article)
- VMs stay right for what the plan already gives them: clean-install and
  upgrade tests.

## 6. The routes compared

| Route | Needs | Result |
|---|---|---|
| Hand enrolment in SimpleMDM | Kevin approves a profile on the Mac's screen | Supervised; the screen-recording profile and device-assigned apps work. Chosen 2026-12-07. |
| MacStadium's token exchange | Their account team; then `sudo profiles renew -type enrollment`, or a reimage | Supervised, and re-enrols by itself after a reimage. More than one Mac needs; kept as the fallback. |
| Apple Business's built-in service | MacStadium unassigning or releasing the serial number | Not offered in their documentation. |
| The managed account signed in at system level | Nothing (the account is on "Any device") | iCloud storage only: no apps, no screen-recording setting, and against MacStadium's rule. |
| A VM | Tart or similar | No Logic Pro; audio partial. |

## Not confirmed

- That hand enrolment goes through on this Mac (section 3).
- That MacStadium does the token exchange for one Mac, or with SimpleMDM.
- That a Logic Pro licence bought on the US store installs on a Mac in
  Ireland (open since 2026-11-05).
- That a second organisational unit's content token works with SimpleMDM
  while the built-in service stays on in the first.
