# 🔧 OpenAI Rate Limit Fix

## ❌ Error: Rate Limit (429)

You're seeing this error because OpenAI's free tier has a **rate limit of 3 requests per minute**.

## ✅ Solutions

### Option 1: Wait and Retry (Free)
1. **Wait 60 seconds** after your last API call
2. Run the test again:
   ```bash
   npm run test:openai
   ```
3. The test script now has **automatic retry** with delays built-in

### Option 2: Upgrade to Paid Tier
1. Go to [OpenAI Billing](https://platform.openai.com/account/billing)
2. Add payment method
3. Get higher rate limits (up to 500 requests/minute)

### Option 3: Use Template Fallback (Always Works)
- The website **automatically uses template-based letters** if OpenAI is rate-limited
- **No errors for users** - seamless fallback
- Works without any API calls

## 🔄 How the Test Script Handles Rate Limits

The updated test script now:
- ✅ **Automatically retries** up to 3 times
- ✅ **Waits with exponential backoff** (2s, 4s, 8s)
- ✅ **Shows clear messages** about rate limits
- ✅ **Provides solutions** in the error message

## 📊 Check Your Usage

Monitor your API usage:
- **Dashboard**: https://platform.openai.com/usage
- **Rate Limits**: https://platform.openai.com/account/limits

## 💡 Best Practices

1. **For Development**: Wait 60 seconds between tests
2. **For Production**: Consider upgrading to paid tier
3. **For Demos**: Use template fallback (no rate limits)

## 🎯 Current Status

- ✅ API Key is valid and working
- ⏱️  Rate limit hit (normal for free tier)
- 🔄 Retry mechanism will handle it automatically

**Just wait a minute and try again!**

## Mobile Gemini complaint-description drafting

The mobile complaint form requests a description through the authenticated `POST /api/complaints/generate-description` endpoint. Configure `GEMINI_API_KEY` on the user backend; the endpoint defaults to `gemini-4-hydrogen`, configurable with `GEMINI_DESCRIPTION_MODEL`, and limits each client to 10 requests per hour. Gemini free-tier access and quotas depend on the Google AI Studio project and may change. Google may use free-tier content to improve its products, so reporters should avoid sensitive personal information.

Only the selected category and reporter-entered title, current description, and additional information are sent for drafting. The mobile app stores the editable complaint draft on-device and clears it after successful submission. No AI request occurs unless the citizen taps **Draft with AI**.

