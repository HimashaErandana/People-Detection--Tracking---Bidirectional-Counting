# WEBTEZZA PVT LTD
## Technical Assessment – AI Developer Intern
### People Detection, Tracking & Bidirectional Counting

---

## 1. Assessment Overview

**Position:** AI Developer Intern

**Project:** People Detection, Tracking & Bidirectional Counting

**Submission Window:** 48 hours

**Expected Effort:** 6–10 hours

**Required Output:** Hosted web application

### Objective

Build a functional web application that detects people in video footage, tracks their movement, and accurately counts crossings in both directions through a defined entrance or exit.

The assessment focuses on:

- Practical computer vision.
- Counting logic.
- Problem-solving.
- Deployment.

---

## 2. Reference Footage

- Use the supplied reference videos for development and testing.
- Additional unseen videos will be used during evaluation.
- If the reference video folder is inaccessible or the footage is unsuitable, contact the recruitment team promptly.

**Reference Video Folder:** [Google Drive – Provided in Assessment]

---

## 3. Core Functionality

The application must support the following functionality:

### 3.1 Video Upload and Processing

- Allow users to upload a short MP4 video.
- Process the uploaded video using a YOLO-based person detector.

### 3.2 Video Annotation

Display an annotated video containing:

- Bounding boxes around detected people.
- Tracking IDs.
- A visible counting line or zone.

### 3.3 Counting Boundary Configuration

- Allow the evaluator to specify the counting boundary.
- Allow the evaluator to specify which direction represents entry.
- Simple coordinate inputs are acceptable.

### 3.4 Bidirectional Counting

- Display separate IN and OUT counts.
- Counts must update with the video timeline.
- Display final IN and OUT totals.

### 3.5 State Reset

- Support uploading a fresh video.
- Reset counters and tracking state when a new video is uploaded.

---

## 4. Counting Behaviour

The application must count completed crossing events, not detections per frame or unique people across the entire video.

A person who enters and later exits must contribute one event to each direction.

The counting implementation should address the following scenarios:

### 4.1 Repeated Counting Prevention

- Avoid repeated counts when a person remains near the counting boundary.
- Avoid repeated counts when a person briefly disappears.

### 4.2 Incomplete Crossings

- Do not count a person who approaches the boundary but turns back without completing a crossing.

### 4.3 Fast Movement

- Handle fast movement across the counting boundary as reliably as possible.

### 4.4 Multiple Simultaneous Crossings

- Handle multiple people crossing the boundary simultaneously.

### 4.5 Partial Occlusion

- Handle partial occlusion as reliably as possible.

### 4.6 Opposite-Direction Movement

- Handle people moving in opposite directions.

### 4.7 Documentation

Document:

- The crossing rule used.
- Any tracking failures.
- How tracking failures affect the final counts.

---

## 5. Technical Guidelines

- Use a pretrained YOLO model.
- Custom model training is not required.
- Choose your own object tracker.
- Choose your own application framework.
- AI assistants are permitted.
- Open-source libraries are permitted.
- Existing code examples are permitted.
- Disclose the use of AI tools and external code.
- Understand all submitted code.
- Implement and explain your own counting behaviour or meaningful adaptations to existing counting utilities.
- Hardcoded results are not acceptable.
- Prerecorded-only demonstrations are not acceptable.

---

## 6. Deployment and Testing Requirements

### 6.1 Deployment

Deploy an accessible web application that:

- Accepts new video uploads.
- Runs actual inference on uploaded videos.

CPU-based processing or asynchronous processing is acceptable.

Annotated playback after processing is also acceptable.

### 6.2 Video Requirements

The application must support:

| Requirement | Specification |
|---|---|
| Video format | MP4 |
| Maximum duration | 15 seconds |
| Resolution | 720p |
| Maximum file size | 25 MB |

### 6.3 Processing Status and Error Handling

- Show processing status.
- Display useful errors for invalid files.

### 6.4 Performance Reporting

Report:

- Video processing time.
- Hardware or hosting environment used.

### 6.5 Deployment Fallback

If deployment is blocked, notify the recruitment team before the deadline.

A local demonstration may be considered as a fallback.

### 6.6 Footage and Credentials

- Use only footage you are authorised to process.
- Do not publish reference footage.
- Do not commit credentials to the repository.

---

## 7. Optional Enhancements

The following features are optional:

- Live webcam integration.
- Crossing-event logs.
- Performance optimisations.

Optional enhancements should only be considered after all mandatory features work.

There is no extra credit for unnecessary UI complexity.

---

## 8. Submission Checklist

The following deliverables must be submitted:

### 8.1 Hosted Application

- Hosted application URL.
- Accessible to the recruitment team.

### 8.2 Source Code Repository

- Source code repository URL.
- Reviewer access.

### 8.3 README Documentation

The README must include:

- Setup instructions.
- Dependencies.
- Model choice.
- Tracker choice.
- Counting logic.
- Known limitations.

### 8.4 Test Summary

Include:

- Expected versus actual IN counts.
- Expected versus actual OUT counts.
- Results for at least two video clips.
- Observations on failures.

### 8.5 AI Tools and External Code Disclosure

Provide a brief disclosure of:

- AI tools used.
- External code used.
- What was implemented or modified.

### 8.6 Screen Recording

- A 2–3 minute screen recording demonstrating the application.

### 8.7 Submission Deadline

Submit all links in one reply to the assessment email within 48 hours of receiving the task.

Keep the application and repository accessible until the recruitment process concludes.

---

## 9. Evaluation Criteria

The assessment will be evaluated according to the following criteria:

| Evaluation Criterion | Weight |
|---|---:|
| Counting accuracy | 30% |
| Tracking and edge-case handling | 25% |
| Technical understanding and live verification | 20% |
| Code quality and architecture | 10% |
| Application functionality and deployment | 10% |
| Documentation and test evidence | 5% |
| **Total** | **100%** |

---

## 10. Technical Verification

Shortlisted candidates will attend a 20–30 minute screen-sharing session.

During this session, candidates will be required to:

- Explain their implementation.
- Review results using unseen videos.
- Complete a small code modification or debugging exercise.

Candidates must be able to explain and modify their own submitted code.

The assessment prioritises correctness, reliability and clear technical reasoning rather than visual polish.

---

**End of Assessment Requirements**  
**WEBTEZZA PVT LTD – Recruitment**