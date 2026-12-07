#!/usr/bin/env python3
"""Feature inventory: every feature Lee has shipped must still be in the code.

Usage: python3 guard/features.py [src dir]   (default: src)
Each check is (feature, file, text that must appear). Must pass 100% before any update ships.
When a new feature ships, add it here.
"""
import os, sys

SRC = sys.argv[1] if len(sys.argv) > 1 else 'src'
C = 'components/'
CHECKS = [
    # Header and switcher
    ('Header: name switcher', C + 'Header.jsx', 'aria-haspopup'),
    ('Header: Day/Night button', C + 'Header.jsx', 'Night'),
    ('Who is checking? modal', C + 'WhoIsCheckingModal.jsx', 'checking'),
    ('Switcher: Add a person', C + 'WhoIsCheckingModal.jsx', 'Add a person'),
    ('Switcher: Follow with a family code', C + 'WhoIsCheckingModal.jsx', 'family code'),
    # Today
    ('Today: latest reading', C + 'TodayView.jsx', 'Latest reading'),
    ('Today: morning/evening rows', C + 'TodayView.jsx', 'Morning'),
    ('Today: Done pill', C + 'TodayView.jsx', 'Done'),
    ('Today: Pending pill', C + 'TodayView.jsx', 'Pending'),
    ('Today: Log a reading', C + 'TodayView.jsx', 'Log a reading'),
    ('Today: About this tracker link', C + 'TodayView.jsx', 'About this tracker'),
    ('Rest card', C + 'BreathingCard.jsx', 'Rest before your reading'),
    ('Rest card: 5 minutes (AHA recommended)', C + 'BreathingCard.jsx', 'AHA recommended</span>'),
    ('Rest card: 1-minute timer for 2nd reading', C + 'BreathingCard.jsx', '1-minute timer for 2nd reading'),
    ('Second reading lands in the same session', 'App.jsx', 'return last.session'),
    ('Rest card: log rested', C + 'BreathingCard.jsx', 'Log a reading now'),
    ('Rest card: How to sit button', C + 'BreathingCard.jsx', '<HowToSit'),
    ('How to sit: picture', C + 'HowToSit.jsx', 'how-to-sit.jpg'),
    ('How to sit: step by step', C + 'HowToSit.jsx', 'Show me step by step'),
    ('How to sit: before you start', C + 'HowToSit.jsx', 'Use the bathroom first.'),
    ('How to sit: cuff wording (AHA)', C + 'HowToSit.jsx', 'bottom edge just above the bend of your elbow'),
    ('How to sit: AHA credit', C + 'HowToSit.jsx', 'Based on American Heart Association guidance.'),
    # Reading form and result
    ('Form: top number', C + 'ReadingForm.jsx', 'Top number'),
    ('Form: bottom number', C + 'ReadingForm.jsx', 'Bottom number'),
    ('Form: pulse', C + 'ReadingForm.jsx', 'Pulse (optional)'),
    ('Form: Save anyway guardrail', C + 'ReadingForm.jsx', 'Save anyway'),
    ('Crisis flow: re-test timer', C + 'CrisisActions.jsx', 'Re-test in 1 minute'),
    ('Crisis flow: Call 911 right under "Severe: Act Now" (symptoms wording)', C + 'FeedbackCard.jsx', 'aria-label="Having symptoms? Call 911"'),
    ('Crisis flow: symptom list under the 911 button', C + 'FeedbackCard.jsx', 'vision changes, or trouble speaking'),
    ('Crisis flow: editing a reading to Severe shows the crisis steps', 'App.jsx', "Changed to a very high reading"),
    ('Crisis flow: Today shows 911/re-test for an hour after a Severe reading', C + 'TodayView.jsx', '<SevereNow'),
    ('Crisis flow: heart attack signs', C + 'CrisisActions.jsx', '<HeartAttackSigns folded'),
    ('Second reading card', C + 'SecondReading.jsx', 'Log my second reading'),
    ('Second reading: skip', C + 'SecondReading.jsx', 'Skip for now'),
    ('Second reading: shown after first', 'App.jsx', 'offerSecond'),
    ('Second reading: Today prompt (cuff and typed)', C + 'TodayView.jsx', '<SecondReadingNudge'),
    ('Second reading: cuff steps', C + 'SecondReading.jsx', 'on your cuff'),
    ('Second reading: average shown', 'App.jsx', 'Average of your'),
    ('Second reading: family alert says the average', 'App.jsx', "avg: { n: check.readings.length"),
    ('Server: first alert waits for the second reading', '../supabase/functions/notify-family/index.ts', 'planAlerts('),
    ('Server: Skip sends the held alert', '../supabase/functions/notify-family/index.ts', "action === 'release'"),
    ('Server: cron flush', '../supabase/functions/notify-family/index.ts', "action === 'flush'"),
    ('SQL: alert hold queue + cron', '../supabase/schema.sql', 'bp-alert-flush'),
    ('App: Skip releases the family alert', 'App.jsx', 'fam.releaseAlerts([r.id])'),
    ('App: one-time family notice', 'App.jsx', 'announceTwoReadings'),
    ('Family phones: two-readings note', C + 'TodayView.jsx', '<TwoReadingsInfo'),
    ('Evening Blessing', C + 'EveningBlessing.jsx', 'Return'),
    # About
    ('About: emergency box', C + 'AboutTracker.jsx', 'In an emergency, call 911'),
    ('About: 180/120 retest', C + 'AboutTracker.jsx', 'wait 1 minute and test again'),
    ('About: heart attack signs', C + 'AboutTracker.jsx', '<HeartAttackSigns />'),
    ('Heart attack signs: chest discomfort', C + 'HeartAttackSigns.jsx', 'Chest discomfort'),
    ('Heart attack signs: other signs', C + 'HeartAttackSigns.jsx', 'Feeling lightheaded'),
    ('About: AHA categories', C + 'AboutTracker.jsx', 'What the labels mean'),
    ('About: privacy', C + 'AboutTracker.jsx', 'Your privacy'),
    # History
    ('History: average', C + 'HistoryView.jsx', 'Average:'),
    ('History: morning/evening averages', C + 'HistoryView.jsx', '{label} avg'),
    ('History: target', C + 'HistoryView.jsx', 'Target: under'),
    ('History: best streak', C + 'HistoryView.jsx', 'Best streak'),
    ('History: averages count each check once', C + 'HistoryView.jsx', 'checkAvg('),
    ('Reading details: from the cuff', C + 'ReadingDetails.jsx', 'From the cuff'),
    # Doctor
    ('Doctor: my doctors', C + 'MyDoctors.jsx', 'doctors'),
    ('Doctor: medications', C + 'MyMeds.jsx', 'My medications'),
    ('Doctor: Take picture button under the camera', C + 'LiveCam.jsx', 'Take picture\n'),
    ('Doctor: use the phone camera when the live view is off', C + 'LiveCam.jsx', 'Use the phone&rsquo;s camera instead'),
    ('Doctor: confirm step', C + 'MyMeds.jsx', 'Does this look right?'),
    ('Scanner: marker to color over private info', C + 'MyMeds.jsx', 'data-testid="marker-line"'),
    ('Scanner: marker tip above the finger', C + 'MyMeds.jsx', 'data-testid="marker-tip"'),
    ('Scanner: line thickness slider over the photo', C + 'MyMeds.jsx', 'Line thickness'),
    ('Scanner: tapered thickness slider (Lee drawing)', C + 'MyMeds.jsx', 'thickness-slider'),
    ('Scanner: undo / start over', C + 'MyMeds.jsx', '>Undo<'),
    ('Scanner: move a marker line (middle box)', C + 'MyMeds.jsx', "'mid', 'Move the line'"),
    ('Scanner: tilt a marker line (end boxes)', C + 'MyMeds.jsx', 'Turn the line from this end'),
    ('Scanner: photo tip under the scan button', C + 'LiveCam.jsx', 'photo-tip'),
    ('Scanner: live camera under the scan button', C + 'MyMeds.jsx', '<LiveCam'),
    ('Scanner: live camera takes the picture', C + 'LiveCam.jsx', 'live-cam-shoot'),
    ('Scanner: camera only after Tap to scan', C + 'LiveCam.jsx', 'Tap to scan'),
    ('Scanner: BP Diary camera question with Always allow', C + 'LiveCam.jsx', 'Always allow'),
    ('Scanner: undo arrow at the photo corner', C + 'MyMeds.jsx', 'undo-icon'),
    ('Scanner: aim bubble before drawing (Lee, Dec 7)', C + 'MyMeds.jsx', 'aim-bubble'),
    ('Scanner: marker icon pointer (Lee icon)', C + 'MyMeds.jsx', 'marker-icon'),
    ('Scanner: marker and slider stay put when zoomed', C + 'MyMeds.jsx', 'ref={frameRef}'),
    ('Scanner: photo as big as fits', C + 'MyMeds.jsx', 'window.innerHeight * 0.58'),
    ('Scanner: asks before closing the cover screen', C + 'MyMeds.jsx', 'Stop scanning?'),
    ('Scanner: scan button above the medicine list', C + 'MyMeds.jsx', 'The scan button comes first'),
    ('Scanner: photo does not pop out on iPhone', C + 'MyMeds.jsx', "WebkitTouchCallout: 'none'"),
    ('Scanner: tells her to cover what AI should not read, incl. barcode', C + 'MyMeds.jsx', 'so AI can&rsquo;t read them'),
    ('Scanner: marker lines burned into the sent photo', 'lib/scan.js', 'ctx.lineWidth = st.w * w'),
    ('Scanner: works without family sharing (phone scan key)', 'lib/sync.js', '{ deviceKey: scanKey() }'),
    ('Server: scan with a phone key', '../supabase/functions/notify-family/index.ts', "rpc('bp_scan_device'"),
    ('SQL: per-phone scan limits', '../supabase/schema.sql', 'function public.bp_scan_device'),
    ('Scanner: zoom slider on the cover screen (Lee drawing)', C + 'MyMeds.jsx', 'data-testid="zoom-slider"'),
    ('Scanner: zoom slider style', 'index.css', '.zoom-range'),
    ('Doctor: PDF', C + 'DoctorReport.jsx', 'PDF'),
    ('Doctor: copy summary', C + 'DoctorReport.jsx', 'Copy Summary'),
    ('Doctor: print', C + 'DoctorReport.jsx', 'Print'),
    ('Report: averages count each check once', 'lib/summaryText.js', 'checkAvg('),
    # Me
    ('Me: name', C + 'Settings.jsx', 'What should we call you?'),
    ('Me: target', C + 'Settings.jsx', 'My target blood pressure'),
    ('Me: second reading setting', C + 'Settings.jsx', 'Offer a second reading'),
    ('Me: reminders', C + 'Settings.jsx', 'Reminders'),
    ('Me: backup', C + 'Settings.jsx', 'Backup'),
    ('Me: doctors pointer', C + 'Settings.jsx', 'Open my doctors'),
    ('Me: family sharing', C + 'FamilySharing.jsx', 'family'),
    ('Me: followers', C + 'FollowersCard.jsx', 'Following'),
    ('Me: cuff card', C + 'CuffCard.jsx', 'Blood pressure cuff'),
    ('Me: cuff link', C + 'CuffCard.jsx', 'Copy cuff link'),
    ('Me: validated monitor link', C + 'CuffCard.jsx', 'validatebp.org/devices'),
    ('Settings default: second reading on', 'lib/storage.js', 'secondReading: true'),
    ('Reactions', C + 'Reactions.jsx', 'heart'),
    ('Reactions: 🧐 Could be better', C + 'Reactions.jsx', "meh: 'Could be better'"),
    ('SQL: allows the 🧐 reaction', '../supabase/schema.sql', "'heart', 'better', 'meh', 'worried'"),
    ('Server: 🧐 reaction alert', '../supabase/functions/notify-family/index.ts', "job.emoji === 'meh'"),
]

fails = 0
for name, f, needle in CHECKS:
    p = os.path.join(SRC, f)
    ok = os.path.exists(p) and needle in open(p, encoding='utf8').read()
    if not ok:
        fails += 1
        print('MISSING:', name, f'({f}: "{needle}")')
print(f'{len(CHECKS) - fails}/{len(CHECKS)} features present.')
sys.exit(1 if fails else 0)
