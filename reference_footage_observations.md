# Reference Footage: Observations and Challenges

This document records the observations made while reviewing the three reference videos supplied for the assessment.

## Video 1 – Phone Camera

- Recorded using a phone camera from a corner position at approximately eye level.
- The footage shows two doors positioned along the same line.
- People enter and leave through both doors.
- Both doors are visible in the recording.

**Observation:** This footage appears to be the most suitable starting point for testing the people-detection, tracking, and bidirectional-counting application.

## Video 2 – CCTV Camera

- Recorded by a CCTV camera positioned in an upper corner.
- People are moving along the pavement beside the road.
- The entrance is near the lower-right corner of the footage.
- The entrance is not fully visible.
- People entering can be seen, but their movement into the entrance is not always clear.

**Challenge:** The partially visible entrance may make it difficult to determine and confirm whether a person has entered.

## Video 3 – Stock Footage

- The footage is a combination of multiple video clips.
- It shows multiple shops.
- People enter different shops through different entrances.
- The footage therefore contains multiple possible entrance locations.
- One shop appears to be the main focus because people can be seen entering that shop.

**Challenges:**
- A single counting boundary may not work across all the different clips and shop entrances.
- The counting boundary may need to be configured separately for different scenes or entrances.
- The intended shop or entrance to count is not clearly specified.

## Overall Observations

- Video 1 will be used for the initial application testing.
- Video 2 can also be used for testing, although the entrance is not fully visible.
- Video 3 presents additional difficulties because it combines multiple clips and shows multiple shops and entrances.
- Counting boundaries should be configurable for the footage being processed rather than assuming that the same boundary coordinates will work for every scene.
