// src/content.js
const SELECTORS = [
  'article div[lang]',            // X / Twitter
  '[data-testid="tweetText"]',
  'div[data-testid="post-container"]', // Reddit
  'div[data-test-id="post-content"]',
  'div[data-post-id]',
  'div.C4VMK > span'              // Instagram captions
];

function uniqueId() {
  return 'pv_' + Math.random().toString(36).slice(2,9);
}

function extractText(node) {
  if (!node) return '';
  return (node.innerText || node.textContent || '').trim().replace(/\s+/g, ' ');
}

function createOverlay(node, text) {
  if (node.querySelector && node.querySelector('.bert-overlay')) return;
  const ov = document.createElement('div');
  ov.className = 'bert-overlay';
  ov.textContent = text || 'Verifying...';
  // ensure the node has a positioned container
  if (getComputedStyle(node).position === 'static') {
    node.style.position = 'relative';
  }
  node.appendChild(ov);

  const lbl = document.createElement('div');
  lbl.className = 'bert-label';
  lbl.textContent = 'Checking';
  node.appendChild(lbl);
}

function markNode(node) {
  if (node.__pv_marked) return;
  node.__pv_marked = true;
  node.dataset.pvId = uniqueId();

  // default blur is applied by CSS selectors, so we only ensure it's marked and overlayed
  createOverlay(node, 'Verifying...');

  const text = extractText(node);
  if (!text || text.length < 25) {
    // too short — skip verification and remove overlay after a moment
    setTimeout(() => {
      const ov = node.querySelector('.bert-overlay');
      if (ov) ov.remove();
      const lbl = node.querySelector('.bert-label');
      if (lbl) lbl.remove();
    }, 800);
    return;
  }

  // send to background for verification
  chrome.runtime.sendMessage({ type: 'VERIFY_TEXT', text, nodeId: node.dataset.pvId });
}

function unblurById(nodeId) {
  const node = Array.from(document.querySelectorAll('[data-pv-id], [data-pv-id] *')).find(n => n.dataset && n.dataset.pvId === nodeId);
  // fallback search among processed nodes
  const fallback = Array.from(document.querySelectorAll('[data-pv-id], .bert-pv-processed')).find(n => n.dataset && n.dataset.pvId === nodeId);
  const target = node || fallback;
  if (!target) return;
  target.classList.add('bert-unblur');         // removes the blur via CSS
  const ov = target.querySelector('.bert-overlay'); if (ov) ov.remove();
  const lbl = target.querySelector('.bert-label'); if (lbl) lbl.textContent = 'Verified';
}

function markUnverified(nodeId) {
  const target = Array.from(document.querySelectorAll('[data-pv-id], .bert-pv-processed')).find(n => n.dataset && n.dataset.pvId === nodeId);
  if (!target) return;
  const lbl = target.querySelector('.bert-label');
  if (lbl) lbl.textContent = 'Not verified';
  const ov = target.querySelector('.bert-overlay');
  if (ov) ov.textContent = 'Not verified';
  // keep blur (do nothing)
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'VERIFIED') {
    if (msg.verified) unblurById(msg.nodeId);
    else markUnverified(msg.nodeId);
  }
});

// scanning + observer
function scanOnce() {
  SELECTORS.forEach(sel => {
    document.querySelectorAll(sel).forEach(node => {
      // find the nearest post container (if selector returns inner text node)
      let post = node;
      // Heuristic: if this node is a text inner piece, climb to article/div container
      const article = node.closest('article, div[data-testid="post-container"], div[data-post-id]');
      if (article) post = article;
      // avoid processing extension UI
      if (post.closest('.bert-overlay') || post.__pv_marked) return;
      markNode(post);
    });
  });
}

// MutationObserver to handle dynamic/infinite scroll content
const observer = new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.addedNodes && m.addedNodes.length) {
      scanOnce();
      break;
    }
  }
});

try {
  observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
} catch(e) {
  // fallback if observe fails
}

scanOnce();
setInterval(scanOnce, 2500);