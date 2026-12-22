People Detection, Tracking & Bidirectional Counting System
1. Project Overview
Develop a web application that allows users to upload a video, configure a counting line, and detect, track, and count people entering and exiting through that line.

The application will display an annotated video containing:
- Person bounding boxes.
- Tracking IDs.
- Configured counting line.
- IN and OUT counts.
2. Technology Stack
Component	Technology
Frontend	React
Backend	Python, FastAPI
Video processing	OpenCV
Person detection	YOLO (pretrained model)
Object tracking	ByteTrack
Counting	Custom line-crossing logic
Communication	REST API initially; WebSocket in Stage 2
3. Overall Application Flow
1. User uploads an MP4 video through the React frontend.
2. The application extracts and displays a representative frame.
3. User draws a counting line on the displayed frame.
4. Frontend sends the video and line configuration to FastAPI.
5. Backend processes the video using OpenCV, YOLO, ByteTrack, and custom counting logic.
6. Backend generates an annotated output video.
7. Frontend displays the processed video and final IN/OUT counts.
4. Development Stages
Stage 1 — REST API-Based Processing
Develop the initial complete application using REST APIs.
- Video upload and frame preview.
- User-configurable counting line.
- Video and line configuration sent to the backend.
- Video processing using the selected pipeline.
- Person detection and tracking.
- Bidirectional IN/OUT counting.
- Annotated video generation.
- Display processed video and final counts in React.
Expected outcome: A functional application that processes uploaded videos and displays the completed annotated video and counting results.
Stage 2 — WebSocket-Based Real-Time Updates
Extend the existing application to support dynamic processing updates using WebSockets.
- Dynamically display IN/OUT count updates as people cross the counting line.
- Dynamically display processed video frames with bounding boxes, tracking IDs, and the counting line.
- Retain the existing video upload and line configuration workflow.
Expected outcome: An application that displays annotated frames and counting results dynamically while the video is being processed.
5. Development and Reporting Requirements
Development will be divided into smaller phases within each stage.

After completing every phase:
1. Test the implemented functionality.
2. Verify that existing functionality still works.
3. Identify and document any issues or limitations.
4. Provide a detailed implementation report.
Required report contents
Each phase report must include:
- High-level system overview: Explain the implemented functionality and how it fits into the overall architecture.
- Implementation details: Explain what was developed and how the components communicate.
- Created files: List every newly created file and explain its purpose.
- Modified files: List every modified file and explain what changed.
- Code-level explanation: Explain important classes, functions, methods, data structures, inputs, outputs, and processing logic.
- API details: Document relevant endpoints, request data, response data, and communication flow.
- Testing report: Include tests performed, expected results, actual results, and identified issues.
- Remaining work: Identify incomplete functionality and the next development steps.
Important: The coding agent must provide the report after every completed phase, not just at the end of the project. All implementation decisions and explanations should be understandable enough for the developer to explain and demonstrate during technical verification.

model for yolo - YOLO26s — pretrained on COCO, person class only.