# CivicFix Photo Analysis: AI Model and Rationale

## Model in use

The backend sends complaint photos to Groq's OpenAI-compatible chat-completions
API. The default vision model is `qwen/qwen3.8-27b`, selected in
`controllers/user/complaintPhotoAnalysisController.js`. A deployment can
override it with the server-side `GROQ_VISION_MODEL` environment variable.
The API credential is read from the server-side `GROQ_API_KEY`; it must not be
put in the mobile app or an `EXPO_PUBLIC_*` variable.

This is inference with a pretrained multimodal vision-language model. CivicFix
does not train or fine-tune its own image model.

## Why this model and API path

The implemented choice fits the current product and integration:

- It accepts image and text input, so it can consider the photo together with
  the reported category and description.
- It is available through Groq's API, which this backend calls through the
  OpenAI Node SDK's compatible interface.
- The endpoint requests JSON output, allowing the app to consume a predictable
  result for each photo: `accepted`, `reason`, and `observations`.
- The request is made server-side, keeping the provider credential out of the
  mobile application. The backend also validates the response and applies a
  per-client rate limit.

These are implementation and product-fit reasons, not a claim that this model
is more accurate than every alternative. The repository does not contain a
comparative benchmark or evaluation showing that it outperforms other models.

## Why not another model?

No other vision model is currently wired into this feature, and no
head-to-head evaluation is documented. Models from other providers or other
vision-capable models could be evaluated, but the project has no measured
accuracy, latency, or cost results on CivicFix complaint photos to justify
claiming one is better or worse.

Before changing models, test candidates against a representative, consented
set of complaint photos. Compare:

1. Relevance decisions, including false rejections of valid evidence.
2. Consistency and correctness of the returned JSON.
3. Response time for one photo and for the maximum five-photo submission.
4. Provider pricing, rate limits, model availability, and data-handling terms.
5. Performance across different lighting, image quality, and complaint
   categories.

The selected model can be changed through `GROQ_VISION_MODEL`, but a different
model must support the image-input and structured-output behavior expected by
the controller and must be tested before deployment.

## How photo analysis works

1. The mobile app prepares each image as a JPEG, scales it to at most 1600
   pixels on its longest side, and compresses it to fit the 5 MB upload limit.
2. The authenticated app sends up to five photos and the complaint context to
   `POST /api/complaints/analyze-photos`.
3. The backend validates the request and divides the images into batches of at
   most three. It sends each image and complaint context to Groq.
4. The model is instructed to accept a photo if it plausibly documents the
   issue, and reject it only if it is clearly unrelated, too blurry or dark,
   or not usable. It is also instructed not to infer facts that are not
   visible.
5. The backend checks the returned JSON, restores the original photo indexes,
   and returns observations and any replacement guidance to the app.
6. If a photo is rejected, the app asks the user to replace it. If AI analysis
   is unavailable, the complaint can still be submitted without this check.

The model's result is advisory, not ground truth. It can make mistakes and
must not be presented as proof that a complaint is true or false. Images and
complaint context are sent to the configured AI provider for inference; review
the provider's current data-handling terms before production use.
