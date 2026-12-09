# Unique vehicle counting

For a horizontal line, a box center moves toward the top or bottom of the image. For a vertical line, it moves left or right. Set the line coordinate as a fraction of height from the top or width from the left. The default is 0.5. The counter treats a band of 0.5% of the frame dimension on either side as neutral to reduce jitter at the line.

A crossing needs stable observations on opposite sides for the same track ID. An ID is counted at most once per direction. For example, an ID observed down, up, and then down again adds two events and one distinct crossing ID. Movement shown beside a track measures changes in the box center along the counting axis. A first observation or very small movement leaves direction unavailable.

The event time is interpolated between the two stable box-center positions using source-video time. The frame index refers to the later frame that confirmed the change. The counter allows short gaps between observations of the same ID, up to the tracker's lost-frame buffer, and resets the previous side after a longer gap. It cannot locate the exact crossing during an occlusion. If ByteTrack issues a new ID, the counter starts a new history for that ID. A single physical vehicle can therefore add multiple IDs or lose a crossing during a track switch.

For class-wise unique totals, each ID contributes once using its most frequent detected class. Ties keep the earliest observed class among the tied classes. Crossing events retain the majority class as of confirmation, so later classifications may change an ID's final summary class.

The counter tests exercise both line orientations and both directions, band jitter, first observations, repeated crossings, short and long observation gaps, new IDs, timestamps and class totals. The pipeline test supplies mocked tracks to verify detection counts remain separate and event data reaches the annotation and CSV exports. The actual ByteTrack test retains the ID over a one-frame detection gap.

The 75-frame highway run produced 9 distinct IDs and 4 crossing events from 4 IDs. The 469-frame urban run produced 89 distinct IDs and 7 crossing events from 6 IDs. Neither CSV contained a repeated ID-and-direction pair. The urban audit found overlapping IDs for one delivery van and a likely spurious right event when an ambulance detection overlapped a neighbouring bus. These cases affect physical-vehicle totals and cannot be detected by the duplicate-pair check alone. [Tracking validation](tracking_validation.md) · [Manual review CSV](urban_tracking_review.csv)
