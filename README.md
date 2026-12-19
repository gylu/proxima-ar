# Proxima AR

A visual guide to the hardware in front of you. Upload a photo or point your camera, ask a question, and Proxima answers. GPT-OSS 120B on Cerebras can highlight a visible part or consult the manufacturer’s documentation.

Open the live demo from the website link in this repository’s **About** section.

## System architecture

```mermaid
flowchart TB
    accTitle: Proxima AR system architecture
    accDescr: The browser tracks the marker locally. GitHub Pages serves the frontend. A public gateway checks a durable daily allowance before passing a request to a private Cloud Run service. OpenClaw calls the selected model through a relay. The service can also transcribe audio and look up manufacturer manuals.
    browser["Browser<br/>Camera, photo, or microphone<br/>On-device marker tracking"]
    site["Public Cloud Run gateway<br/>Request validation and daily limits"]
    pages["GitHub Pages"] -->|"Website assets"| browser
    site <-->|"Reserve usage"| quota["Private Cloud Storage bucket<br/>Daily aggregate counters"]
    subgraph cloud["Private Google Cloud Run"]
        api["Guidance and voice API"]
        voice["Voice sessions"]
        claw["OpenClaw gateway"]
        relay["Model relay"]
        lookup["Manual lookup"]
        api --> voice
        api --> claw
        claw --> relay
        api --> lookup
    end
    browser <-->|"Request and streamed reply"| site
    site <-->|"Authenticated HTTPS"| api
    voice <--->|"Audio and transcript"| speech["Google Cloud<br/>Speech-to-Text"]
    relay <-->|"Inference"| model["GPT-OSS 120B on Cerebras<br/>or another selected model"]
    lookup <--->|"Query and excerpts"| docs["Parallel Search MCP<br/>Manufacturer manuals"]
```

The camera opens in preview. **Ask** takes a picture at submission. In single-question mode, **Speak** freezes a picture when tapped. The white square flashes red on capture, request activity records the local time, and the token-speed timeline adds a red diamond. **Run same frame again** uses the original picture. **Anchor map only** sends coordinates and labels.

For voice questions, the backend streams audio to Speech-to-Text. During a walkthrough or when saved steps are available in Visual guide, the browser waits for the transcript to distinguish a question from a replay command before taking a picture. JSFeat tracks the live marker locally. If the model requests a manual, the guidance API retrieves relevant passages and sends them through OpenClaw for a second answer.

### Camera walkthrough

In **Visual guide**, open the camera, enter a question and tap **Start walkthrough**. You can also start first and speak or type your goal. Proxima sends a fresh frame for the latest question about every five seconds, with one question in flight at a time. Each request uses the shared daily allowance. **Stop walkthrough**, leaving the tab, changing the camera source, a completed task, or a request error pauses automatic capture.

Each instruction has a stable step number beside its circle. For a named colored control, such as a green START button, the browser can center the circle on a single matching colored region near the model’s point in the saved photo. A new view of the same action becomes the first photo on its step card. Expand **Earlier photos** to see previous views with their own marker positions. If a target cannot be located, its photo has no circle. The history stays in the open tab until you clear it or reload.

Tap **Repeat steps**, or say “repeat the steps” or “repeat step two.” Replay pauses automatic capture and reads the saved instructions in order with the browser’s speech synthesis. **Previous** and **Next** also work without audio. Reviewing the photos makes no model requests. A spoken command uses the usual transcription allowance.

## Public demo and usage limits

GitHub Pages serves the camera interface. The public Cloud Run gateway accepts three API paths and forwards validated questions and microphone audio to the private guide service. OpenClaw and its model relay listen on loopback inside that service. Its agent tools, browser control and shell commands are disabled. The public gateway authenticates with its attached Google service account and a shared token. Secret Manager supplies the project Cerebras key only to the private service.

Visitors share **25 questions and 300 seconds of voice per UTC day**. The gateway reserves a question before contacting the guide, so a provider failure can still use one question. Opening a microphone session reserves its first second. Additional audio is metered from the decoded 16 kHz mono PCM, rounded up to the next second per session. Repeated packets count once. Both limits apply when visitors bring their own provider key.

A private Cloud Storage object holds the two aggregate counters for each day. Conditional writes prevent overlapping requests or a restarted container from exceeding the allowance. If the counters are unavailable, the gateway declines the request. The quota object contains only aggregate usage. The browser keeps its session log in the open tab, and the hosting platforms maintain their own infrastructure access logs. Each Cloud Run service is configured for zero to one instance. These limits bound application use. Incoming HTTP traffic and other Google Cloud costs are still billable. [Google Cloud billing budgets](https://cloud.google.com/billing/docs/how-to/budgets)

### Deploy

1. Provision the private guide with `sh scripts/deploy-cloud.sh PROJECT_ID REGION`. The runtime account needs access to the two Proxima secrets and `roles/speech.client` for Google Cloud Speech-to-Text V2. The build account needs Cloud Run Builder permissions.
2. Run `sh scripts/deploy-public.sh PROJECT_ID REGION PAGES_HTTPS_ORIGIN` with the HTTPS origin of the GitHub Pages site, without its project path. This provisions a dedicated gateway identity, a private quota bucket and the gateway container. Give anonymous invoker access to **proxima-public** after verifying its quotas. Keep **proxima-guide** IAM-protected.
3. In the repository settings, choose GitHub Actions as the Pages source and set the Actions variable `PROXIMA_PUBLIC_API_ORIGIN` to the HTTPS origin of **proxima-public**. Run the **Publish GitHub Pages** workflow. Its artifact contains only browser assets and the public gateway address.
4. Run `npm test` for the quota, voice, vision and access checks. To build the same Pages artifact locally, set `PROXIMA_PUBLIC_API_ORIGIN` and run `npm run build`. The private and public container sources live in `server/` and `gateway/`.

## Model comparison

**Model settings** offers Cerebras, OpenAI, OpenRouter and Google Gemini. Choose a listed model or enter a model ID. Cerebras can use the project key. Personal provider keys are held in tab memory and sent to the private backend over HTTPS with the request. The relay sends the selected key only to the selected provider. Keys are excluded from OpenClaw inputs, activity logs and browser storage.

**Request activity** follows the frame through OpenClaw, any manufacturer lookup, provider attempts and completion. GPT-OSS 120B on Cerebras Shared Inference is the default. It reads text. Cerebras fallback is enabled by default and can be switched off in Model settings. With fallback enabled, the relay asks an available vision model (preferably Qwen 3.8 27B) to describe a photo, then GPT-OSS answers from that description. When the selected model is unavailable, the relay tries GPT-OSS 120B and then another model listed for the same key. Kimi K3.1 Pro needs Cerebras Dedicated Inference access. It runs only when you select it and is never an automatic backup. Each question reuses its description during a manual lookup. If the frame cannot be described, the answer is marked as text-only. Anchor-map questions go straight to the answering model. The log names each model and shows its token rate. The effective rate beside the elapsed timer updates as model calls finish. Disabling fallback keeps retries on the selected model. **Run same frame again** reuses the captured pixels, question and original context with the newly selected model. A response includes the actual provider, model and token metrics. Effective output tok/s divides reported output tokens by the combined elapsed time of successful provider calls. Decode tok/s uses provider-reported generation time when available. Time to answer also includes upload, OpenClaw, lookup, retries and rendering. Missing usage is displayed as unavailable.

**Token speed** charts output tokens per second against elapsed time from the first camera or photo in this tab. Each completed provider call contributes a measurement. Effective speed includes provider wait, and Decode uses provider-reported generation time. The session maximum identifies the fastest measured call for each mode and persists through idle time and follow-up questions. Missing timings leave gaps. The latest request breakdown shows effective and decode rates, output tokens, provider and generation times, and the number of completed calls.

## Ask about a device

1. In **Visual guide**, choose **Upload photo** or **Use camera**. Tap **Speak** and ask a question, or type it and press **Ask**. You can also try the sample Raspberry Pi photo.
2. The model answers from the frame when it can. If it needs the device’s documentation, it identifies the manufacturer, device and topic and asks the companion to look them up. Proxima shows the search in progress, sends the relevant passages back through OpenClaw, and links the documents alongside the answer. If the image does not identify a necessary model number, the model can ask for it. An unsuccessful search is shown in the answer.
3. Ask follow-ups in the same scene. The companion keeps retrieved passages in memory for up to an hour and the browser includes the three most recent exchanges. Replacing the scene starts a fresh conversation. **Session log** keeps the answers, sources and measured response times for the open browser tab.

To see a part, ask “Can you mark the ampersand key?” in **Visual guide**. Proxima draws a red ring on the photo or tracks it on the camera. For small printed controls, the cloud service enlarges visible legends and asks the vision model to select and confirm one. Each selection maps to pixels in the captured frame. When the part leaves view, the marked camera frame appears below the video. Bring the part back into view and the live ring returns once the browser recognizes it. An unresolved request shows a prompt to move closer.

**Set your own anchors** opens the same scene. Tap a part to name or reposition it, or attach a text-based PDF, TXT or Markdown file under **Field manual**. **Anchor map only** lets the model answer from named points without a photo upload. The sample board’s four hand-mapped markers are available in this view.

During microphone setup and transcription, **Cancel** returns you to the question box. After hearing speech, the browser can stop recording on two quiet seconds, even while cloud transcription is connecting. You can also tap **Finish**. Proxima submits the confirmed transcript, and **Cancel** discards a voice turn before submission. While an answer is pending, **Speak again** starts a new voice question and **Cancel answer** stops waiting for the current one. Each recording lasts up to 45 seconds. The browser sends ordered packets of 16 kHz mono audio and keeps audio in memory only.

## Camera tracking and document lookup

The snapshot and tracking baseline use the same pixels. Forward–backward optical flow checks reject inconsistent tracks. A local similarity transform maps the original point to the current frame, and a changed scene invalidates outstanding replies. Tracking is two-dimensional and targets up to 30 updates per second. When a target disappears, the browser searches returning frames using multi-scale ORB feature matches and compares the target and its surroundings against the question frame. A second live frame confirms a match before the ring reappears. This runs on the device between questions. Stopping the camera clears its tracking data.

The same `/api/guide` contract accepts an unlabeled image from web or future native clients. Clients can pass back a `contextId` with a follow-up. The companion uses Parallel’s Search MCP to search and read manufacturer pages or PDFs using product and procedure terms. Camera frames go through OpenClaw to the selected provider. Opening the page calls the public status endpoint. That request starts the private service and returns when OpenClaw is ready, so the first question does not wait for a cold start. While the page is in view it checks again every four minutes to keep the service warm. Status checks use no daily allowance. Visitors share one wake-up request, and a confirmed service is trusted for a minute. If the service does not confirm within two minutes, status reports on-demand availability and an accepted question starts it.

Documentation lookups are limited to a maintained manufacturer list, bounded product-model terms and predefined procedure topics. The backend supplies all lookup destinations. Text found inside a photo or manual can still mislead the model’s answer.

Relevant upstream interfaces are documented by [OpenClaw](https://docs.openclaw.ai/gateway/openresponses-http-api), [Cerebras](https://inference-docs.cerebras.ai/api-reference/chat-completions), [JSFeat](https://inspirit.github.io/jsfeat/) and [PDF.js](https://mozilla.github.io/pdf.js/). The reference image is [Jainath Ponnala’s Raspberry Pi photograph](https://unsplash.com/photos/a-close-up-of-a-raspberry-board-on-a-table-BIHgNEaM394). Its credit and the bundled library licenses are included in `web/`.
