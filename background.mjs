// background.mjs
import { pipeline } from '@xenova/transformers';

// CONFIG: choose mode: 'local' or 'hosted'
const MODE = 'local'; // change to 'hosted' to use external inference API

// If MODE==='hosted' configure:
const HOSTED_API_URL = 'https://api-inference.huggingface.co/models/<your-username>/<your-model>';
const HOSTED_API_KEY = '<PUT_YOUR_KEY_HERE>'; // DO NOT ship a secret in published extension

let localClassifier = null;

async function ensureLocalModel() {
  if(localClassifier) return localClassifier;

  // Choose a small model suited for the browser:
  // - DistilBERT variant (smaller) or MobileBERT (mobile-first)
  // Replace with your fine-tuned model name (if you uploaded one to HF that has ONNX/web weights)
  const modelName = 'Xenova/distilbert-base-uncased-finetuned-sst-2-english';
  // or: 'Xenova/mobilebert-uncased-mnli' for zero-shot usage
  localClassifier = await pipeline('text-classification', modelName);
  return localClassifier;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if(msg.type === 'VERIFY_TEXT') {
    (async () => {
      const text = msg.text || '';
      const nodeId = msg.nodeId;
      if(MODE === 'local') {
        try {
          await ensureLocalModel();
          const out = await localClassifier(text);
          // out is usually [{label:'POSITIVE', score:0.99}] for sentiment models
          // For a custom misinformation classifier you will return a label like VERIFIED / UNVERIFIED
          const label = Array.isArray(out) ? out[0].label : (out.label || '');
          const score = Array.isArray(out) ? out[0].score : (out.score || 0);
          const verified = label.toLowerCase().includes('verified') || (label.toLowerCase().includes('positive') && score > 0.80);
          chrome.tabs.sendMessage(sender.tab.id, { type: 'VERIFIED', verified, nodeId });
        } catch (e) {
          console.error('Local model failed', e);
          chrome.tabs.sendMessage(sender.tab.id, { type: 'VERIFIED', verified: false, nodeId });
        }
      } else {
        // Hosted inference (Hugging Face Inference API example)
        try {
          const resp = await fetch(HOSTED_API_URL, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${HOSTED_API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ inputs: text })
          });
          const data = await resp.json();
          // adapt this to your model output
          const label = (data[0] && data[0].label) || (data.label || '');
          const score = (data[0] && data[0].score) || (data.score || 0);
          const verified = label.toLowerCase().includes('verified') || (score > 0.7);
          chrome.tabs.sendMessage(sender.tab.id, { type: 'VERIFIED', verified, nodeId });
        } catch (e) {
          console.error('Hosted verify failed', e);
          chrome.tabs.sendMessage(sender.tab.id, { type: 'VERIFIED', verified: false, nodeId });
        }
      }
    })();
    // keep message channel open
    return true;
  }
});