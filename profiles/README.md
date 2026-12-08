# Configuration profiles for the cloud Mac

Uploaded by hand to SimpleMDM as a custom configuration profile, as a
device profile, and assigned to the Mac's group (the plan, steps 6 to 10).
First made for Apple Business's built-in service, which refused the Mac
(FINDINGS). Nothing here is secret.

- `screen-capture.mobileconfig`: Restrictions
  (`com.apple.applicationaccess`) `forceBypassScreenCaptureAlert = true`,
  so macOS stops asking each month whether apps already allowed to record
  the screen may continue. It only works through device management
  (macOS 15.1 or later): installing the file by hand does nothing.
